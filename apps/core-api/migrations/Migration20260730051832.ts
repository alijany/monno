'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260730051832 extends Migration {

  async up() {
    this.addSql(`create table "agency_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "name" varchar(255) not null, "status" text check ("status" in ('pending', 'active', 'suspended')) not null default 'pending', "license_number" varchar(255) null, "phone" varchar(255) null, "notes" text null);`);

    this.addSql(`create table "crawl_target_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "site_key" varchar(255) not null, "name" varchar(255) not null, "base_url" varchar(255) not null, "start_path" varchar(255) null, "status" text check ("status" in ('ready', 'running', 'error', 'not_configured')) not null default 'not_configured', "accessibility" text check ("accessibility" in ('online', 'offline', 'unknown')) not null default 'unknown', "requires_auth" boolean not null default false, "config" jsonb null, "last_error" varchar(255) null, "last_crawled_at" timestamptz null);`);
    this.addSql(`create index "crawl_target_entity_site_key_index" on "crawl_target_entity" ("site_key");`);

    this.addSql(`create table "crawl_session_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "target_id" int not null, "auth_status" text check ("auth_status" in ('login_required', 'otp_pending', 'logged_in', 'error')) not null default 'login_required', "phone" varchar(255) null, "challenge_ref" varchar(255) null, "session_data" jsonb null, "expires_at" timestamptz null, "last_error" varchar(255) null);`);

    this.addSql(`create table "crawl_schedule_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "target_id" int not null, "enabled" boolean not null default false, "cron" varchar(255) not null, "timezone" varchar(255) not null default 'UTC', "crawl_delay_ms" int null, "max_scrolls" int null, "last_run_at" timestamptz null, "last_job_id" int null);`);
    this.addSql(`alter table "crawl_schedule_entity" add constraint "crawl_schedule_entity_target_id_unique" unique ("target_id");`);

    this.addSql(`create table "crawl_job_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "target_id" int not null, "status" text check ("status" in ('pending', 'queued', 'running', 'completed', 'failed', 'canceled')) not null default 'pending', "params" jsonb null, "stats" jsonb null, "debug" jsonb null, "error" text null, "started_at" timestamptz null, "finished_at" timestamptz null);`);

    this.addSql(`create table "agency_channel_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "agency_id" int not null, "type" text check ("type" in ('website', 'telegram', 'instagram', 'bot', 'manual')) not null, "address" varchar(255) not null, "opt_in" boolean not null default false, "consent_at" timestamptz null, "crawl_target_id" int null);`);
    this.addSql(`create index "agency_channel_entity_crawl_target_id_index" on "agency_channel_entity" ("crawl_target_id");`);

    this.addSql(`create table "extraction_recipe_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "target_id" int not null, "version" int not null, "status" text check ("status" in ('draft', 'validating', 'active', 'rejected', 'retired')) not null default 'draft', "spec" jsonb not null, "engine_version" int not null default 1, "notes" varchar(255) null, "generation" jsonb null, "validation" jsonb null);`);
    this.addSql(`create index "extraction_recipe_entity_target_id_index" on "extraction_recipe_entity" ("target_id");`);
    this.addSql(`alter table "extraction_recipe_entity" add constraint "extraction_recipe_entity_target_id_version_unique" unique ("target_id", "version");`);

    this.addSql(`create table "site_sample_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "target_id" int not null, "url" varchar(255) not null, "page_type" varchar(255) not null, "snapshot_ref" varchar(255) null, "labeled_extraction" jsonb not null, "labeled_at" timestamptz not null, "model" varchar(255) null, "recipe_version" int null);`);
    this.addSql(`create index "site_sample_entity_target_id_index" on "site_sample_entity" ("target_id");`);
    this.addSql(`alter table "site_sample_entity" add constraint "site_sample_entity_target_id_url_unique" unique ("target_id", "url");`);

    this.addSql(`create table "sms_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "to" varchar(255) not null, "from" varchar(255) not null, "message" varchar(255) not null, "metadata" jsonb not null, "status" text check ("status" in ('pending', 'sent', 'delivered', 'failed')) not null default 'pending');`);

    this.addSql(`create table "tour_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "agency_id" int not null, "source_channel_id" int null, "channel" text check ("channel" in ('website', 'telegram', 'instagram', 'bot', 'manual')) not null, "external_id" varchar(255) null, "source_url" varchar(255) null, "images" jsonb null, "title" varchar(255) null, "destination" varchar(255) null, "origin" varchar(255) null, "hotel_name" varchar(255) null, "hotel_stars" int null, "flight_type" varchar(255) null, "nights" int null, "services" jsonb null, "departure_date" timestamptz null, "return_date" timestamptz null, "departure_date_raw" varchar(255) null, "return_date_raw" varchar(255) null, "price_amount" bigint null, "price_to_amount" bigint null, "price_currency" varchar(255) not null default 'IRT', "price_basis" text check ("price_basis" in ('per_person', 'per_room', 'total', 'unknown')) not null default 'unknown', "capacity_status" text check ("capacity_status" in ('available', 'filled', 'unknown')) not null default 'unknown', "capacity_confirmed_at" timestamptz null, "source_seen_at" timestamptz not null, "source_status" text check ("source_status" in ('active', 'candidate_removed', 'removed')) not null default 'active', "fingerprint" varchar(255) null, "raw" jsonb null);`);
    this.addSql(`create index "tour_entity_external_id_index" on "tour_entity" ("external_id");`);
    this.addSql(`create index "tour_entity_destination_index" on "tour_entity" ("destination");`);
    this.addSql(`create index "tour_entity_fingerprint_index" on "tour_entity" ("fingerprint");`);
    this.addSql(`alter table "tour_entity" add constraint "tour_entity_agency_id_channel_external_id_unique" unique ("agency_id", "channel", "external_id");`);

    this.addSql(`create table "tour_variant_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "tour_id" int not null, "variant_key" varchar(255) not null, "hotel_name" varchar(255) null, "hotel_stars" int null, "room_basis" varchar(255) null, "flight_type" varchar(255) null, "price_amount" bigint null, "price_currency" varchar(255) not null default 'IRT', "price_basis" text check ("price_basis" in ('per_person', 'per_room', 'total', 'unknown')) not null default 'unknown', "capacity_status" text check ("capacity_status" in ('available', 'filled', 'unknown')) not null default 'unknown', "sort_order" int null, "fingerprint" varchar(255) null, "source_seen_at" timestamptz not null, "source_status" text check ("source_status" in ('active', 'candidate_removed', 'removed')) not null default 'active', "raw" jsonb null);`);
    this.addSql(`create index "tour_variant_entity_variant_key_index" on "tour_variant_entity" ("variant_key");`);
    this.addSql(`create index "tour_variant_entity_fingerprint_index" on "tour_variant_entity" ("fingerprint");`);
    this.addSql(`alter table "tour_variant_entity" add constraint "tour_variant_entity_tour_id_variant_key_unique" unique ("tour_id", "variant_key");`);

    this.addSql(`create table "user_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "first_name" varchar(255) null, "last_name" varchar(255) null, "national_id" varchar(255) null, "organization_name" varchar(255) null, "organization_registration_number" varchar(255) null, "organization_national_id" varchar(255) null, "organization_representative" varchar(255) null, "chat_id" bigint null, "phone" varchar(255) null, "profile_picture" varchar(255) null, "user_type" varchar(255) not null default 'individual');`);
    this.addSql(`alter table "user_entity" add constraint "user_entity_chat_id_unique" unique ("chat_id");`);
    this.addSql(`alter table "user_entity" add constraint "user_entity_phone_unique" unique ("phone");`);

    this.addSql(`create table "roles_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "role" text check ("role" in ('admin', 'owner', 'manager', 'member', 'user', 'guest')) not null default 'user', "description" varchar(255) null, "user_id" int not null, "invitation_status" text check ("invitation_status" in ('pending', 'awaiting_profile_completion', 'accepted')) not null default 'pending');`);

    this.addSql(`create table "notification_preference_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "user_id" int not null, "category" text check ("category" in ('system', 'general')) not null, "enabled" boolean not null default true, "sms_enabled" boolean not null default true, "email_enabled" boolean not null default true, "app_push_enabled" boolean not null default true, "telegram_enabled" boolean not null default true);`);

    this.addSql(`create table "notification_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "user_id" int null, "recipient_phone" varchar(255) null, "recipient_chat_id" bigint null, "type" text check ("type" in ('sms', 'email', 'app_push', 'telegram_bot', 'system')) not null, "category" text check ("category" in ('system', 'general')) not null default 'general', "message" varchar(255) not null, "link" varchar(255) null, "metadata" jsonb not null, "status" text check ("status" in ('pending', 'sent', 'delivered', 'failed', 'canceled')) not null default 'pending', "priority" varchar(255) not null default 'normal', "is_read" boolean not null default false, "read_at" timestamptz null, "sent_at" timestamptz null, "error_message" varchar(255) null);`);

    this.addSql(`create table "ai_usage_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "user_id" int null, "model" varchar(255) not null, "input_tokens" int not null, "output_tokens" int not null, "cost_usd" numeric(12,8) not null default 0, "type" text check ("type" in ('chat', 'task', 'validation')) not null, "ref_id" varchar(255) null);`);

    this.addSql(`create table "ai_task_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "user_id" int not null, "prompt" text not null, "model" varchar(255) not null default 'openai/gpt-4o-mini', "status" text check ("status" in ('pending', 'processing', 'completed', 'failed')) not null default 'pending', "result" text null, "error" text null, "usage_id" int null);`);
    this.addSql(`alter table "ai_task_entity" add constraint "ai_task_entity_usage_id_unique" unique ("usage_id");`);

    this.addSql(`create table "ai_chat_session_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "user_id" int not null, "model" varchar(255) not null default 'openai/gpt-4o-mini', "title" varchar(255) null, "system_prompt" text null);`);

    this.addSql(`create table "ai_chat_message_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "session_id" int not null, "role" text check ("role" in ('user', 'assistant', 'system')) not null, "content" text not null, "usage_id" int null);`);
    this.addSql(`alter table "ai_chat_message_entity" add constraint "ai_chat_message_entity_usage_id_unique" unique ("usage_id");`);

    this.addSql(`alter table "crawl_session_entity" add constraint "crawl_session_entity_target_id_foreign" foreign key ("target_id") references "crawl_target_entity" ("id") on update cascade;`);

    this.addSql(`alter table "crawl_schedule_entity" add constraint "crawl_schedule_entity_target_id_foreign" foreign key ("target_id") references "crawl_target_entity" ("id") on update cascade;`);

    this.addSql(`alter table "crawl_job_entity" add constraint "crawl_job_entity_target_id_foreign" foreign key ("target_id") references "crawl_target_entity" ("id") on update cascade;`);

    this.addSql(`alter table "agency_channel_entity" add constraint "agency_channel_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "agency_channel_entity" add constraint "agency_channel_entity_crawl_target_id_foreign" foreign key ("crawl_target_id") references "crawl_target_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "extraction_recipe_entity" add constraint "extraction_recipe_entity_target_id_foreign" foreign key ("target_id") references "crawl_target_entity" ("id") on update cascade;`);

    this.addSql(`alter table "site_sample_entity" add constraint "site_sample_entity_target_id_foreign" foreign key ("target_id") references "crawl_target_entity" ("id") on update cascade;`);

    this.addSql(`alter table "tour_entity" add constraint "tour_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "tour_entity" add constraint "tour_entity_source_channel_id_foreign" foreign key ("source_channel_id") references "agency_channel_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "tour_variant_entity" add constraint "tour_variant_entity_tour_id_foreign" foreign key ("tour_id") references "tour_entity" ("id") on update cascade on delete cascade;`);

    this.addSql(`alter table "roles_entity" add constraint "roles_entity_user_id_foreign" foreign key ("user_id") references "user_entity" ("id") on update cascade;`);

    this.addSql(`alter table "notification_preference_entity" add constraint "notification_preference_entity_user_id_foreign" foreign key ("user_id") references "user_entity" ("id") on update cascade;`);

    this.addSql(`alter table "notification_entity" add constraint "notification_entity_user_id_foreign" foreign key ("user_id") references "user_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "ai_usage_entity" add constraint "ai_usage_entity_user_id_foreign" foreign key ("user_id") references "user_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "ai_task_entity" add constraint "ai_task_entity_user_id_foreign" foreign key ("user_id") references "user_entity" ("id") on update cascade;`);
    this.addSql(`alter table "ai_task_entity" add constraint "ai_task_entity_usage_id_foreign" foreign key ("usage_id") references "ai_usage_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "ai_chat_session_entity" add constraint "ai_chat_session_entity_user_id_foreign" foreign key ("user_id") references "user_entity" ("id") on update cascade;`);

    this.addSql(`alter table "ai_chat_message_entity" add constraint "ai_chat_message_entity_session_id_foreign" foreign key ("session_id") references "ai_chat_session_entity" ("id") on update cascade;`);
    this.addSql(`alter table "ai_chat_message_entity" add constraint "ai_chat_message_entity_usage_id_foreign" foreign key ("usage_id") references "ai_usage_entity" ("id") on update cascade on delete set null;`);
  }

}
exports.Migration20260730051832 = Migration20260730051832;
