import { Entity, Enum, ManyToOne, Property } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { UserEntity } from 'src/user/user.entity';
import { AiUsageType } from '../ai.constants';

@Entity()
export class AiUsageEntity extends BaseEntity {
  @ManyToOne(() => UserEntity, { nullable: true })
  user?: UserEntity;

  @Property()
  model: string;

  @Property()
  inputTokens: number;

  @Property()
  outputTokens: number;

  @Property({ type: 'decimal', precision: 12, scale: 8, default: 0 })
  costUsd: number;

  @Enum({ items: () => AiUsageType })
  type: AiUsageType;

  @Property({ nullable: true })
  refId?: string;
}
