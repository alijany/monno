import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CrawlTargetEntity } from 'src/crawler/targets/crawl-target.entity';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { UserEntity } from 'src/user/user.entity';
import { AgencyChannelEntity } from './agency-channel.entity';
import { AgencyChannelType } from './agency.constants';
import { AgencyEntity } from './agency.entity';
import { UpsertMyAgencyDto } from './dtos/agency-me.dto';
import {
  CreateAgencyChannelDto,
  UpdateAgencyChannelDto,
} from './dtos/agency.dto';

@Injectable()
export class AgencyService extends BaseRepositoryService<AgencyEntity> {
  constructor(
    @InjectRepository(AgencyEntity)
    protected repository: EntityRepository<AgencyEntity>,
    @InjectRepository(AgencyChannelEntity)
    private readonly channelRepository: EntityRepository<AgencyChannelEntity>,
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
    dto: UpsertMyAgencyDto,
  ): Promise<AgencyEntity> {
    const existing = await this.findByOwner(userId);
    if (existing) {
      throw new ConflictException(
        'برای این حساب کاربری قبلاً یک آژانس ثبت شده است.',
      );
    }

    return this.create({
      name: dto.name,
      phone: dto.phone,
      licenseNumber: dto.licenseNumber,
      owner: this.em.getReference(UserEntity, userId),
    });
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

  listChannels(agencyId: number) {
    return this.channelRepository.find(
      { agency: agencyId },
      { orderBy: { created_at: 'ASC' } },
    );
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
