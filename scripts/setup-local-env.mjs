#!/usr/bin/env node
// Prepares the app env files for running on the host WITHOUT the devcontainer.
//
//   pnpm setup:local
//
// 1. Copies apps/core-api/.env.example -> .env and apps/pwa/.env.example ->
//    .env.local when they do not exist yet.
// 2. Rewrites the devcontainer-only values (Compose service hostnames and the
//    nginx-relative URLs) to their host equivalents, pointing at the services
//    started by `pnpm infra:up` (docker-compose.dev.yml).
//
// A key is only rewritten while it still holds the devcontainer default, so
// values you set yourself are never touched and re-running is safe. Written in
// Node rather than bash so it also runs on Windows without WSL.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// `PROJECT_NAME` names the Compose project of `pnpm infra:up`. Left at the
// boilerplate default, every project on the machine shares one `app-dev`
// stack (containers and database volume), so default it to the folder name.
const folderName = basename(root).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^[-_]+/, '') || 'app';

/**
 * Each override is [key, devcontainer default, host value]. A `null` default
 * means the key is unset in the example, so it is appended when missing.
 */
const files = [
  {
    example: 'apps/core-api/.env.example',
    target: 'apps/core-api/.env',
    overrides: [
      ['PROJECT_NAME', 'App', folderName],
      ['DB_HOST', 'db', 'localhost'],
      ['REDIS_HOST', 'redis', 'localhost'],
      ['S3_ENDPOINT', 'http://rustfs:9000', 'http://localhost:9000'],
      // No nginx on the host, so public object URLs hit RustFS directly.
      ['S3_DOMAIN', 'http://localhost/rustfs', 'http://localhost:9000'],
      // Crawler browser sidecar (optional camofox service in docker-compose.dev.yml).
      ['CAMOFOX_BASE_URL', 'http://camofox:9377', 'http://localhost:9377'],
    ],
  },
  {
    example: 'apps/pwa/.env.example',
    target: 'apps/pwa/.env.local',
    overrides: [
      // No nginx on the host, so the browser calls the API port directly
      // (core-api enables CORS).
      ['NEXT_PUBLIC_API_URL', '/api/v1', 'http://localhost:4000/api/v1'],
      // Absolute origin for sitemap/canonical URLs; the built-in fallback is
      // the devcontainer's nginx origin (src/config/site.config.ts).
      ['PUBLIC_SITE_URL', null, 'http://localhost:8000'],
    ],
  },
];

const unquote = (v) => v.trim().replace(/^(['"])(.*)\1$/, '$2');

for (const { example, target, overrides } of files) {
  const targetPath = join(root, target);
  if (!existsSync(targetPath)) {
    copyFileSync(join(root, example), targetPath);
    console.log(`created  ${target} (from ${example})`);
  }

  let text = readFileSync(targetPath, 'utf8');
  for (const [key, devDefault, hostValue] of overrides) {
    const line = new RegExp(`^${key}=(.*)$`, 'm');
    const match = text.match(line);

    if (!match) {
      if (devDefault === null) {
        text = `${text.replace(/\n?$/, '\n')}${key}=${hostValue}\n`;
        console.log(`set      ${target}: ${key}=${hostValue}`);
      }
      continue;
    }

    const current = unquote(match[1]);
    if (current === hostValue) continue;
    if (devDefault !== null && current === devDefault) {
      text = text.replace(line, `${key}=${hostValue}`);
      console.log(`set      ${target}: ${key}=${hostValue}`);
    } else {
      console.log(`kept     ${target}: ${key}=${current} (customized; host default is ${hostValue})`);
    }
  }
  writeFileSync(targetPath, text);
}

console.log(
  `\nNext: review secrets in ${relative(process.cwd(), join(root, 'apps/core-api/.env'))}, then run` +
    '\n  pnpm infra:up\n  pnpm dev:back\n  pnpm dev:front',
);
