import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { CrawlTargetEntity } from 'src/crawler/targets/crawl-target.entity';
import { InstagramAccountEntity } from 'src/instagram/instagram-account.entity';
import { InstagramAccountStatus } from 'src/instagram/instagram.constants';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { TourEntity } from 'src/tour/tour.entity';
import { UserEntity } from 'src/user/user.entity';
import { AgencyChannelEntity } from './agency-channel.entity';
import { AgencyChannelType, AgencyStatus } from './agency.constants';
import { AgencyEntity } from './agency.entity';
import { normalizeWebsiteUrl } from './agency.website-url';
import { CreateMyAgencyDto, UpsertMyAgencyDto } from './dtos/agency-me.dto';
import { ChangeAgencyStatusDto } from './dtos/agency-review.dto';
import {
  CreateAgencyChannelDto,
  UpdateAgencyChannelDto,
} from './dtos/agency.dto';

@Injectable()
export class AgencyService extends BaseRepositoryService<AgencyEntity> {
  private readonly logger = new Logger(AgencyService.name);

  constructor(
    @InjectRepository(AgencyEntity)
    protected repository: EntityRepository<AgencyEntity>,
    @InjectRepository(AgencyChannelEntity)
    private readonly channelRepository: EntityRepository<AgencyChannelEntity>,
    /**
     * Read-only, for the review queue's connection column (E4-9 §9.3). The
     * entity is registered in this module's `forFeature`, not imported from
     * InstagramModule — that module already depends on this one, and importing
     * it back would be a cycle.
     */
    @InjectRepository(InstagramAccountEntity)
    private readonly instagramAccountRepository: EntityRepository<InstagramAccountEntity>,
    /** Read-only, for the website card's tour count. Registered, not imported. */
    @InjectRepository(TourEntity)
    private readonly tourRepository: EntityRepository<TourEntity>,
  ) {
    super(repository);
  }

  async getByIdOrThrow(id: number): Promise<AgencyEntity> {
    const agency = await this.findOne({ id });
    if (!agency) {
      throw new NotFoundException(`Agency ${id} not found`);
    }
    return agency;
  }

  // --- admin review & activation (E4-9) ---

  /**
   * The review queue: every agency plus the two things that decide whether it
   * is ready — its website channel and its Instagram connection.
   *
   * Loaded in three queries rather than N+1, and oldest-first because this is a
   * queue: the agency that has waited longest is the one to look at next.
   */
  async listForReview(status?: AgencyStatus): Promise<
    {
      agency: AgencyEntity;
      channels: AgencyChannelEntity[];
      account: InstagramAccountEntity | null;
    }[]
  > {
    // Straight to the repository: the base `findAll` types its populate hints as
    // `never`, and the decision-maker's name has to come back with the row.
    const agencies = await this.repository.find(status ? { status } : {}, {
      // `id` breaks ties: seeded rows share a timestamp, and a queue whose rows
      // reshuffle between refreshes is one an operator loses their place in.
      orderBy: { created_at: 'ASC', id: 'ASC' },
      populate: ['statusChangedBy'],
    });

    if (!agencies.length) return [];

    const ids = agencies.map((agency) => agency.id);
    const channels = await this.channelRepository.find({
      agency: { $in: ids },
    });
    const accounts = await this.instagramAccountRepository.find(
      { agency: { $in: ids }, status: { $ne: InstagramAccountStatus.REVOKED } },
      { orderBy: { created_at: 'DESC' } },
    );

    return agencies.map((agency) => ({
      agency,
      channels: channels.filter((channel) => channel.agency.id === agency.id),
      // First match wins on a DESC ordering — the most recent live connection.
      account:
        accounts.find((account) => account.agency.id === agency.id) ?? null,
    }));
  }

  /** The agency's live Instagram connection, for a single-agency review read. */
  findInstagramAccount(
    agencyId: number,
  ): Promise<InstagramAccountEntity | null> {
    return this.instagramAccountRepository.findOne(
      { agency: agencyId, status: { $ne: InstagramAccountStatus.REVOKED } },
      { orderBy: { created_at: 'DESC' } },
    );
  }

