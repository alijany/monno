'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261211155011 extends Migration {

  async up() {
    this.addSql(`alter table "partner_offer_entity" add column "instant_checkout" boolean null;`);
  }

  async down() {
    this.addSql(`alter table "partner_offer_entity" drop column "instant_checkout";`);
  }

}
exports.Migration20261211155011 = Migration20261211155011;
