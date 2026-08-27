import {
  Collection,
  Entity,
  OneToMany,
  Property,
  Unique,
  types,
} from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { RolesEntity } from 'src/roles/roles.entity';

@Entity()
export class UserEntity extends BaseEntity {
  @Property({ nullable: true })
  firstName?: string;

  @Property({ nullable: true })
  lastName?: string;

  // Virtual property for full name
  get name(): string {
    return `${this.firstName || ''} ${this.lastName || ''}`.trim() || undefined;
  }

  @Property({ nullable: true, type: types.bigint })
  @Unique()
  chatId?: number;

  @Property({ nullable: true })
  @Unique()
  phone?: string;

  @Property({ nullable: true })
  profilePicture?: string;

  /**
   * The language this person's sessions negotiated, recorded at OTP
   * verification. It is not a setting and has no control anywhere in the UI
   * (`docs/engine/localization.md`, requirement 2) — it exists so an
   * out-of-band message, which has no request to read a locale from, can still
   * be written in a language they read. Null means Persian.
   */
  @Property({ nullable: true })
  locale?: string;

  @OneToMany(() => RolesEntity, (role) => role.user)
  roles = new Collection<RolesEntity>(this);
}
