import {
  Collection,
  Entity,
  ManyToOne,
  OneToMany,
  Property,
} from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { UserEntity } from 'src/user/user.entity';
import { AiChatMessageEntity } from './ai-chat-message.entity';
import { DEFAULT_AI_MODEL } from '../ai.constants';

@Entity()
export class AiChatSessionEntity extends BaseEntity {
  @ManyToOne(() => UserEntity)
  user: UserEntity;

  @Property({ default: DEFAULT_AI_MODEL })
  model: string;

  @Property({ nullable: true })
  title?: string;

  @Property({ nullable: true, type: 'text' })
  systemPrompt?: string;

  @OneToMany(() => AiChatMessageEntity, (msg) => msg.session)
  messages = new Collection<AiChatMessageEntity>(this);
}
