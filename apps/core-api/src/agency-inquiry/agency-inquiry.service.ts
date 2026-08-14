import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs';
import { Injectable, NotFoundException } from '@nestjs/common';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { UserEntity } from 'src/user/user.entity';
import { AgencyInquiryStatus } from './agency-inquiry.constants';
import { AgencyInquiryEntity } from './agency-inquiry.entity';
import {
  CreateAgencyInquiryDto,
  UpdateAgencyInquiryDto,
} from './dtos/agency-inquiry.dto';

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
      throw new NotFoundException(`Agency inquiry ${id} not found`);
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
