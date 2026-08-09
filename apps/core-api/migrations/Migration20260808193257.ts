'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

/**
 * E4-10: the website review becomes a state, not just evidence.
 *
 * Schema generated; the back-fill below is hand-added. Without it every
 * existing website lands in `pending` on first boot and the queue opens by
 * re-asking questions an operator already answered.
 */
class Migration20260808193257 extends Migration {

  async up() {
    this.addSql(`alter table "agency_channel_entity" add column "review_status" text check ("review_status" in ('pending', 'approved', 'rejected')) not null default 'pending', add column "reviewed_at" timestamptz null, add column "reviewed_by_id" int null, add column "review_note" text null;`);
    this.addSql(`alter table "agency_channel_entity" add constraint "agency_channel_entity_reviewed_by_id_foreign" foreign key ("reviewed_by_id") references "user_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`create index "agency_channel_entity_review_status_index" on "agency_channel_entity" ("review_status");`);

    // A website counts as already accepted if a human left either kind of trace
    // on it: a recorded Tier-0 result, or a crawl target an operator
    // deliberately linked (linking is a decision, and E1 predates the checklist
    // entirely). `reviewed_by_id` stays null — we genuinely don't know who
    // decided, and inventing an author would be worse than admitting that.
    this.addSql(
      `update "agency_channel_entity" set "review_status" = 'approved', "reviewed_at" = coalesce(("review"->>'checkedAt')::timestamptz, "updated_at") where "type" = 'website' and ("review" is not null or "crawl_target_id" is not null);`,
    );
  }

  async down() {
    this.addSql(`alter table "agency_channel_entity" drop constraint "agency_channel_entity_reviewed_by_id_foreign";`);

    this.addSql(`drop index "agency_channel_entity_review_status_index";`);
    this.addSql(`alter table "agency_channel_entity" drop column "review_status", drop column "reviewed_at", drop column "reviewed_by_id", drop column "review_note";`);
  }

}
exports.Migration20260808193257 = Migration20260808193257;