  /**
   * Record an activation or suspension decision. The reason is not optional:
   * activation gates public listing, and "why is this agency active?" had no
   * answer before E4-9.
   *
   * Tier-0 evidence is stored on the *website channel*, because that is what it
   * assesses — an agency with no website is activated without it, which is the
   * ordinary case the standards doc is explicit about (a Tier-0 failure rejects
   * the website channel, never the agency).
   */
  async changeStatus(
    agencyId: number,
    dto: ChangeAgencyStatusDto,
    actor: UserEntity,
  ): Promise<AgencyEntity> {
    const agency = await this.getByIdOrThrow(agencyId);

    // Resolved before anything is mutated, so a rejected review can't leave a
    // half-applied decision behind in the identity map.
    const website = dto.tier0
      ? await this.findChannel(agencyId, AgencyChannelType.WEBSITE)
      : null;

    if (dto.tier0 && !website) {
      throw new BadRequestException(
        'برای این آژانس وب‌سایتی ثبت نشده است تا بررسی فنی روی آن ثبت شود.',
      );
    }

    agency.status = dto.status;
    agency.statusReason = dto.reason.trim();
    agency.statusChangedAt = new Date();
    agency.statusChangedBy = this.em.getReference(UserEntity, actor.id);

    if (dto.tier0 && website) {
      website.review = {
        tier0: { ...dto.tier0 },
        checkedAt: new Date().toISOString(),
      };
      this.em.persist(website);
    }

    await this.em.flush();

    this.logger.log(
      `Agency ${agencyId} -> ${dto.status} by user ${actor.id}: ${agency.statusReason}`,
    );

    return agency;
  }

  // --- self-service (E4-1: the agency's own panel account) ---

  /** The agency owned by this panel account, or null before they create one. */
  findByOwner(userId: number): Promise<AgencyEntity | null> {
    return this.findOne({ owner: userId });
  }

  async getByOwnerOrThrow(userId: number): Promise<AgencyEntity> {
    const agency = await this.findByOwner(userId);
    if (!agency) {
      throw new NotFoundException('برای این حساب کاربری آژانسی ثبت نشده است.');
    }
    return agency;
  }

  /**
   * Signup step: an account claims one agency. New agencies start
   * {@link AgencyStatus.PENDING} — activation is a deliberate onboarding
   * decision (it gates public listing, docs/engine/e7-public-site.md §2), so it
   * is never self-served here.
   */
  async createForOwner(
    userId: number,
    dto: CreateMyAgencyDto,
  ): Promise<AgencyEntity> {
    const existing = await this.findByOwner(userId);
    if (existing) {
      throw new ConflictException(
        'برای این حساب کاربری قبلاً یک آژانس ثبت شده است.',
      );
    }

    const agency = await this.create({
      name: dto.name,
      phone: dto.phone,
      licenseNumber: dto.licenseNumber,
      owner: this.em.getReference(UserEntity, userId),
    });

    // Onboarding is the cheapest moment to capture the site (E4-8), and it is
    // optional here on purpose: the Instagram half of the product works with no
    // website at all, and tours can be entered by hand (E1-6).
    if (dto.website) {
      await this.setWebsiteChannel(
        agency,
        dto.website,
        dto.websiteCrawlConsent ?? false,
      );
    }

    return agency;
  }

  async updateForOwner(
    userId: number,
    dto: UpsertMyAgencyDto,
  ): Promise<AgencyEntity> {
    const agency = await this.getByOwnerOrThrow(userId);

    agency.name = dto.name;
    agency.phone = dto.phone;
    agency.licenseNumber = dto.licenseNumber;

    await this.em.persistAndFlush(agency);
    return agency;
  }

  findChannel(agencyId: number, type: AgencyChannelType) {
    return this.channelRepository.findOne({ agency: agencyId, type });
  }

  /**
   * Record the agency's Instagram handle as a consented channel. The OAuth
   * grant *is* the consent record (docs/engine/e2-engagement-agent.md §4), so
   * `optIn`/`consentAt` are stamped from it rather than asked for separately.
   */
  async recordInstagramChannel(
    agency: AgencyEntity,
    handle: string,
  ): Promise<AgencyChannelEntity> {
    const existing = await this.findChannel(
      agency.id,
      AgencyChannelType.INSTAGRAM,
    );

    if (existing) {
      existing.address = handle;
      existing.optIn = true;
      existing.consentAt = existing.consentAt ?? new Date();
      await this.em.persistAndFlush(existing);
      return existing;
    }

    const channel = this.channelRepository.create({
      agency,
      type: AgencyChannelType.INSTAGRAM,
      address: handle,
      optIn: true,
      consentAt: new Date(),
    });
    await this.em.persistAndFlush(channel);
    return channel;
  }

