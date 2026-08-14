'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

/**
 * Ownership moves from `agency_entity.owner_id` onto the membership rows added
 * by the previous migration, and the roles table gains the constraint that
 * keeps a row coherent with its scope.
 *
 * The backfill runs *before* the column is dropped — hand-written, since the
 * generated version dropped it with nothing to copy the values into.
 */
class Migration20260814164313 extends Migration {

  async up() {
    this.addSql(`insert into "roles_entity" ("user_id", "agency_id", "role", "invitation_status", "created_at", "updated_at")
      select "owner_id", "id", 'agency_owner', 'accepted', now(), now()
        from "agency_entity" where "owner_id" is not null
      on conflict ("user_id", "agency_id") do nothing;`);

    this.addSql(`alter table "agency_entity" drop constraint "agency_entity_owner_id_foreign";`);

    this.addSql(`drop index "agency_entity_owner_id_index";`);
    this.addSql(`alter table "agency_entity" drop column "owner_id";`);

    // A platform role has no agency; an agency role must have one. Both
    // nonsense combinations are reachable in a table that holds the two kinds,
    // so the database refuses them rather than trusting every write path.
    this.addSql(`alter table "roles_entity" add constraint "roles_entity_scope_check" check (
      ("role" in ('agency_owner', 'agency_member') and "agency_id" is not null) or
      ("role" in ('admin', 'user') and "agency_id" is null)
    );`);
  }

  async down() {
    this.addSql(`alter table "roles_entity" drop constraint if exists "roles_entity_scope_check";`);

    this.addSql(`alter table "agency_entity" add column "owner_id" int4 null;`);
    this.addSql(`alter table "agency_entity" add constraint "agency_entity_owner_id_foreign" foreign key ("owner_id") references "user_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`create index "agency_entity_owner_id_index" on "agency_entity" ("owner_id");`);

    this.addSql(`update "agency_entity" set "owner_id" = "roles_entity"."user_id"
      from "roles_entity"
      where "roles_entity"."agency_id" = "agency_entity"."id"
        and "roles_entity"."role" = 'agency_owner';`);

    this.addSql(`delete from "roles_entity" where "role" in ('agency_owner', 'agency_member');`);
  }

}
exports.Migration20260814164313 = Migration20260814164313;
