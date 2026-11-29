'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261129195355 extends Migration {

  async up() {
    this.addSql(`create table "mock_gateway_purchase" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "reference" varchar(64) not null, "attempt_public_id" uuid not null, "amount_minor" bigint not null, "currency_code" varchar(3) not null, "collected_amount_minor" bigint null, "description" varchar(255) not null, "return_url" text not null, "status" text check ("status" in ('pending', 'succeeded', 'failed', 'abandoned')) not null default 'pending', "pending_timeouts" int not null default 0);`);
    this.addSql(`alter table "mock_gateway_purchase" add constraint "mock_gateway_purchase_reference_unique" unique ("reference");`);
    this.addSql(`alter table "mock_gateway_purchase" add constraint "mock_gateway_purchase_attempt_public_id_unique" unique ("attempt_public_id");`);

    this.addSql(`create table "payable_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "public_id" uuid not null, "purpose" varchar(64) not null, "amount_minor" bigint not null, "currency_code" varchar(3) not null, "payer_id" int not null, "status" text check ("status" in ('open', 'settled', 'canceled', 'expired')) not null default 'open', "expires_at" timestamptz null, "return_path" varchar(512) not null, "description" varchar(120) not null, "settled_at" timestamptz null);`);
    this.addSql(`alter table "payable_entity" add constraint "payable_entity_public_id_unique" unique ("public_id");`);
    this.addSql(`create index "payable_entity_payer_id_index" on "payable_entity" ("payer_id");`);
    this.addSql(`create index "payable_entity_status_index" on "payable_entity" ("status");`);

    this.addSql(`create table "payment_attempt_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "public_id" uuid not null, "payable_id" int not null, "method" varchar(32) not null, "provider" varchar(32) not null, "provider_account_key" varchar(64) not null, "status" text check ("status" in ('created', 'requires_action', 'pending_confirmation', 'succeeded', 'failed', 'canceled', 'expired')) not null default 'created', "amount_minor" bigint not null, "currency_code" varchar(3) not null, "idempotency_key" uuid not null, "provider_payment_reference" varchar(128) null, "redirect_url" text null, "expires_at" timestamptz null, "failure_code" varchar(64) null, "failure_detail_sanitized" varchar(255) null, "initiated_by_id" int not null, "confirmed_at" timestamptz null, "review_reason" text check ("review_reason" in ('amount_mismatch', 'currency_mismatch', 'reference_mismatch', 'account_mismatch', 'payable_expired', 'payable_canceled', 'payable_already_settled', 'contradicted', 'unknown_attempt', 'unresolved', 'handler_failed', 'no_handler')) null, "reconcile_after" timestamptz null, "reconcile_checks" int not null default 0);`);
    this.addSql(`alter table "payment_attempt_entity" add constraint "payment_attempt_entity_public_id_unique" unique ("public_id");`);
    this.addSql(`create index "payment_attempt_entity_payable_id_index" on "payment_attempt_entity" ("payable_id");`);
    this.addSql(`create index "payment_attempt_entity_status_index" on "payment_attempt_entity" ("status");`);
    this.addSql(`create index "payment_attempt_entity_reconcile_after_index" on "payment_attempt_entity" ("reconcile_after");`);
    this.addSql(`alter table "payment_attempt_entity" add constraint "payment_attempt_entity_provider_provider_account__2325e_unique" unique ("provider", "provider_account_key", "provider_payment_reference");`);
    this.addSql(`alter table "payment_attempt_entity" add constraint "payment_attempt_entity_payable_id_idempotency_key_unique" unique ("payable_id", "idempotency_key");`);

    this.addSql(`create table "provider_event_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "provider" varchar(32) not null, "provider_account_key" varchar(64) not null, "provider_event_key" varchar(255) not null, "payment_attempt_id" int null, "attempt_public_id" varchar(64) null, "provider_payment_reference" varchar(128) null, "received_at" timestamptz not null, "status" text check ("status" in ('received', 'processing', 'processed', 'needs_review')) not null default 'received', "attempt_count" int not null default 0, "next_attempt_at" timestamptz null, "payload_sanitized" jsonb null, "last_error_code" varchar(64) null);`);
    this.addSql(`create index "provider_event_entity_status_next_attempt_at_index" on "provider_event_entity" ("status", "next_attempt_at");`);
    this.addSql(`alter table "provider_event_entity" add constraint "provider_event_entity_provider_provider_account_k_b5721_unique" unique ("provider", "provider_account_key", "provider_event_key");`);

    this.addSql(`create table "payment_settlement_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "public_id" uuid not null, "payable_id" int not null, "payment_attempt_id" int not null, "provider" varchar(32) not null, "provider_account_key" varchar(64) not null, "provider_settlement_reference" varchar(128) null, "settlement_key" varchar(255) not null, "amount_minor" bigint not null, "currency_code" varchar(3) not null, "occurred_at" timestamptz not null, "verified_at" timestamptz not null, "verification_source" text check ("verification_source" in ('provider_api', 'provider_event', 'manual_review')) not null, "sanitized_metadata" jsonb null, "review_reason" text check ("review_reason" in ('amount_mismatch', 'currency_mismatch', 'reference_mismatch', 'account_mismatch', 'payable_expired', 'payable_canceled', 'payable_already_settled', 'contradicted', 'unknown_attempt', 'unresolved', 'handler_failed', 'no_handler')) null);`);
    this.addSql(`alter table "payment_settlement_entity" add constraint "payment_settlement_entity_public_id_unique" unique ("public_id");`);
    this.addSql(`create index "payment_settlement_entity_payable_id_index" on "payment_settlement_entity" ("payable_id");`);
    this.addSql(`alter table "payment_settlement_entity" add constraint "payment_settlement_entity_payment_attempt_id_unique" unique ("payment_attempt_id");`);
    this.addSql(`alter table "payment_settlement_entity" add constraint "payment_settlement_entity_settlement_key_unique" unique ("settlement_key");`);
    this.addSql(`alter table "payment_settlement_entity" add constraint "payment_settlement_entity_provider_provider_settl_b8645_unique" unique ("provider", "provider_settlement_reference");`);

    this.addSql(`create table "payment_effect_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "payable_id" int not null, "settlement_id" int not null, "purpose" varchar(64) not null, "status" text check ("status" in ('pending', 'applied', 'needs_review')) not null default 'pending', "attempt_count" int not null default 0, "next_attempt_at" timestamptz not null, "last_error_code" varchar(255) null, "applied_at" timestamptz null);`);
    this.addSql(`alter table "payment_effect_entity" add constraint "payment_effect_entity_settlement_id_unique" unique ("settlement_id");`);
    this.addSql(`create index "payment_effect_entity_status_next_attempt_at_index" on "payment_effect_entity" ("status", "next_attempt_at");`);

    this.addSql(`alter table "payable_entity" add constraint "payable_entity_payer_id_foreign" foreign key ("payer_id") references "user_entity" ("id") on update cascade;`);

    this.addSql(`alter table "payment_attempt_entity" add constraint "payment_attempt_entity_payable_id_foreign" foreign key ("payable_id") references "payable_entity" ("id") on update cascade;`);
    this.addSql(`alter table "payment_attempt_entity" add constraint "payment_attempt_entity_initiated_by_id_foreign" foreign key ("initiated_by_id") references "user_entity" ("id") on update cascade;`);

    this.addSql(`alter table "provider_event_entity" add constraint "provider_event_entity_payment_attempt_id_foreign" foreign key ("payment_attempt_id") references "payment_attempt_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "payment_settlement_entity" add constraint "payment_settlement_entity_payable_id_foreign" foreign key ("payable_id") references "payable_entity" ("id") on update cascade;`);
    this.addSql(`alter table "payment_settlement_entity" add constraint "payment_settlement_entity_payment_attempt_id_foreign" foreign key ("payment_attempt_id") references "payment_attempt_entity" ("id") on update cascade;`);

    this.addSql(`alter table "payment_effect_entity" add constraint "payment_effect_entity_payable_id_foreign" foreign key ("payable_id") references "payable_entity" ("id") on update cascade;`);
    this.addSql(`alter table "payment_effect_entity" add constraint "payment_effect_entity_settlement_id_foreign" foreign key ("settlement_id") references "payment_settlement_entity" ("id") on update cascade;`);
  }

  async down() {
    this.addSql(`alter table "payment_attempt_entity" drop constraint "payment_attempt_entity_payable_id_foreign";`);

    this.addSql(`alter table "payment_settlement_entity" drop constraint "payment_settlement_entity_payable_id_foreign";`);

    this.addSql(`alter table "payment_effect_entity" drop constraint "payment_effect_entity_payable_id_foreign";`);

    this.addSql(`alter table "provider_event_entity" drop constraint "provider_event_entity_payment_attempt_id_foreign";`);

    this.addSql(`alter table "payment_settlement_entity" drop constraint "payment_settlement_entity_payment_attempt_id_foreign";`);

    this.addSql(`alter table "payment_effect_entity" drop constraint "payment_effect_entity_settlement_id_foreign";`);

    this.addSql(`drop table if exists "mock_gateway_purchase" cascade;`);

    this.addSql(`drop table if exists "payable_entity" cascade;`);

    this.addSql(`drop table if exists "payment_attempt_entity" cascade;`);

    this.addSql(`drop table if exists "provider_event_entity" cascade;`);

    this.addSql(`drop table if exists "payment_settlement_entity" cascade;`);

    this.addSql(`drop table if exists "payment_effect_entity" cascade;`);
  }

}
exports.Migration20261129195355 = Migration20261129195355;
