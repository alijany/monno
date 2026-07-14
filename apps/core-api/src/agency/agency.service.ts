import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable, NotFoundException } from '@nestjs/common';
import { CrawlTargetEntity } from 'src/crawler/targets/crawl-target.entity';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { AgencyChannelEntity } from './agency-channel.entity';
import { AgencyEntity } from './agency.entity';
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
