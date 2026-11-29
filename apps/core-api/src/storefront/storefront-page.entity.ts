import { Entity, ManyToOne, OneToOne, Property } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { PartnerEntity } from 'src/partner/partner.entity';
import { UserEntity } from 'src/user/user.entity';
import type { StorefrontPageData } from './storefront-page.validator';

/**
 * A partner's storefront home as a page document (E10-6). One per partner;
 * a partner without published data is shown the default template.
 *
 * `publishedData` and `draftData` are Puck's `Data` shape and are only ever
 * written as the output of `validateStorefrontPage()`: the editor's canvas
 * (brief 031) paints the draft into a same-origin iframe, so neither column
 * may ever hold anything the validator did not accept. They hold layout and
 * copy, never tour facts: the grid reads prices and dates when the page
 * renders.
 *
 * A row can hold only a draft: a partner who opens the editor before ever
 * publishing keeps seeing the default template, in each visitor's language,
 * until they press Publish. `version` counts publishes.
 */
@Entity()
export class StorefrontPageEntity extends BaseEntity<'version'> {
  @OneToOne(() => PartnerEntity, {
    owner: true,
    unique: true,
    deleteRule: 'cascade',
  })
  partner: PartnerEntity;

  @Property({ type: 'json', nullable: true })
  publishedData: StorefrontPageData | null = null;

  @Property({ type: 'timestamp', nullable: true })
  publishedAt: Date | null = null;

  @ManyToOne(() => UserEntity, { nullable: true })
  publishedBy: UserEntity | null = null;

  @Property()
  version: number = 0;

  /** The editor's autosaved work; null when nothing is unpublished. */
  @Property({ type: 'json', nullable: true })
  draftData: StorefrontPageData | null = null;

  @Property({ type: 'timestamp', nullable: true })
  draftUpdatedAt: Date | null = null;
}
