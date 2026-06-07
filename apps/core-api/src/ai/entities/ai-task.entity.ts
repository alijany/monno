import { Entity, Enum, ManyToOne, OneToOne, Property } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { UserEntity } from 'src/user/user.entity';
import { AiTaskStatus, DEFAULT_AI_MODEL } from '../ai.constants';
import { AiUsageEntity } from './ai-usage.entity';

@Entity()
export class AiTaskEntity extends BaseEntity {
  @ManyToOne(() => UserEntity)
  user: UserEntity;

  @Property({ type: 'text' })
  prompt: string;

  @Property({ default: DEFAULT_AI_MODEL })
  model: string;

  @Enum({ items: () => AiTaskStatus, default: AiTaskStatus.PENDING })
  status: AiTaskStatus;

  @Property({ nullable: true, type: 'text' })
  result?: string;

  @Property({ nullable: true, type: 'text' })
  error?: string;

  @OneToOne(() => AiUsageEntity, { nullable: true, owner: true })
  usage?: AiUsageEntity;
}
