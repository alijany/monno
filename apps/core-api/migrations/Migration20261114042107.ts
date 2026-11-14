'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261114042107 extends Migration {

  async up() {
    this.addSql(`drop table if exists "proxy_upstream_entity" cascade;`);
  }

  async down() {
    this.addSql(`create table "proxy_upstream_entity" ("id" serial primary key, "created_at" timestamptz(6) not null, "updated_at" timestamptz(6) not null, "tag" varchar(255) not null, "remark" varchar(255) not null, "protocol" text check ("protocol" in ('vless', 'shadowsocks', 'trojan')) not null, "host" varchar(255) not null, "port" int4 not null, "uri_encrypted" text not null, "enabled" bool not null default true, "last_selected_at" timestamptz(6) null, "uplink_bytes" int8 not null default 0, "downlink_bytes" int8 not null default 0, "stats_at" timestamptz(6) null);`);
    this.addSql(`create index "proxy_upstream_entity_enabled_index" on "proxy_upstream_entity" ("enabled");`);
    this.addSql(`alter table "proxy_upstream_entity" add constraint "proxy_upstream_entity_tag_unique" unique ("tag");`);
  }

}
exports.Migration20261114042107 = Migration20261114042107;
