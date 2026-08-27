'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260827164725 extends Migration {

  async up() {
    this.addSql(`create table "location_countries" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "geoname_id" int not null, "iso2" varchar(2) not null, "iso3" varchar(3) null, "name_en" varchar(255) not null, "name_fa" varchar(255) null, "continent" varchar(255) null, "capital" varchar(255) null);`);
    this.addSql(`alter table "location_countries" add constraint "location_countries_geoname_id_unique" unique ("geoname_id");`);
    this.addSql(`create index "location_countries_iso2_index" on "location_countries" ("iso2");`);
    this.addSql(`alter table "location_countries" add constraint "location_countries_iso2_unique" unique ("iso2");`);
    this.addSql(`create index "location_countries_name_fa_index" on "location_countries" ("name_fa");`);

    this.addSql(`create table "crawl_target_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "site_key" varchar(255) not null, "name" varchar(255) not null, "base_url" varchar(255) not null, "start_path" varchar(255) null, "status" text check ("status" in ('ready', 'running', 'error', 'not_configured')) not null default 'not_configured', "accessibility" text check ("accessibility" in ('online', 'offline', 'unknown')) not null default 'unknown', "requires_auth" boolean not null default false, "config" jsonb null, "last_error" varchar(255) null, "last_crawled_at" timestamptz null);`);
    this.addSql(`create index "crawl_target_entity_site_key_index" on "crawl_target_entity" ("site_key");`);

    this.addSql(`create table "crawl_session_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "target_id" int not null, "auth_status" text check ("auth_status" in ('login_required', 'otp_pending', 'logged_in', 'error')) not null default 'login_required', "phone" varchar(255) null, "challenge_ref" varchar(255) null, "session_data" jsonb null, "expires_at" timestamptz null, "last_error" varchar(255) null);`);

    this.addSql(`create table "crawl_schedule_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "target_id" int not null, "enabled" boolean not null default false, "cron" varchar(255) not null, "timezone" varchar(255) not null default 'UTC', "crawl_delay_ms" int null, "max_scrolls" int null, "last_run_at" timestamptz null, "last_job_id" int null);`);
    this.addSql(`alter table "crawl_schedule_entity" add constraint "crawl_schedule_entity_target_id_unique" unique ("target_id");`);

    this.addSql(`create table "crawl_job_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "target_id" int not null, "status" text check ("status" in ('pending', 'queued', 'running', 'completed', 'failed', 'canceled')) not null default 'pending', "params" jsonb null, "stats" jsonb null, "debug" jsonb null, "error" text null, "started_at" timestamptz null, "finished_at" timestamptz null);`);

    this.addSql(`create table "extraction_recipe_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "target_id" int not null, "version" int not null, "status" text check ("status" in ('draft', 'validating', 'active', 'rejected', 'retired')) not null default 'draft', "spec" jsonb not null, "engine_version" int not null default 1, "notes" varchar(255) null, "generation" jsonb null, "validation" jsonb null);`);
    this.addSql(`create index "extraction_recipe_entity_target_id_index" on "extraction_recipe_entity" ("target_id");`);
    this.addSql(`alter table "extraction_recipe_entity" add constraint "extraction_recipe_entity_target_id_version_unique" unique ("target_id", "version");`);

    this.addSql(`create table "location_provinces" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "geoname_id" int not null, "country_id" int not null, "code" varchar(255) not null, "name_en" varchar(255) not null, "name_fa" varchar(255) null);`);
    this.addSql(`alter table "location_provinces" add constraint "location_provinces_geoname_id_unique" unique ("geoname_id");`);
    this.addSql(`create index "location_provinces_country_id_index" on "location_provinces" ("country_id");`);
    this.addSql(`create index "location_provinces_name_fa_index" on "location_provinces" ("name_fa");`);

    this.addSql(`create table "location_cities" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "geoname_id" int not null, "country_id" int not null, "province_id" int null, "name_en" varchar(255) not null, "name_fa" varchar(255) null, "latitude" real not null, "longitude" real not null, "population" int not null default 0, "timezone" varchar(255) null);`);
    this.addSql(`alter table "location_cities" add constraint "location_cities_geoname_id_unique" unique ("geoname_id");`);
    this.addSql(`create index "location_cities_country_id_index" on "location_cities" ("country_id");`);
    this.addSql(`create index "location_cities_name_en_index" on "location_cities" ("name_en");`);
    this.addSql(`create index "location_cities_name_fa_index" on "location_cities" ("name_fa");`);

    this.addSql(`create table "location_aliases" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "normalized_name" varchar(255) not null, "name" varchar(255) not null, "language" varchar(8) not null, "city_id" int null, "country_id" int null, "is_preferred" boolean not null default false);`);
    this.addSql(`create index "location_aliases_normalized_name_index" on "location_aliases" ("normalized_name");`);

    this.addSql(`create table "site_sample_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "target_id" int not null, "url" varchar(255) not null, "page_type" varchar(255) not null, "snapshot_ref" varchar(255) null, "labeled_extraction" jsonb not null, "labeled_at" timestamptz not null, "model" varchar(255) null, "recipe_version" int null);`);
    this.addSql(`create index "site_sample_entity_target_id_index" on "site_sample_entity" ("target_id");`);
    this.addSql(`alter table "site_sample_entity" add constraint "site_sample_entity_target_id_url_unique" unique ("target_id", "url");`);

    this.addSql(`create table "sms_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "to" varchar(255) not null, "from" varchar(255) not null, "message" varchar(255) not null, "metadata" jsonb not null, "status" text check ("status" in ('pending', 'sent', 'delivered', 'failed')) not null default 'pending');`);

    this.addSql(`create table "user_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "first_name" varchar(255) null, "last_name" varchar(255) null, "chat_id" bigint null, "phone" varchar(255) null, "email" varchar(255) null, "email_verified_at" timestamptz null, "profile_picture" varchar(255) null, "locale" varchar(255) null);`);
    this.addSql(`alter table "user_entity" add constraint "user_entity_chat_id_unique" unique ("chat_id");`);
    this.addSql(`alter table "user_entity" add constraint "user_entity_phone_unique" unique ("phone");`);
    this.addSql(`alter table "user_entity" add constraint "user_entity_email_unique" unique ("email");`);

    this.addSql(`create table "notification_preference_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "user_id" int not null, "category" text check ("category" in ('system', 'general')) not null, "enabled" boolean not null default true, "sms_enabled" boolean not null default true, "email_enabled" boolean not null default true, "app_push_enabled" boolean not null default true, "telegram_enabled" boolean not null default true);`);

    this.addSql(`create table "notification_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "user_id" int null, "recipient_phone" varchar(255) null, "recipient_email" varchar(255) null, "recipient_chat_id" bigint null, "type" text check ("type" in ('sms', 'email', 'app_push', 'telegram_bot', 'system')) not null, "category" text check ("category" in ('system', 'general')) not null default 'general', "event" text check ("event" in ('agency_invitation', 'agency_ownership_transferred', 'scheduled_post_failed', 'agency_activated', 'agency_suspended', 'website_review_decided', 'tours_imported')) null, "message" text not null, "link" varchar(255) null, "metadata" jsonb not null, "status" text check ("status" in ('pending', 'sent', 'delivered', 'failed', 'canceled')) not null default 'pending', "priority" varchar(255) not null default 'normal', "is_read" boolean not null default false, "read_at" timestamptz null, "sent_at" timestamptz null, "error_message" text null);`);

    this.addSql(`create table "ai_usage_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "user_id" int null, "model" varchar(255) not null, "input_tokens" int not null, "output_tokens" int not null, "cost_usd" numeric(12,8) not null default 0, "type" text check ("type" in ('chat', 'task', 'validation')) not null, "ref_id" varchar(255) null);`);

    this.addSql(`create table "ai_task_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "user_id" int not null, "prompt" text not null, "model" varchar(255) not null default 'openai/gpt-4o-mini', "status" text check ("status" in ('pending', 'processing', 'completed', 'failed')) not null default 'pending', "result" text null, "error" text null, "usage_id" int null);`);
    this.addSql(`alter table "ai_task_entity" add constraint "ai_task_entity_usage_id_unique" unique ("usage_id");`);

    this.addSql(`create table "ai_chat_session_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "user_id" int not null, "model" varchar(255) not null default 'openai/gpt-4o-mini', "title" varchar(255) null, "system_prompt" text null);`);

    this.addSql(`create table "ai_chat_message_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "session_id" int not null, "role" text check ("role" in ('user', 'assistant', 'system')) not null, "content" text not null, "usage_id" int null);`);
    this.addSql(`alter table "ai_chat_message_entity" add constraint "ai_chat_message_entity_usage_id_unique" unique ("usage_id");`);

    this.addSql(`create table "agency_inquiry_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "kind" text check ("kind" in ('demo', 'contact', 'support')) not null, "status" text check ("status" in ('new', 'contacted', 'closed')) not null default 'new', "agency_name" varchar(120) not null, "contact_name" varchar(100) not null, "phone" varchar(11) not null, "message" text null, "locale" text check ("locale" in ('fa', 'en')) not null, "admin_note" text null, "status_changed_at" timestamptz null, "status_changed_by_id" int null);`);
    this.addSql(`create index "agency_inquiry_entity_status_index" on "agency_inquiry_entity" ("status");`);

    this.addSql(`create table "agency_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "name" varchar(255) not null, "status" text check ("status" in ('pending', 'active', 'suspended')) not null default 'pending', "status_reason" text null, "status_changed_at" timestamptz null, "status_changed_by_id" int null, "license_number" varchar(255) null, "phone" varchar(255) null, "notes" text null, "website_declined_at" timestamptz null);`);

    this.addSql(`create table "roles_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "role" text check ("role" in ('admin', 'user', 'agency_owner', 'agency_member')) not null default 'user', "description" varchar(255) null, "user_id" int not null, "agency_id" int null, "invitation_status" text check ("invitation_status" in ('pending', 'awaiting_profile_completion', 'accepted')) not null default 'pending', constraint roles_entity_scope_check check (((role = ANY (ARRAY['agency_owner'::text, 'agency_member'::text])) AND (agency_id IS NOT NULL)) OR ((role = ANY (ARRAY['admin'::text, 'user'::text])) AND (agency_id IS NULL))));`);
    this.addSql(`create index "roles_entity_agency_id_index" on "roles_entity" ("agency_id");`);
    this.addSql(`alter table "roles_entity" add constraint "roles_entity_user_id_agency_id_unique" unique ("user_id", "agency_id");`);

    this.addSql(`create table "agency_channel_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "agency_id" int not null, "type" text check ("type" in ('website', 'telegram', 'instagram', 'bot', 'manual')) not null, "address" varchar(255) not null, "opt_in" boolean not null default false, "consent_at" timestamptz null, "content_language" text check ("content_language" in ('fa', 'en')) not null default 'fa', "crawl_target_id" int null, "review" jsonb null, "review_status" text check ("review_status" in ('pending', 'approved', 'rejected')) not null default 'pending', "reviewed_at" timestamptz null, "reviewed_by_id" int null, "review_note" text null);`);
    this.addSql(`create index "agency_channel_entity_crawl_target_id_index" on "agency_channel_entity" ("crawl_target_id");`);
    this.addSql(`create index "agency_channel_entity_review_status_index" on "agency_channel_entity" ("review_status");`);

    this.addSql(`create table "tour_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "agency_id" int not null, "source_channel_id" int null, "channel" text check ("channel" in ('website', 'telegram', 'instagram', 'bot', 'manual')) not null, "content_language" text check ("content_language" in ('fa', 'en')) not null default 'fa', "external_id" varchar(255) null, "source_url" varchar(255) null, "images" jsonb null, "image_sources" jsonb null, "title" varchar(255) null, "destination" varchar(255) null, "origin" varchar(255) null, "destination_city_id" int null, "destination_country_id" int null, "origin_city_id" int null, "destination_resolution" text check ("destination_resolution" in ('pending', 'resolved', 'ambiguous', 'unmatched')) not null default 'pending', "destination_resolution_candidates" jsonb null, "hotel_name" varchar(255) null, "hotel_stars" int null, "flight_type" varchar(255) null, "nights" int null, "services" jsonb null, "departure_date" timestamptz null, "return_date" timestamptz null, "departure_date_raw" varchar(255) null, "return_date_raw" varchar(255) null, "price_amount" bigint null, "price_to_amount" bigint null, "price_currency" varchar(255) not null default 'IRT', "price_basis" text check ("price_basis" in ('per_person', 'per_room', 'total', 'unknown')) not null default 'unknown', "capacity_status" text check ("capacity_status" in ('available', 'filled', 'unknown')) not null default 'unknown', "capacity_confirmed_at" timestamptz null, "source_seen_at" timestamptz not null, "source_status" text check ("source_status" in ('active', 'candidate_removed', 'removed')) not null default 'active', "fingerprint" varchar(255) null, "raw" jsonb null);`);
    this.addSql(`create index "tour_entity_external_id_index" on "tour_entity" ("external_id");`);
    this.addSql(`create index "tour_entity_destination_index" on "tour_entity" ("destination");`);
    this.addSql(`create index "tour_entity_destination_city_id_index" on "tour_entity" ("destination_city_id");`);
    this.addSql(`create index "tour_entity_destination_country_id_index" on "tour_entity" ("destination_country_id");`);
    this.addSql(`create index "tour_entity_fingerprint_index" on "tour_entity" ("fingerprint");`);
    this.addSql(`alter table "tour_entity" add constraint "tour_entity_agency_id_channel_external_id_unique" unique ("agency_id", "channel", "external_id");`);

    this.addSql(`create table "tour_variant_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "tour_id" int not null, "variant_key" varchar(255) not null, "hotel_name" varchar(255) null, "hotel_stars" int null, "room_basis" varchar(255) null, "flight_type" varchar(255) null, "price_amount" bigint null, "price_currency" varchar(255) not null default 'IRT', "price_basis" text check ("price_basis" in ('per_person', 'per_room', 'total', 'unknown')) not null default 'unknown', "capacity_status" text check ("capacity_status" in ('available', 'filled', 'unknown')) not null default 'unknown', "capacity_confirmed_at" timestamptz null, "sort_order" int null, "fingerprint" varchar(255) null, "source_seen_at" timestamptz not null, "source_status" text check ("source_status" in ('active', 'candidate_removed', 'removed')) not null default 'active', "raw" jsonb null);`);
    this.addSql(`create index "tour_variant_entity_variant_key_index" on "tour_variant_entity" ("variant_key");`);
    this.addSql(`create index "tour_variant_entity_fingerprint_index" on "tour_variant_entity" ("fingerprint");`);
    this.addSql(`alter table "tour_variant_entity" add constraint "tour_variant_entity_tour_id_variant_key_unique" unique ("tour_id", "variant_key");`);

    this.addSql(`create table "instagram_account_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "agency_id" int not null, "channel_id" int null, "ig_user_id" varchar(255) not null, "app_scoped_id" varchar(255) null, "username" varchar(255) not null, "account_type" varchar(255) null, "access_token_encrypted" text null, "token_expires_at" timestamptz null, "scopes" text[] null, "status" text check ("status" in ('connected', 'expired', 'revoked')) not null default 'connected', "connected_at" timestamptz null, "disconnected_at" timestamptz null);`);
    this.addSql(`create index "instagram_account_entity_agency_id_index" on "instagram_account_entity" ("agency_id");`);
    this.addSql(`alter table "instagram_account_entity" add constraint "instagram_account_entity_ig_user_id_unique" unique ("ig_user_id");`);

    this.addSql(`create table "scheduled_post_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "agency_id" int not null, "account_id" int not null, "tour_id" int null, "asset_url" text not null, "asset_key" text not null, "caption" text null, "scheduled_at" timestamptz not null, "status" text check ("status" in ('draft', 'scheduled', 'publishing', 'published', 'failed', 'canceled')) not null default 'scheduled', "claimed_at" timestamptz null, "attempt_count" int not null default 0, "ig_container_id" varchar(255) null, "ig_media_id" varchar(255) null, "permalink" text null, "published_at" timestamptz null, "failure_reason" text check ("failure_reason" in ('no_connection', 'token_invalid', 'quota_exceeded', 'media_unreachable', 'container_failed', 'publish_rejected', 'interrupted', 'agency_suspended', 'unknown')) null, "failure_detail" text null, "failed_at" timestamptz null, "auto_reply_enabled" boolean not null default false, "auto_reply_keyword" text null, "auto_reply_message" text null);`);
    this.addSql(`create index "scheduled_post_entity_agency_id_index" on "scheduled_post_entity" ("agency_id");`);
    this.addSql(`create index "scheduled_post_entity_account_id_index" on "scheduled_post_entity" ("account_id");`);
    this.addSql(`create index "scheduled_post_entity_scheduled_at_index" on "scheduled_post_entity" ("scheduled_at");`);
    this.addSql(`create index "scheduled_post_entity_status_index" on "scheduled_post_entity" ("status");`);
    this.addSql(`create index "scheduled_post_entity_ig_media_id_index" on "scheduled_post_entity" ("ig_media_id");`);

    this.addSql(`create table "published_media_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "agency_id" int not null, "account_id" int not null, "ig_media_id" varchar(255) not null, "permalink" text null, "tour_id" int null, "scheduled_post_id" int null, "source" text check ("source" in ('planner', 'backfill', 'manual')) not null default 'planner', "caption" text null, "published_at" timestamptz not null, "insights" jsonb null, "insights_at" timestamptz null);`);
    this.addSql(`create index "published_media_entity_agency_id_index" on "published_media_entity" ("agency_id");`);
    this.addSql(`create index "published_media_entity_account_id_index" on "published_media_entity" ("account_id");`);
    this.addSql(`alter table "published_media_entity" add constraint "published_media_entity_ig_media_id_unique" unique ("ig_media_id");`);
    this.addSql(`create index "published_media_entity_tour_id_index" on "published_media_entity" ("tour_id");`);

    this.addSql(`create table "comment_auto_reply_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "agency_id" int not null, "account_id" int not null, "scheduled_post_id" int not null, "ig_comment_id" varchar(255) not null, "ig_media_id" varchar(255) not null, "commenter_id" varchar(255) null, "commenter_username" varchar(255) null, "status" text check ("status" in ('pending', 'sent', 'failed')) not null default 'pending', "sent_at" timestamptz null, "failure_detail" text null);`);
    this.addSql(`create index "comment_auto_reply_entity_agency_id_index" on "comment_auto_reply_entity" ("agency_id");`);
    this.addSql(`create index "comment_auto_reply_entity_account_id_index" on "comment_auto_reply_entity" ("account_id");`);
    this.addSql(`create index "comment_auto_reply_entity_scheduled_post_id_index" on "comment_auto_reply_entity" ("scheduled_post_id");`);
    this.addSql(`alter table "comment_auto_reply_entity" add constraint "comment_auto_reply_entity_ig_comment_id_unique" unique ("ig_comment_id");`);
    this.addSql(`create index "comment_auto_reply_entity_status_index" on "comment_auto_reply_entity" ("status");`);

    this.addSql(`alter table "crawl_session_entity" add constraint "crawl_session_entity_target_id_foreign" foreign key ("target_id") references "crawl_target_entity" ("id") on update cascade on delete cascade;`);

    this.addSql(`alter table "crawl_schedule_entity" add constraint "crawl_schedule_entity_target_id_foreign" foreign key ("target_id") references "crawl_target_entity" ("id") on update cascade;`);

    this.addSql(`alter table "crawl_job_entity" add constraint "crawl_job_entity_target_id_foreign" foreign key ("target_id") references "crawl_target_entity" ("id") on update cascade on delete cascade;`);

    this.addSql(`alter table "extraction_recipe_entity" add constraint "extraction_recipe_entity_target_id_foreign" foreign key ("target_id") references "crawl_target_entity" ("id") on update cascade;`);

    this.addSql(`alter table "location_provinces" add constraint "location_provinces_country_id_foreign" foreign key ("country_id") references "location_countries" ("id") on update cascade;`);

    this.addSql(`alter table "location_cities" add constraint "location_cities_country_id_foreign" foreign key ("country_id") references "location_countries" ("id") on update cascade;`);
    this.addSql(`alter table "location_cities" add constraint "location_cities_province_id_foreign" foreign key ("province_id") references "location_provinces" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "location_aliases" add constraint "location_aliases_city_id_foreign" foreign key ("city_id") references "location_cities" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "location_aliases" add constraint "location_aliases_country_id_foreign" foreign key ("country_id") references "location_countries" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "site_sample_entity" add constraint "site_sample_entity_target_id_foreign" foreign key ("target_id") references "crawl_target_entity" ("id") on update cascade;`);

    this.addSql(`alter table "notification_preference_entity" add constraint "notification_preference_entity_user_id_foreign" foreign key ("user_id") references "user_entity" ("id") on update cascade;`);

    this.addSql(`alter table "notification_entity" add constraint "notification_entity_user_id_foreign" foreign key ("user_id") references "user_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "ai_usage_entity" add constraint "ai_usage_entity_user_id_foreign" foreign key ("user_id") references "user_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "ai_task_entity" add constraint "ai_task_entity_user_id_foreign" foreign key ("user_id") references "user_entity" ("id") on update cascade;`);
    this.addSql(`alter table "ai_task_entity" add constraint "ai_task_entity_usage_id_foreign" foreign key ("usage_id") references "ai_usage_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "ai_chat_session_entity" add constraint "ai_chat_session_entity_user_id_foreign" foreign key ("user_id") references "user_entity" ("id") on update cascade;`);

    this.addSql(`alter table "ai_chat_message_entity" add constraint "ai_chat_message_entity_session_id_foreign" foreign key ("session_id") references "ai_chat_session_entity" ("id") on update cascade;`);
    this.addSql(`alter table "ai_chat_message_entity" add constraint "ai_chat_message_entity_usage_id_foreign" foreign key ("usage_id") references "ai_usage_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "agency_inquiry_entity" add constraint "agency_inquiry_entity_status_changed_by_id_foreign" foreign key ("status_changed_by_id") references "user_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "agency_entity" add constraint "agency_entity_status_changed_by_id_foreign" foreign key ("status_changed_by_id") references "user_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "roles_entity" add constraint "roles_entity_user_id_foreign" foreign key ("user_id") references "user_entity" ("id") on update cascade;`);
    this.addSql(`alter table "roles_entity" add constraint "roles_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "agency_channel_entity" add constraint "agency_channel_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "agency_channel_entity" add constraint "agency_channel_entity_crawl_target_id_foreign" foreign key ("crawl_target_id") references "crawl_target_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "agency_channel_entity" add constraint "agency_channel_entity_reviewed_by_id_foreign" foreign key ("reviewed_by_id") references "user_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "tour_entity" add constraint "tour_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "tour_entity" add constraint "tour_entity_source_channel_id_foreign" foreign key ("source_channel_id") references "agency_channel_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "tour_entity" add constraint "tour_entity_destination_city_id_foreign" foreign key ("destination_city_id") references "location_cities" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "tour_entity" add constraint "tour_entity_destination_country_id_foreign" foreign key ("destination_country_id") references "location_countries" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "tour_entity" add constraint "tour_entity_origin_city_id_foreign" foreign key ("origin_city_id") references "location_cities" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "tour_variant_entity" add constraint "tour_variant_entity_tour_id_foreign" foreign key ("tour_id") references "tour_entity" ("id") on update cascade on delete cascade;`);

    this.addSql(`alter table "instagram_account_entity" add constraint "instagram_account_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "instagram_account_entity" add constraint "instagram_account_entity_channel_id_foreign" foreign key ("channel_id") references "agency_channel_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "scheduled_post_entity" add constraint "scheduled_post_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "scheduled_post_entity" add constraint "scheduled_post_entity_account_id_foreign" foreign key ("account_id") references "instagram_account_entity" ("id") on update cascade;`);
    this.addSql(`alter table "scheduled_post_entity" add constraint "scheduled_post_entity_tour_id_foreign" foreign key ("tour_id") references "tour_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "published_media_entity" add constraint "published_media_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "published_media_entity" add constraint "published_media_entity_account_id_foreign" foreign key ("account_id") references "instagram_account_entity" ("id") on update cascade;`);
    this.addSql(`alter table "published_media_entity" add constraint "published_media_entity_tour_id_foreign" foreign key ("tour_id") references "tour_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "published_media_entity" add constraint "published_media_entity_scheduled_post_id_foreign" foreign key ("scheduled_post_id") references "scheduled_post_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "comment_auto_reply_entity" add constraint "comment_auto_reply_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "comment_auto_reply_entity" add constraint "comment_auto_reply_entity_account_id_foreign" foreign key ("account_id") references "instagram_account_entity" ("id") on update cascade;`);
    this.addSql(`alter table "comment_auto_reply_entity" add constraint "comment_auto_reply_entity_scheduled_post_id_foreign" foreign key ("scheduled_post_id") references "scheduled_post_entity" ("id") on update cascade;`);
  }

}
exports.Migration20260827164725 = Migration20260827164725;
