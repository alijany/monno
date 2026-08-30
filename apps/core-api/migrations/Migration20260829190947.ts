'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260829190947 extends Migration {

  async up() {
    this.addSql(`create table "proxy_upstream_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "tag" varchar(255) not null, "remark" varchar(255) not null, "protocol" text check ("protocol" in ('vless', 'shadowsocks', 'trojan')) not null, "host" varchar(255) not null, "port" int not null, "uri_encrypted" text not null, "enabled" boolean not null default true, "last_selected_at" timestamptz null, "uplink_bytes" bigint not null default 0, "downlink_bytes" bigint not null default 0, "stats_at" timestamptz null);`);
    this.addSql(`alter table "proxy_upstream_entity" add constraint "proxy_upstream_entity_tag_unique" unique ("tag");`);
    this.addSql(`create index "proxy_upstream_entity_enabled_index" on "proxy_upstream_entity" ("enabled");`);
  }

  async down() {
    this.addSql(`drop table if exists "proxy_upstream_entity" cascade;`);
  }

}
exports.Migration20260829190947 = Migration20260829190947;
