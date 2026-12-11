import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable, Logger } from '@nestjs/common';
import { CrawlScheduleService } from 'src/crawler/scheduling/crawl-schedule.service';
import { CrawlTargetEntity } from 'src/crawler/targets/crawl-target.entity';
import { InstagramAccountEntity } from 'src/instagram/instagram-account.entity';
import { InstagramAccountStatus } from 'src/instagram/instagram.constants';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { SmsTemplate } from 'src/libs/i18n/i18n.templates.sms';
import { NotificationEvent } from 'src/notification/notification.constants';
import { Role } from 'src/roles/roles.constants';
import { ManagedAccountService } from 'src/managed-account/managed-account.service';
import { UpdateManagedAccountDto } from 'src/managed-account/dtos/managed-account.dto';
import { TourEntity } from 'src/tour/tour.entity';
import { UserEntity } from 'src/user/user.entity';
import { AgencyChannelEntity } from './agency-channel.entity';
import {
  AgencyChannelType,
  AgencyStatus,
  WebsiteReviewStatus,
} from './agency.constants';
import { CrawlBlockReason } from 'src/crawler/gate/crawl-gate.interface';
import { AgencyEntity } from './agency.entity';
import { AgencyMemberService } from './agency.member.service';
import { AgencyNotifier } from './agency.notifier';
import { normalizeWebsiteUrl } from './agency.website-url';
import { CreateMyAgencyDto, UpsertMyAgencyDto } from './dtos/agency-me.dto';
import {
  ChangeAgencyStatusDto,
  ReviewWebsiteDto,
} from './dtos/agency-review.dto';
import {
  CreateAgencyChannelDto,
  ChangeAgencyOwnerDto,
  CreateAgencyDto,
  UpdateAgencyChannelDto,
} from './dtos/agency.dto';
import {
  CodedBadRequestException,
  CodedConflictException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';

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
    /** Who may act for an agency — the answer that used to be an `owner` FK. */
    private readonly members: AgencyMemberService,
    /**
     * The recurring half of a crawl, so a stop decided here (§2.10) also stops
     * the cron. One-way: nothing under crawler/ knows about agencies — the
     * engine asks the domain through the gate registry instead.
     */
    private readonly schedules: CrawlScheduleService,
    /**
     * The domain's single way of telling people what was decided here. It
     * swallows its own failures, so a decision that succeeded is never undone
     * by an unreachable recipient.
     */
    private readonly notifier: AgencyNotifier,
    /** The manager staff name when creating an agency, and edits to them. */
    private readonly accounts: ManagedAccountService,
  ) {
    super(repository);
  }

  async getByIdOrThrow(id: number): Promise<AgencyEntity> {
    const agency = await this.findOne({ id });
    if (!agency) {
      throw new CodedNotFoundException(
        'agency.not_found',
        `Agency ${id} not found`,
        {
          id,
        },
      );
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
   *
   * Two independent filters, because there are two queues on this screen
   * (E4-10). `status` asks about the *agency* — who is waiting to be activated.
   * `websiteReview` asks about an *address* — what nobody has looked at yet,
   * which is a question a status filter structurally cannot answer, since an
   * already-active agency can change their URL tomorrow.
   *
   * `id` narrows it to one row for the admin detail page, so a single agency is
   * read with exactly the populates the queue uses rather than a second copy.
   */
  async listForReview(
    filter: {
      id?: number;
      status?: AgencyStatus;
      websiteReview?: WebsiteReviewStatus;
    } = {},
  ): Promise<
    {
      agency: AgencyEntity;
      channels: AgencyChannelEntity[];
      account: InstagramAccountEntity | null;
      owner: UserEntity | null;
    }[]
  > {
    // A website filter is a question about channels, so it is answered there
    // first and narrows the agency query — rather than loading every agency and
    // filtering afterwards, which works at five rows and quietly stops later.
    let websiteMatchIds: number[] | undefined;
    if (filter.websiteReview) {
      const matching = await this.channelRepository.find({
        type: AgencyChannelType.WEBSITE,
        reviewStatus: filter.websiteReview,
      });
      if (!matching.length) return [];
      websiteMatchIds = matching.map((channel) => channel.agency.id);
    }

    // Straight to the repository: the base `findAll` types its populate hints as
    // `never`, and the decision-maker's name has to come back with the row.
    const agencies = await this.repository.find(
      {
        ...(filter.id !== undefined ? { id: filter.id } : {}),
        ...(filter.status ? { status: filter.status } : {}),
        ...(websiteMatchIds ? { id: { $in: websiteMatchIds } } : {}),
      },
      {
        // `id` breaks ties: seeded rows share a timestamp, and a queue whose rows
        // reshuffle between refreshes is one an operator loses their place in.
        orderBy: { created_at: 'ASC', id: 'ASC' },
        populate: ['statusChangedBy'],
      },
    );

    if (!agencies.length) return [];

    const ids = agencies.map((agency) => agency.id);
    const channels = await this.channelRepository.find(
      { agency: { $in: ids } },
      // Same reason `statusChangedBy` is populated above: "reviewed by whom?"
      // has to arrive with the row, not as an N+1 the projection triggers.
      { populate: ['reviewedBy'] },
    );
    const accounts = await this.instagramAccountRepository.find(
      { agency: { $in: ids }, status: { $ne: InstagramAccountStatus.REVOKED } },
      { orderBy: { created_at: 'DESC' } },
    );
    // A fourth query rather than the `owner` FK this column used to read. Still
    // one query for the whole page, which is the property that mattered.
    const owners = await this.members.findOwners(ids);

    return agencies.map((agency) => ({
      agency,
      channels: channels.filter((channel) => channel.agency.id === agency.id),
      // First match wins on a DESC ordering — the most recent live connection.
      account:
        accounts.find((account) => account.agency.id === agency.id) ?? null,
      owner: owners.get(agency.id) ?? null,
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
   * Judges the *agency*. The website is judged separately by
   * {@link reviewWebsiteChannel} — the two decisions answer different questions
   * ("is this a real, licensed business?" vs. "can we extract from this
   * address?") and happen at different times, which is exactly why Tier-0 no
   * longer travels with this call.
   */
  async changeStatus(
    agencyId: number,
    dto: ChangeAgencyStatusDto,
    actor: UserEntity,
  ): Promise<AgencyEntity> {
    const agency = await this.getByIdOrThrow(agencyId);

    // Captured before assignment: `changeStatus` is called on every operator
    // decision, including re-recording the status an agency already has. Only a
    // transition is news to a member.
    const previousStatus = agency.status;

    agency.status = dto.status;
    agency.statusReason = dto.reason.trim();
    agency.statusChangedAt = new Date();
    agency.statusChangedBy = this.em.getReference(UserEntity, actor.id);

    await this.em.flush();

    // Suspension is a platform stop (§2.10), so the recurring half of it stops
    // with the decision rather than erroring every six hours against the gate.
    // Reactivation deliberately does not switch schedules back on: a paused
    // schedule may be an operator's own setting, and restarting a crawl is an
    // act someone performs on the crawler page, where they can see it.
    if (dto.status === AgencyStatus.SUSPENDED) {
      await this.stopAgencyCrawls(agencyId);
    }

    this.logger.log(
      `Agency ${agencyId} -> ${dto.status} by user ${actor.id}: ${agency.statusReason}`,
    );

    // After the flush, and only on a real transition: the decision is already
    // recorded, so telling people about it is a report, never a step that can
    // fail it.
    if (previousStatus !== dto.status) {
      await this.announceStatusChange(agency);
    }

    return agency;
  }

  /**
   * Both halves of a status decision change whether the agency can work at all
   * (§2.10), which is what `escalate` is reserved for. The suspension reason is
   * already required and trimmed, so it travels with the message — "your access
   * stopped" without a why is indistinguishable from a broken panel.
   */
  private async announceStatusChange(agency: AgencyEntity): Promise<void> {
    if (agency.status === AgencyStatus.ACTIVE) {
      await this.notifier.notifyMembers(
        agency.id,
        NotificationEvent.AGENCY_ACTIVATED,
        {
          message: `The “${agency.name}” agency is now active. You can manage tours and the publishing calendar.`,
          link: '/dashboard',
          escalate: true,
          sms: {
            template: SmsTemplate.AGENCY_ACTIVATED,
            params: { agencyName: agency.name },
          },
          metadata: { agencyId: agency.id, agencyName: agency.name },
        },
      );
      return;
    }

    if (agency.status === AgencyStatus.SUSPENDED) {
      await this.notifier.notifyMembers(
        agency.id,
        NotificationEvent.AGENCY_SUSPENDED,
        {
          message: `Access for the “${agency.name}” agency has been suspended. Reason: ${agency.statusReason}`,
          link: '/dashboard/agency',
          escalate: true,
          sms: {
            template: SmsTemplate.AGENCY_SUSPENDED,
            params: {
              agencyName: agency.name,
              reason: agency.statusReason,
            },
          },
          metadata: {
            agencyId: agency.id,
            agencyName: agency.name,
            reason: agency.statusReason,
          },
        },
      );
    }
  }

  /**
   * Record the acceptance decision on one website channel (E4-10) — the door
   * that did not exist before: Tier-0 could only be written as a passenger on
   * an activation, so an agency that was already active had nowhere to be
   * reviewed from, and an address changed after activation was never looked at
   * again.
   *
   * Never touches agency status. A rejected website is a finding about *this
   * channel*, and the agency behind it may be perfectly good — the Instagram
   * half of the product needs no site at all.
   */
  async reviewWebsiteChannel(
    channelId: number,
    dto: ReviewWebsiteDto,
    actor: UserEntity,
  ): Promise<AgencyChannelEntity> {
    const channel = await this.getChannelOrThrow(channelId);

    if (channel.type !== AgencyChannelType.WEBSITE) {
      throw new CodedBadRequestException(
        'agency.channel.review_website_only',
        'Technical review only applies to the website channel.',
      );
    }

    const decidedAt = new Date();
    // Recorded here because reviewing the site is when someone actually reads
    // it. Left untouched when the decision carries no answer — see the DTO.
    if (dto.contentLanguage) {
      channel.contentLanguage = dto.contentLanguage;
    }
    channel.reviewStatus = dto.decision;
    channel.reviewedAt = decidedAt;
    channel.reviewedBy = this.em.getReference(UserEntity, actor.id);
    channel.reviewNote = dto.note?.trim() || undefined;

    // Assigned unconditionally, so a decision recorded without a checklist
    // clears the previous one rather than leaving evidence that describes an
    // older decision — or, after an address change, an older site.
    channel.review = dto.tier0
      ? { tier0: { ...dto.tier0 }, checkedAt: decidedAt.toISOString() }
      : undefined;

    await this.em.persistAndFlush(channel);

    // Rejecting an address that is already linked stops its crawl (§2.10):
    // ingestion continuing after the operator said no contradicts the decision
    // they just recorded. The link itself is left in place — unlinking is an
    // operational act (§2.4), and the crawler page is where it is undone or the
    // schedule switched back on once a new address has been accepted.
    if (dto.decision === WebsiteReviewStatus.REJECTED) {
      await this.stopChannelCrawl(channel);
    }

    // `getChannelOrThrow` leaves the relation uninitialized and the message
    // names the agency, so load it the way the queries above load what they
    // read.
    await this.em.populate(channel, ['agency']);

    // The owner only: a website decision is the agency's to act on, and the
    // rejection note exists precisely so someone can. No SMS — nothing stops
    // working because of it, so it waits in the panel.
    const approved = dto.decision === WebsiteReviewStatus.APPROVED;
    const rejectionNote = channel.reviewNote
      ? ` Reason: ${channel.reviewNote}`
      : '';

    await this.notifier.notifyOwner(
      channel.agency.id,
      NotificationEvent.WEBSITE_REVIEW_DECIDED,
      {
        message: approved
          ? `The website for the “${channel.agency.name}” agency was approved. Tours from your site will reach the panel soon.`
          : `The website for the “${channel.agency.name}” agency was not approved.${rejectionNote}`,
        link: '/dashboard/agency/website',
        metadata: {
          agencyId: channel.agency.id,
          channelId: channel.id,
          agencyName: channel.agency.name,
          decision: approved ? 'approved' : 'rejected',
          note: channel.reviewNote ?? '',
        },
      },
    );

    this.logger.log(
      `Website channel ${channelId} (agency ${channel.agency.id}) -> ${dto.decision} by user ${actor.id}`,
    );

    return channel;
  }

  /**
   * Why a crawl target must not be read right now, as far as the agency behind
   * it is concerned — or `null`. The engine asks this through the crawl gate
   * registered for `agency-site`, at enqueue and again before a worker opens a
   * browser, so a stop recorded here lands on runs already in flight.
   *
   * Derived from the live records rather than mirrored onto the target: a
   * status column the crawler had to be told about is a second answer to
   * "may we read this site?", and the first time the two disagree it is the
   * crawler's copy that decides — silently, and in the wrong direction.
   */
  async crawlBlockReason(targetId: number): Promise<CrawlBlockReason | null> {
    const channel = await this.channelRepository.findOne(
      { crawlTarget: targetId },
      { populate: ['agency'] },
    );
    // Not an agency's site at all (a test target, or one linked by hand): the
    // agency rules have nothing to say about it. `TourSink` still refuses to
    // ingest for a target with no channel behind it.
    if (!channel) return null;

    if (channel.agency.status === AgencyStatus.SUSPENDED) {
      return {
        code: 'crawler.blocked.agency_suspended',
        message: `Agency ${channel.agency.id} is suspended; crawling is stopped.`,
        params: { agencyId: channel.agency.id },
      };
    }
    if (channel.reviewStatus === WebsiteReviewStatus.REJECTED) {
      return {
        code: 'crawler.blocked.website_rejected',
        message: `Website channel ${channel.id} was rejected in review; crawling is stopped.`,
        params: { channelId: channel.id },
      };
    }
    return null;
  }

  /** Stop the recurring crawl behind one channel, if it has one running. */
  private async stopChannelCrawl(channel: AgencyChannelEntity): Promise<void> {
    const target = channel.crawlTarget;
    if (!target) return;

    const schedule = await this.schedules.getByTarget(target.id);
    if (!schedule?.enabled) return;

    await this.schedules.setEnabled(target.id, false);
    this.logger.log(
      `Disabled crawl schedule for target ${target.id} (channel ${channel.id}).`,
    );
  }

  /** Every crawl this agency has running, stopped. */
  private async stopAgencyCrawls(agencyId: number): Promise<void> {
    const channels = await this.channelRepository.find(
      { agency: agencyId, crawlTarget: { $ne: null } },
      { populate: ['crawlTarget'] },
    );

    for (const channel of channels) await this.stopChannelCrawl(channel);
  }

  // --- self-service (E4-1: the agency's own panel account) ---

  /**
   * Every agency this user may act for, resolved through their membership rows.
   * Usually one; the panel offers a switcher only when it is more than that.
   */
  async findForUser(userId: number): Promise<AgencyEntity[]> {
    const memberships = await this.members.activeMemberships(userId);
    return memberships.map((membership) => membership.agency);
  }

  /**
   * The single agency this user belongs to, or null before they register one.
   * Multiple memberships are ambiguous here on purpose — the guard resolves
   * that case from the request, and a service helper silently picking the first
   * one would hide it.
   */
  async findForUserSingle(userId: number): Promise<AgencyEntity | null> {
    const agencies = await this.findForUser(userId);
    return agencies.length === 1 ? agencies[0] : null;
  }

  /**
   * Signup step: an account claims one agency and owns it. New agencies start
   * {@link AgencyStatus.PENDING} — activation is a deliberate onboarding
   * decision (it gates public listing, docs/engine/e7-public-site.md §2), so it
   * is never self-served here.
   */
  async createForOwner(
    userId: number,
    dto: CreateMyAgencyDto,
  ): Promise<AgencyEntity> {
    const existing = await this.findForUser(userId);
    if (existing.length) {
      throw new CodedConflictException(
        'agency.already_registered',
        'An agency is already registered for this account.',
      );
    }

    // The agency and the ownership row are one act: an agency nobody can reach
    // is not a half-finished signup, it is an orphan.
    const agency = this.repository.create({
      name: dto.name,
      phone: dto.phone,
      licenseNumber: dto.licenseNumber,
    });
    this.members.createOwnership(agency, userId);
    await this.em.persistAndFlush(agency);

    // Onboarding is the cheapest moment to capture the site (E4-8), and it is
    // optional here on purpose: the Instagram half of the product works with no
    // website at all, and tours can be entered by hand (E1-6).
    //
    // Naming a site grants reading it (E4-11). Reading is the whole reason the
    // field is offered, so an address supplied with reading switched off would
    // sit inert until someone found a toggle they were never sent to. The terms
    // (§5) carry the disclosure, the signup form states it in place, and the
    // website surface is the off switch — which stops ingest outright, since
    // `tour.sink.ts` gates on `optIn`. `consentAt` is stamped here, so what the
    // audit trail records is the moment they accepted the terms.
    if (dto.website) {
      await this.setWebsiteChannel(agency, dto.website, true);
    }

    return agency;
  }

  /**
   * Staff-side creation (dashboard «افزودن آژانس»). Starts
   * {@link AgencyStatus.PENDING} like self-signup: activation is its own
   * decision with a stated reason (E4-9), recorded on the detail page, never a
   * side effect of creating the row.
   *
   * The manager, when named, owns the agency from the start — an accepted
   * ownership row, the same one self-signup writes — and is written in the same
   * flush as the agency, so neither can exist without the other.
   */
  async createByAdmin(
    dto: CreateAgencyDto,
    actor: UserEntity,
  ): Promise<AgencyEntity> {
    const owner = dto.owner ? await this.accounts.resolve(dto.owner) : null;

    const agency = this.repository.create({
      name: dto.name.trim(),
      phone: dto.phone,
      licenseNumber: dto.licenseNumber?.trim(),
      notes: dto.notes?.trim(),
    });
    if (owner) this.members.createOwnership(agency, owner);
    await this.em.persistAndFlush(agency);

    // Staff typing an address is not the agency agreeing to be read (E4-8), so
    // consent is only what the form explicitly recorded.
    if (dto.website) {
      await this.setWebsiteChannel(agency, dto.website, !!dto.crawlConsent);
    }

    this.logger.log(
      `Agency ${agency.id} created by user ${actor.id}${
        owner ? ` with owner user ${owner.id}` : ''
      }`,
    );

    if (owner) {
      const identity = owner.phone ? 'number' : 'email address';
      await this.notifier.notifyUser(
        owner,
        NotificationEvent.AGENCY_INVITATION,
        {
          message: `You are now the manager of the “${agency.name}” agency panel. Sign in with this ${identity} to manage it.`,
          link: '/dashboard',
          escalate: true,
          sms: {
            template: SmsTemplate.AGENCY_INVITATION,
            params: { agencyName: agency.name },
          },
          metadata: {
            agencyId: agency.id,
            role: Role.AGENCY_OWNER,
            agencyName: agency.name,
          },
        },
      );
    }

    return agency;
  }

  /**
   * Correct the agency manager's name, phone or email (dashboard detail page).
   * The owner is resolved from the membership row, never from the request, so
   * this cannot be pointed at an arbitrary account.
   */
  async updateOwnerContact(
    agencyId: number,
    dto: UpdateManagedAccountDto,
    actor: UserEntity,
  ): Promise<UserEntity> {
    await this.getByIdOrThrow(agencyId);
    const owner = await this.members.findOwner(agencyId);
    if (!owner) {
      throw new CodedNotFoundException(
        'agency.owner.not_found',
        'This agency has no manager to edit.',
        { id: agencyId },
      );
    }
    return this.accounts.updateContact(owner.id, dto, actor);
  }

  /**
   * Staff naming who owns the agency (detail page). The account is resolved the
   * way creation resolves it; the membership change is the member service's.
   */
  async changeOwnerByAdmin(
    agencyId: number,
    dto: ChangeAgencyOwnerDto,
    actor: UserEntity,
  ): Promise<UserEntity> {
    const agency = await this.getByIdOrThrow(agencyId);
    const { keepPreviousOwner, ...account } = dto;
    const owner = await this.accounts.resolve(account);
    await this.members.assignOwner(agency, owner, !!keepPreviousOwner, actor);
    return owner;
  }

  /** Identity only — the website has its own door, and so does membership. */
  async updateIdentity(
    agency: AgencyEntity,
    dto: UpsertMyAgencyDto,
  ): Promise<AgencyEntity> {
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
   * One channel by id, with the agency and crawl target loaded. Crawl
   * provisioning reads both: the agency's name becomes the target's name, and
   * the linked target's `baseUrl` is what a stale link is detected against.
   */
  findChannelById(id: number): Promise<AgencyChannelEntity | null> {
    return this.channelRepository.findOne(
      { id },
      { populate: ['agency', 'crawlTarget'] },
    );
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
      throw new CodedBadRequestException(
        'agency.website.invalid_url',
        'The website address is not valid.',
      );
    }

    // Naming a site is how an agency takes back "we have no website" (E4-11).
    // Here rather than in the controller so signup and the website surface —
    // the two doors that record an address — cannot disagree about it.
    agency.websiteDeclinedAt = undefined;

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

    // This reset is the review queue's *only* trigger (E4-10): the work item is
    // created by the same write that creates the need for it, so an operator's
    // inbox cannot drift from what agencies have actually done.
    if (addressChanged) this.resetWebsiteReview(existing);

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
      throw new CodedNotFoundException(
        'agency.website.not_found',
        'No website is registered for this agency.',
      );
    }

    if (channel.crawlTarget) {
      throw new CodedConflictException(
        'agency.website.crawl_active',
        'This website is linked to an active crawl and cannot be removed. Turn crawl consent off to stop it.',
      );
    }

    await this.em.removeAndFlush(channel);
  }

  /**
   * Records "we have no website" (E4-11), so the home screen can stop asking.
   *
   * Refuses while a channel exists rather than silently clearing it: an agency
   * that has given us an address has already answered the question, and a flag
   * that can contradict a real channel is two sources of truth for one fact.
   * The other direction is handled where a website is set — recording one is
   * how an agency changes its mind.
   */
  async setWebsiteDeclined(
    agency: AgencyEntity,
    declined: boolean,
  ): Promise<AgencyEntity> {
    if (declined) {
      const channel = await this.findChannel(
        agency.id,
        AgencyChannelType.WEBSITE,
      );
      if (channel) {
        throw new CodedConflictException(
          'agency.website.already_exists',
          'A website is already registered for this agency. Remove it first.',
        );
      }
    }

    agency.websiteDeclinedAt = declined ? new Date() : undefined;
    await this.em.persistAndFlush(agency);
    return agency;
  }

  async setPricingSettings(
    agency: AgencyEntity,
    settings: Pick<AgencyEntity, 'defaultPriceBasis'>,
  ): Promise<void> {
    agency.defaultPriceBasis = settings.defaultPriceBasis;
    await this.em.persistAndFlush(agency);
  }

  async setBookingSettings(
    agency: AgencyEntity,
    settings: Pick<AgencyEntity, 'instantCheckout'>,
  ): Promise<void> {
    agency.instantCheckout = settings.instantCheckout;
    await this.em.persistAndFlush(agency);
  }

  listChannels(agencyId: number) {
    return this.channelRepository.find(
      { agency: agencyId },
      // `crawlTarget` populated so the panel can read `lastCrawledAt` — being
      // linked and having actually been read are different things to an agency.
      // `reviewedBy` for the admin projection's "decided by whom"; the agency's
      // own response never carries it.
      {
        orderBy: { created_at: 'ASC' },
        populate: ['crawlTarget', 'reviewedBy'],
      },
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
    actor?: UserEntity,
  ): Promise<AgencyChannelEntity> {
    const agency = await this.getByIdOrThrow(agencyId);

    // Creating a website channel *with* its crawl target in one act is the
    // crawler wizard's آژانس آزمایشی path (§2.4): the operator is standing up a
    // site they chose, for an agency they just invented. Linking is the
    // acceptance decision there, so it is recorded as one — otherwise every
    // throwaway test agency files itself into the operator's own review queue.
    const selfAccepted =
      dto.type === AgencyChannelType.WEBSITE && !!dto.crawlTargetId;

    const channel = this.channelRepository.create({
      agency,
      type: dto.type,
      address: dto.address,
      optIn: dto.optIn ?? false,
      consentAt: dto.optIn ? new Date() : undefined,
      crawlTarget: dto.crawlTargetId
        ? this.em.getReference(CrawlTargetEntity, dto.crawlTargetId)
        : undefined,
      ...(selfAccepted
        ? {
            reviewStatus: WebsiteReviewStatus.APPROVED,
            reviewedAt: new Date(),
            reviewedBy: actor
              ? this.em.getReference(UserEntity, actor.id)
              : undefined,
            reviewNote:
              'Linked by an operator while the crawl target was created.',
          }
        : {}),
    });
    await this.em.persistAndFlush(channel);
    return channel;
  }

  /**
   * A review describes an address, so moving the address retires it — whichever
   * door the move came through. Cleared rather than carried across, because an
   * approval pointing at an unseen host is worse than no approval at all, and
   * because this is what returns the channel to the operator's queue.
   */
  private resetWebsiteReview(channel: AgencyChannelEntity): void {
    channel.reviewStatus = WebsiteReviewStatus.PENDING;
    channel.review = undefined;
    channel.reviewedAt = undefined;
    channel.reviewedBy = undefined;
    channel.reviewNote = undefined;
  }

  async updateChannel(
    channelId: number,
    dto: UpdateAgencyChannelDto,
  ): Promise<AgencyChannelEntity> {
    const channel = await this.getChannelOrThrow(channelId);
    if (dto.address !== undefined && dto.address !== channel.address) {
      channel.address = dto.address;
      // The admin door onto the same invariant. Rarer than the agency's own
      // route, and no less capable of pointing us somewhere nobody has looked.
      if (channel.type === AgencyChannelType.WEBSITE) {
        this.resetWebsiteReview(channel);
      }
    }
    if (dto.optIn !== undefined && dto.optIn !== channel.optIn) {
      channel.optIn = dto.optIn;
      channel.consentAt = dto.optIn ? new Date() : channel.consentAt;
    }
    if (dto.crawlTargetId !== undefined) {
      // Checked after the address block above, so a request that moves the
      // address *and* links in one call cannot slip past the reset it triggers.
      //
      // The gate (E4-10): a website reaches extraction only once a human has
      // accepted the address. Consent alone was never enough — it answers "may
      // we?", not "can we, and should we point a crawler here?" — and until now
      // the only thing standing between an unreviewed URL and a running crawler
      // was the operator remembering. Unlinking stays unconditional: stopping
      // must never need permission.
      if (
        dto.crawlTargetId !== null &&
        channel.type === AgencyChannelType.WEBSITE &&
        channel.reviewStatus !== WebsiteReviewStatus.APPROVED
      ) {
        throw new CodedConflictException(
          'agency.website.not_approved',
          'This agency website has not been approved. Decide on it first in the “Unreviewed websites” queue.',
        );
      }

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
      throw new CodedNotFoundException(
        'agency.channel.not_found',
        `Agency channel ${id} not found`,
        { id },
      );
    }
    return channel;
  }
}
