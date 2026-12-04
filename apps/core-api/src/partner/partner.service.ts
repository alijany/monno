import {
  EntityRepository,
  FilterQuery,
  UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs';
import { Injectable, Logger } from '@nestjs/common';
import {
  CodedConflictException,
  CodedForbiddenException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { UpdateManagedAccountDto } from 'src/managed-account/dtos/managed-account.dto';
import { ManagedAccountService } from 'src/managed-account/managed-account.service';
import { UserEntity } from 'src/user/user.entity';
import {
  AdminCreatePartnerDto,
  ApplyPartnerDto,
  ChangePartnerStatusDto,
  PartnerListQueryDto,
  PartnerListResponse,
  SlugAvailabilityResponse,
  toPartnerReviewItem,
  UpdatePartnerDto,
} from './dtos/partner.dto';
import {
  EDITABLE_PARTNER_STATUSES,
  isSlugLocked,
  normalizePartnerSlug,
  PARTNER_PAGE_SIZE,
  PARTNER_TRANSITIONS,
  partnerSlugProblem,
  PartnerStatus,
} from './partner.constants';
import { PartnerEntity } from './partner.entity';

@Injectable()
export class PartnerService extends BaseRepositoryService<PartnerEntity> {
  private readonly logger = new Logger(PartnerService.name);

  constructor(
    @InjectRepository(PartnerEntity)
    protected repository: EntityRepository<PartnerEntity>,
    /** The manager staff name when creating a partner, and edits to them. */
    private readonly accounts: ManagedAccountService,
  ) {
    super(repository);
  }

  // --- applicant ---

  async findMine(user: UserEntity): Promise<PartnerEntity> {
    const partner = await this.repository.findOne({ owner: user.id });
    if (!partner) {
      throw new CodedNotFoundException(
        'partner.not_found',
        'You have not applied to the partner program.',
      );
    }
    return partner;
  }

  /**
   * The caller's partner when it may act as one (E10-3). Every other state,
   * including never having applied, is the same refusal: nothing a partner
   * does is open to anyone Monno has not approved.
   */
  async requireApproved(user: UserEntity): Promise<PartnerEntity> {
    const partner = await this.repository.findOne({ owner: user.id });
    if (partner?.status !== PartnerStatus.APPROVED) {
      throw new CodedForbiddenException(
        'partner.not_approved',
        'Only an approved partner can do this.',
      );
    }
    return partner;
  }

  async apply(user: UserEntity, dto: ApplyPartnerDto): Promise<PartnerEntity> {
    if (await this.repository.count({ owner: user.id })) {
      throw this.alreadyApplied();
    }
    await this.assertSlugFree(dto.slug, user);

    const partner = this.repository.create({
      owner: this.em.getReference(UserEntity, user.id),
      slug: dto.slug,
      displayName: dto.displayName,
      bio: dto.bio || undefined,
      channels: dto.channels.map(({ type, url }) => ({ type, url })),
      audienceDescription: dto.audienceDescription,
      status: PartnerStatus.PENDING,
      appliedAt: new Date(),
    });

    await this.flushUnique(partner, true);
    return partner;
  }

  /**
   * Edits while the application is still an application. Answering a
   * rejection puts it back in the queue as a fresh submission, so the queue's
   * oldest-first order does not bury it behind its own first attempt.
   */
  async updateMine(
    user: UserEntity,
    dto: UpdatePartnerDto,
  ): Promise<PartnerEntity> {
    const partner = await this.findMine(user);

    if (!EDITABLE_PARTNER_STATUSES.includes(partner.status)) {
      // Named before the general refusal: the slug is the one field whose
      // lock is permanent, and the applicant needs to know which it was.
      if (
        dto.slug !== undefined &&
        dto.slug !== partner.slug &&
        isSlugLocked(partner.status)
      ) {
        throw new CodedConflictException(
          'partner.slug_locked',
          'The storefront name cannot change after approval.',
        );
      }
      throw new CodedConflictException(
        'partner.not_editable',
        `The application cannot be edited while the partner is ${partner.status}.`,
        { status: partner.status },
      );
    }

    if (dto.slug !== undefined && dto.slug !== partner.slug) {
      await this.assertSlugFree(dto.slug, user);
      partner.slug = dto.slug;
    }
    if (dto.displayName !== undefined) partner.displayName = dto.displayName;
    if (dto.bio !== undefined) partner.bio = dto.bio || undefined;
    if (dto.channels !== undefined) {
      partner.channels = dto.channels.map(({ type, url }) => ({ type, url }));
    }
    if (dto.audienceDescription !== undefined) {
      partner.audienceDescription = dto.audienceDescription;
    }

    if (partner.status === PartnerStatus.REJECTED) {
      partner.status = PartnerStatus.PENDING;
      partner.appliedAt = new Date();
    }

    await this.flushUnique(partner, false);
    return partner;
  }

  /**
   * Answers rather than refuses, so the form can say why as the applicant
   * types. The caller's own slug is available to them.
   */
  async slugAvailability(
    raw: string,
    user: UserEntity,
  ): Promise<SlugAvailabilityResponse> {
    const slug = normalizePartnerSlug(raw);
    const problem = partnerSlugProblem(slug);
    if (problem) return { available: false, reason: problem };

    if (await this.slugHeldByOther(slug, user)) {
      return { available: false, reason: 'taken' };
    }
    return { available: true };
  }

  // --- admin ---

  async list(query: PartnerListQueryDto): Promise<PartnerListResponse> {
    const em = this.em.fork();
    const matching = searchWhere(query.search);
    const where: FilterQuery<PartnerEntity> = query.status
      ? { ...matching, status: query.status }
      : matching;
    const limit = query.limit ?? PARTNER_PAGE_SIZE;
    const offset = query.offset ?? 0;

    const [[rows, total], counts] = await Promise.all([
      em.findAndCount(PartnerEntity, where, {
        populate: ['owner', 'reviewedBy'],
        // Oldest first: this is a queue, and the longest wait goes next.
        orderBy: { appliedAt: 'ASC', id: 'ASC' },
        limit,
        offset,
      }),
      this.counts(matching),
    ]);

    return {
      items: rows.map(toPartnerReviewItem),
      total,
      limit,
      offset,
      counts,
    };
  }

  /**
   * Staff-side creation. The same rules as {@link apply} — one partner per
   * account, a free slug — with the owner named by staff rather than taken
   * from the session. Written in one flush with a newly created account, so
   * neither exists without the other.
   */
  async createByAdmin(
    dto: AdminCreatePartnerDto,
    actor: UserEntity,
  ): Promise<PartnerEntity> {
    const owner = await this.accounts.resolve(dto.owner);

    if (owner.id && (await this.repository.count({ owner: owner.id }))) {
      throw new CodedConflictException(
        'partner.owner_has_partner',
        'This person already has a partner account.',
      );
    }
    await this.assertSlugFree(dto.slug, owner);

    const partner = this.repository.create({
      owner,
      slug: dto.slug,
      displayName: dto.displayName,
      bio: dto.bio || undefined,
      channels: dto.channels.map(({ type, url }) => ({ type, url })),
      audienceDescription: dto.audienceDescription,
      status: PartnerStatus.PENDING,
      appliedAt: new Date(),
    });

    await this.flushUnique(partner, true);
    this.logger.log(
      `Partner ${partner.id} created by user ${actor.id} for user ${owner.id}`,
    );
    return this.getForReview(partner.id);
  }

  /** Correct the partner's owner: name, phone or email of their account. */
  async updateOwnerContact(
    id: number,
    dto: UpdateManagedAccountDto,
    actor: UserEntity,
  ): Promise<PartnerEntity> {
    const partner = await this.getForReview(id);
    await this.accounts.updateContact(partner.owner.id, dto, actor);
    return partner;
  }

  async getForReview(id: number): Promise<PartnerEntity> {
    const partner = await this.repository.findOne(
      { id },
      { populate: ['owner', 'reviewedBy'] },
    );
    if (!partner) {
      throw new CodedNotFoundException(
        'partner.not_found_by_id',
        `Partner ${id} not found`,
        { id },
      );
    }
    return partner;
  }

  async changeStatus(
    id: number,
    dto: ChangePartnerStatusDto,
    actor: UserEntity,
  ): Promise<PartnerEntity> {
    const partner = await this.getForReview(id);

    if (!PARTNER_TRANSITIONS[partner.status].includes(dto.status)) {
      throw new CodedConflictException(
        'partner.invalid_transition',
        `A ${partner.status} partner cannot become ${dto.status}.`,
        { from: partner.status, to: dto.status },
      );
    }

    partner.status = dto.status;
    // Replaced on every decision: a reinstatement must not keep showing the
    // suspension's reason.
    partner.reviewNote = dto.reviewNote || undefined;
    partner.reviewedAt = new Date();
    partner.reviewedBy = this.em.getReference(UserEntity, actor.id);

    await this.em.flush();
    await this.repository.populate(partner, ['reviewedBy']);

    this.logger.log(
      `Partner ${id} -> ${dto.status} by user ${actor.id}${
        partner.reviewNote ? `: ${partner.reviewNote}` : ''
      }`,
    );

    return partner;
  }

  // --- helpers ---

  private async counts(
    matching: PartnerSearchWhere = {},
  ): Promise<Record<PartnerStatus, number>> {
    const em = this.em.fork();
    const statuses = Object.values(PartnerStatus);
    const values = await Promise.all(
      statuses.map((status) =>
        em.count(PartnerEntity, { ...matching, status }),
      ),
    );
    return Object.fromEntries(
      statuses.map((status, index) => [status, values[index]]),
    ) as Record<PartnerStatus, number>;
  }

  /** Any status counts: a rejected or suspended partner still holds its name. */
  private async slugHeldByOther(slug: string, user: UserEntity) {
    const holder = await this.repository.findOne(
      { slug },
      { fields: ['id', 'owner'] },
    );
    return !!holder && holder.owner.id !== user.id;
  }

  private async assertSlugFree(slug: string, user: UserEntity) {
    if (await this.slugHeldByOther(slug, user)) throw this.slugTaken(slug);
  }

  /**
   * The checks above read before writing, so two concurrent requests can both
   * pass them. The unique constraints are the actual guarantee; this turns
   * their refusal into the same coded answer the read would have given.
   */
  private async flushUnique(partner: PartnerEntity, isNew: boolean) {
    const ownerId = partner.owner.id;
    const slug = partner.slug;

    try {
      await this.em.persistAndFlush(partner);
    } catch (error) {
      if (!(error instanceof UniqueConstraintViolationException)) throw error;

      // The failed flush leaves the unit of work holding the rejected row.
      this.em.clear();
      if (isNew && (await this.repository.count({ owner: ownerId }))) {
        throw this.alreadyApplied();
      }
      throw this.slugTaken(slug);
    }
  }

  private alreadyApplied() {
    return new CodedConflictException(
      'partner.already_applied',
      'You have already applied to the partner program.',
    );
  }

  private slugTaken(slug: string) {
    return new CodedConflictException(
      'partner.slug_taken',
      `The storefront name ${slug} is taken.`,
      { slug },
    );
  }
}

/** The admin list's free-text filter; `{}` when there is nothing to match. */
type PartnerSearchWhere = { $or?: FilterQuery<PartnerEntity>[] };

function searchWhere(search?: string): PartnerSearchWhere {
  const trimmed = search?.trim();
  if (!trimmed) return {};
  const like = `%${trimmed.replace(/[\\%_]/g, '\\$&')}%`;
  return {
    $or: [
      { displayName: { $ilike: like } },
      { slug: { $ilike: like } },
      { owner: { firstName: { $ilike: like } } },
      { owner: { lastName: { $ilike: like } } },
      { owner: { phone: { $ilike: like } } },
      { owner: { email: { $ilike: like } } },
    ],
  };
}
