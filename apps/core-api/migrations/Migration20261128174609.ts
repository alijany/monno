'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261128174609 extends Migration {

  async up() {
    this.addSql(`create table "storefront_page_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "partner_id" int not null, "published_data" jsonb not null, "published_at" timestamptz not null, "published_by_id" int not null, "version" int not null default 1);`);
    this.addSql(`alter table "storefront_page_entity" add constraint "storefront_page_entity_partner_id_unique" unique ("partner_id");`);

    this.addSql(`alter table "storefront_page_entity" add constraint "storefront_page_entity_partner_id_foreign" foreign key ("partner_id") references "partner_entity" ("id") on update cascade on delete cascade;`);
    this.addSql(`alter table "storefront_page_entity" add constraint "storefront_page_entity_published_by_id_foreign" foreign key ("published_by_id") references "user_entity" ("id") on update cascade;`);
  }

  async down() {
    this.addSql(`drop table if exists "storefront_page_entity" cascade;`);
  }

}
exports.Migration20261128174609 = Migration20261128174609;
