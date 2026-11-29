'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261129053535 extends Migration {

  async up() {
    this.addSql(`alter table "storefront_page_entity" drop constraint "storefront_page_entity_published_by_id_foreign";`);

    this.addSql(`alter table "storefront_page_entity" add column "draft_data" jsonb null, add column "draft_updated_at" timestamptz null;`);
    this.addSql(`alter table "storefront_page_entity" alter column "published_data" type jsonb using ("published_data"::jsonb);`);
    this.addSql(`alter table "storefront_page_entity" alter column "published_data" drop not null;`);
    this.addSql(`alter table "storefront_page_entity" alter column "published_at" type timestamptz using ("published_at"::timestamptz);`);
    this.addSql(`alter table "storefront_page_entity" alter column "published_at" drop not null;`);
    this.addSql(`alter table "storefront_page_entity" alter column "published_by_id" type int using ("published_by_id"::int);`);
    this.addSql(`alter table "storefront_page_entity" alter column "published_by_id" drop not null;`);
    this.addSql(`alter table "storefront_page_entity" alter column "version" type int using ("version"::int);`);
    this.addSql(`alter table "storefront_page_entity" alter column "version" set default 0;`);
    this.addSql(`alter table "storefront_page_entity" add constraint "storefront_page_entity_published_by_id_foreign" foreign key ("published_by_id") references "user_entity" ("id") on update cascade on delete set null;`);
  }

  async down() {
    this.addSql(`alter table "storefront_page_entity" drop constraint "storefront_page_entity_published_by_id_foreign";`);

    this.addSql(`alter table "storefront_page_entity" drop column "draft_data", drop column "draft_updated_at";`);

    this.addSql(`alter table "storefront_page_entity" alter column "published_data" type jsonb using ("published_data"::jsonb);`);
    this.addSql(`alter table "storefront_page_entity" alter column "published_data" set not null;`);
    this.addSql(`alter table "storefront_page_entity" alter column "published_at" type timestamptz(6) using ("published_at"::timestamptz(6));`);
    this.addSql(`alter table "storefront_page_entity" alter column "published_at" set not null;`);
    this.addSql(`alter table "storefront_page_entity" alter column "published_by_id" type int4 using ("published_by_id"::int4);`);
    this.addSql(`alter table "storefront_page_entity" alter column "published_by_id" set not null;`);
    this.addSql(`alter table "storefront_page_entity" alter column "version" type int4 using ("version"::int4);`);
    this.addSql(`alter table "storefront_page_entity" alter column "version" set default 1;`);
    this.addSql(`alter table "storefront_page_entity" add constraint "storefront_page_entity_published_by_id_foreign" foreign key ("published_by_id") references "user_entity" ("id") on update cascade on delete no action;`);
  }

}
exports.Migration20261129053535 = Migration20261129053535;
