'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261204124110 extends Migration {

  async up() {
    this.addSql(`alter table "tour_variant_entity" add column "hotel_match" text check ("hotel_match" in ('matched', 'hotel_missing', 'hotel_vague', 'city_unknown', 'city_ambiguous', 'city_unconfirmed', 'not_found', 'pending_only', 'hotel_ambiguous')) null;`);
    this.addSql(`create index "tour_variant_entity_hotel_match_index" on "tour_variant_entity" ("hotel_match");`);
  }

  async down() {
    this.addSql(`drop index "tour_variant_entity_hotel_match_index";`);
    this.addSql(`alter table "tour_variant_entity" drop column "hotel_match";`);
  }

}
exports.Migration20261204124110 = Migration20261204124110;