  /**
   * Record the agency's website as a channel (E4-8). Unlike Instagram, where
   * the OAuth grant *is* the consent record, typing an address is not consent —
   * so `crawlConsent` is an explicit argument and the caller must have asked for
   * it as its own act.
   *
   * Consent is stamped on transitions rather than on every save, so an unrelated
   * edit can neither manufacture nor lose a consent date.
   */
  async setWebsiteChannel(
    agency: AgencyEntity,
    rawUrl: string,
    crawlConsent: boolean,
  ): Promise<AgencyChannelEntity> {
    const url = normalizeWebsiteUrl(rawUrl);
    if (!url) {
      throw new BadRequestException('آدرس وب‌سایت معتبر نیست.');
    }

    const existing = await this.findChannel(
      agency.id,
      AgencyChannelType.WEBSITE,
    );

    if (!existing) {
      const channel = this.channelRepository.create({
        agency,
        type: AgencyChannelType.WEBSITE,
        address: url,
        optIn: crawlConsent,
        consentAt: crawlConsent ? new Date() : undefined,
      });
      await this.em.persistAndFlush(channel);
      return channel;
    }

    const addressChanged = existing.address !== url;
    existing.address = url;

    if (crawlConsent) {
      // Consent is per site: pointing us at a different address is a new grant,
      // so it gets a new date rather than inheriting the old one.
      if (!existing.optIn || addressChanged) {
        existing.consentAt = new Date();
      }
      existing.optIn = true;
    } else {
      // `consentAt` is kept deliberately — it records that consent once existed.
      // `optIn` is what TourSink gates on, so withdrawal really does stop ingest.
      existing.optIn = false;
    }

    // `crawlTarget` is left alone on purpose. Following the agency's typed
    // address would let them re-aim a running crawler at any host; a stale link
    // just stops producing updates, which is the safer of the two failures.
    await this.em.persistAndFlush(existing);
    return existing;
  }

  /**
   * Remove the website channel entirely. Refused once a crawl target is linked:
   * at that point tours have been ingested under this consent record, and
   * unlinking is an operational decision. Withdrawing consent stays available,
   * so the agency is never left without a way to stop us.
   */
  async clearWebsiteChannel(agency: AgencyEntity): Promise<void> {
    const channel = await this.findChannel(
      agency.id,
      AgencyChannelType.WEBSITE,
    );
    if (!channel) {
      throw new NotFoundException('وب‌سایتی برای این آژانس ثبت نشده است.');
    }

    if (channel.crawlTarget) {
      throw new ConflictException(
        'این وب‌سایت به خزش فعال متصل است و حذف نمی‌شود. برای توقف، رضایت خزش را خاموش کنید.',
      );
    }

    await this.em.removeAndFlush(channel);
  }

  listChannels(agencyId: number) {
    return this.channelRepository.find(
      { agency: agencyId },
      // `crawlTarget` populated so the panel can read `lastCrawledAt` — being
      // linked and having actually been read are different things to an agency.
      { orderBy: { created_at: 'ASC' }, populate: ['crawlTarget'] },
    );
  }

  /**
   * Tours ingested from one channel. The agency's website card reports it
   * because "is my site connected?" is not the question they're asking — "are
   * my tours in there?" is.
   */
  countChannelTours(channelId: number): Promise<number> {
    return this.tourRepository.count({ sourceChannel: channelId });
  }

  async addChannel(
    agencyId: number,
    dto: CreateAgencyChannelDto,
  ): Promise<AgencyChannelEntity> {
    const agency = await this.getByIdOrThrow(agencyId);
    const channel = this.channelRepository.create({
      agency,
      type: dto.type,
      address: dto.address,
      optIn: dto.optIn ?? false,
      consentAt: dto.optIn ? new Date() : undefined,
      crawlTarget: dto.crawlTargetId
        ? this.em.getReference(CrawlTargetEntity, dto.crawlTargetId)
        : undefined,
    });
    await this.em.persistAndFlush(channel);
    return channel;
  }

  async updateChannel(
    channelId: number,
    dto: UpdateAgencyChannelDto,
  ): Promise<AgencyChannelEntity> {
    const channel = await this.getChannelOrThrow(channelId);
    if (dto.address !== undefined) channel.address = dto.address;
    if (dto.optIn !== undefined && dto.optIn !== channel.optIn) {
      channel.optIn = dto.optIn;
      channel.consentAt = dto.optIn ? new Date() : channel.consentAt;
    }
    if (dto.crawlTargetId !== undefined) {
      channel.crawlTarget =
        dto.crawlTargetId === null
          ? undefined
          : this.em.getReference(CrawlTargetEntity, dto.crawlTargetId);
    }
    await this.em.persistAndFlush(channel);
    return channel;
  }

  async removeChannel(channelId: number): Promise<void> {
    const channel = await this.getChannelOrThrow(channelId);
    await this.em.removeAndFlush(channel);
  }

  private async getChannelOrThrow(id: number): Promise<AgencyChannelEntity> {
    const channel = await this.channelRepository.findOne({ id });
    if (!channel) {
      throw new NotFoundException(`Agency channel ${id} not found`);
    }
    return channel;
  }
}
