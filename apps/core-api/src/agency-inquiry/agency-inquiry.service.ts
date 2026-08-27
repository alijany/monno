import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs';
import { Injectable } from '@nestjs/common';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { UserEntity } from 'src/user/user.entity';
import {
  AgencyInquiryKind,
  AgencyInquiryStatus,
} from './agency-inquiry.constants';
import { AgencyInquiryEntity } from './agency-inquiry.entity';
import {
  CreateAgencyInquiryDto,
  CreateSupportInquiryDto,
  UpdateAgencyInquiryDto,
} from './dtos/agency-inquiry.dto';
import { CodedNotFoundException } from 'src/libs/error/error.exception.coded';

@Injectable()
export class AgencyInquiryService extends BaseRepositoryService<AgencyInquiryEntity> {
  constructor(
    @InjectRepository(AgencyInquiryEntity)
    protected repository: EntityRepository<AgencyInquiryEntity>,
  ) {
    super(repository);
  }

  createInquiry(dto: CreateAgencyInquiryDto) {
    return this.create({
      kind: dto.kind,
      agencyName: dto.agencyName,
      contactName: dto.contactName,
      phone: dto.phone,
      message: dto.message,
      locale: dto.locale,
    });
  }

  /**
   * The panel's door (E7-6). Identity is passed in already resolved from the
   * session — never from the body — and truncated to the columns' widths,
   * since a user's full name and an agency's name are both unbounded upstream.
   */
  createSupportInquiry(
    dto: CreateSupportInquiryDto,
    identity: { agencyName: string; contactName: string },
  ) {
    return this.create({
      kind: AgencyInquiryKind.SUPPORT,
      agencyName: identity.agencyName.slice(0, 120),
      contactName: identity.contactName.slice(0, 100),
      phone: dto.phone,
      message: dto.message,
      locale: dto.locale,
    });
  }

  list(status?: AgencyInquiryStatus) {
    return this.repository.find(status ? { status } : {}, {
      orderBy: { created_at: 'ASC', id: 'ASC' },
      populate: ['statusChangedBy'],
    });
  }

  async updateStatus(
    id: number,
    dto: UpdateAgencyInquiryDto,
    user: UserEntity,
  ) {
    const inquiry = await this.repository.findOne({ id });
    if (!inquiry) {
      throw new CodedNotFoundException(
        'inquiry.not_found',
        `Agency inquiry ${id} not found`,
        { id },
      );
    }

    inquiry.status = dto.status;
    inquiry.statusChangedAt = new Date();
    inquiry.statusChangedBy = user;
    if (dto.adminNote !== undefined) {
      inquiry.adminNote = dto.adminNote || undefined;
    }

    await this.persistAndFlush(inquiry);
    await this.repository.populate(inquiry, ['statusChangedBy']);
    return inquiry;
  }
}
