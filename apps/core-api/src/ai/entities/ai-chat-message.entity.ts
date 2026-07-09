import { Entity, Enum, ManyToOne, OneToOne, Property } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { AiChatRole } from '../ai.constants';
import { AiChatSessionEntity } from './ai-chat-session.entity';
import { AiUsageEntity } from './ai-usage.entity';

@Entity()
export class AiChatMessageEntity extends BaseEntity {
  @ManyToOne(() => AiChatSessionEntity)
  session: AiChatSessionEntity;

  @Enum({ items: () => AiChatRole })
  role: AiChatRole;

  @Property({ type: 'text' })
  content: string;

  @OneToOne(() => AiUsageEntity, { nullable: true, owner: true })
  usage?: AiUsageEntity;
}
