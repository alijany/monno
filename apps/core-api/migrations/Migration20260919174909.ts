'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260919174909 extends Migration {

  async up() {
    this.addSql(`alter table "instagram_account_entity" add column "token_check_status" text check ("token_check_status" in ('verified', 'unavailable')) null, add column "token_checked_at" timestamptz null, add column "grant_source" text check ("grant_source" in ('oauth_token_response')) null, add column "grants_verified_at" timestamptz null, add column "subscribed_fields" text[] null, add column "subscription_check_status" text check ("subscription_check_status" in ('verified', 'unavailable')) null, add column "subscription_checked_at" timestamptz null;`);
  }

  async down() {
    this.addSql(`alter table "instagram_account_entity" drop column "token_check_status", drop column "token_checked_at", drop column "grant_source", drop column "grants_verified_at", drop column "subscribed_fields", drop column "subscription_check_status", drop column "subscription_checked_at";`);
  }

}
exports.Migration20260919174909 = Migration20260919174909;
