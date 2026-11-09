'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

/**
 * Crawl run ownership (E1-15): per-target live-run claim, schedule occurrence
 * identity, dispatch accounting, worker lease and deadline.
 *
 * Stop old crawl workers before deploying: they do not hold leases, so a run
 * they are still executing would be finalized by the new reconciler.
 */
class Migration20261109050132 extends Migration {

  async up() {
    this.addSql(`alter table "crawl_job_entity" add column "failure_reason" text check ("failure_reason" in ('error', 'interrupted', 'timed_out', 'dispatch_failed', 'legacy_unknown')) null, add column "schedule_id" int null, add column "scheduled_for" timestamptz null, add column "dispatch_attempts" int not null default 0, add column "last_dispatch_at" timestamptz null, add column "lease_token" varchar(255) null, add column "lease_expires_at" timestamptz null, add column "deadline_at" timestamptz null;`);

    // Older live rows for a target that has a newer one could never have been
    // told apart before; the newest keeps the claim, the rest are recorded as
    // unknown. Remaining in-flight rows are left for the reconciler.
    this.addSql(`update "crawl_job_entity" as "older" set "status" = 'failed', "failure_reason" = 'legacy_unknown', "error" = coalesce("older"."error", 'This run was in progress before run tracking was introduced; its outcome is unknown.'), "finished_at" = coalesce("older"."finished_at", now()) where "older"."status" in ('pending', 'queued', 'running') and exists (select 1 from "crawl_job_entity" as "newer" where "newer"."target_id" = "older"."target_id" and "newer"."status" in ('pending', 'queued', 'running') and ("newer"."created_at", "newer"."id") > ("older"."created_at", "older"."id"));`);

    this.addSql(`create unique index "crawl_job_entity_live_target_unique" on "crawl_job_entity" ("target_id") where "status" in ('pending', 'queued', 'running');`);
    this.addSql(`alter table "crawl_job_entity" add constraint "crawl_job_entity_schedule_id_scheduled_for_unique" unique ("schedule_id", "scheduled_for");`);

    this.addSql(`alter table "crawl_schedule_entity" add column "last_occurrence_at" timestamptz null, add column "revision" int not null default 0;`);
    // Owe each schedule only what it missed since it last enqueued.
    this.addSql(`update "crawl_schedule_entity" set "last_occurrence_at" = coalesce("last_run_at", now());`);
  }

  async down() {
    this.addSql(`alter table "crawl_schedule_entity" drop column "last_occurrence_at", drop column "revision";`);

    this.addSql(`alter table "crawl_job_entity" drop constraint "crawl_job_entity_schedule_id_scheduled_for_unique";`);
    this.addSql(`drop index "crawl_job_entity_live_target_unique";`);
    this.addSql(`alter table "crawl_job_entity" drop column "failure_reason", drop column "schedule_id", drop column "scheduled_for", drop column "dispatch_attempts", drop column "last_dispatch_at", drop column "lease_token", drop column "lease_expires_at", drop column "deadline_at";`);
  }

}
exports.Migration20261109050132 = Migration20261109050132;
