'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

/**
 * Data repair: an agency invitation to an identity with no account used to
 * create that account with only the membership row, never the platform `user`
 * role sign-up grants. The panel treats an account with no accepted platform
 * role as signed out, so those invitees could not reach the dashboard.
 *
 * Grant the missing role to every account that holds an agency role and no
 * platform role at all. Accounts with a non-accepted platform row are left
 * alone: that state was set deliberately elsewhere.
 */
class Migration20261127170000 extends Migration {

  async up() {
    this.addSql(`insert into "roles_entity" ("created_at", "updated_at", "role", "user_id", "agency_id", "invitation_status")
      select distinct now(), now(), 'user', r."user_id", null::int, 'accepted'
      from "roles_entity" r
      where r."agency_id" is not null
        and not exists (
          select 1 from "roles_entity" p
          where p."user_id" = r."user_id" and p."agency_id" is null
        );`);
  }

  async down() {
    // Irreversible by design: the repaired rows are indistinguishable from
    // roles granted at sign-up, and removing them would lock people out again.
  }

}
exports.Migration20261127170000 = Migration20261127170000;
