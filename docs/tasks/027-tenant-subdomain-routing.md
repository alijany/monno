# Task — Route wildcard subdomains to the web app with a DNS-01 wildcard certificate

Filename: `027-tenant-subdomain-routing.md`.

**Written:** 2026-11-27 · **Product backlog:** E10-4 (`docs/product/mvp.md` §E10)
**Depends on:** nothing. The setup scripts this brief names (`SETUP_*` answers,
`prompt_secret`, `traefik_build_config`) reached `boilerplate/main` in `99f6bde`.
**Lands in:** a new optional module branch `boilerplate/main-tenant-subdomains`, branched from
`boilerplate/main`, then merged here — see `AGENTS.md` §Boilerplate and derived projects
**Source:** founder approval 2026-11-27 of the wildcard certificate infrastructure change
(`docs/discovery/partner-tour-sales.md` §Decisions of record item 2) and the brief-time
decision to land it as a new boilerplate module

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `.claude/skills/upstream-sync/SKILL.md` (§Land upstream first and the module-branch
notes); then, in the boilerplate worktree, `scripts/setup/modules/traefik.sh`,
`scripts/setup/lib/common.sh` (prompt helpers), the PWA service labels in
`docker-compose.yml`, and the deployment sections of `SETUP.md`/`README.md`.
**Do not read:** this project's product docs, application code, partner briefs, or
`docs/archive/`. Nothing product-specific belongs on the module branch.

**Files and precedents.**

```text
scripts/setup/modules/traefik.sh   traefik.yml generation (certificatesResolvers.letsencrypt, httpChallenge)
                                    and the standalone `docker run` (image traefik:3, /opt/traefik mounts)
scripts/setup/lib/common.sh        prompt_required / prompt_secret / prompt_default helpers
docker-compose.yml                 ${PROJECT_NAME}-pwa router: Host(`${DOMAIN}`), priority=1, certresolver=letsencrypt
                                    and the api routers (Host(`${DOMAIN}`) && PathPrefix, Host(`api.${DOMAIN}`))
```

**Task-specific invariants.**

- **Existing routing.** The existing HTTP-01 `letsencrypt` resolver and every existing
  router keep working unchanged.
- **Credentials.** DNS provider credentials never appear in `traefik.yml`, Compose files,
  logs or Git. They go only into a mode-600 env file read by the Traefik container.
- **Router priority.** The subdomain router must not capture `api.${DOMAIN}` or the Traefik
  dashboard host. Its regex cannot match the bare `${DOMAIN}`. Use `priority=2`: that is
  below the api router (10) and below the `api.${DOMAIN}` and dashboard routers, whose
  priority comes from rule length. A value below the apex PWA router's `priority=1` is not
  possible, because Traefik reads 0 as "work it out from rule length". It is also not
  needed: both PWA routers serve the same service.
- **Host header.** The application receives the original `Host` header unchanged. A later
  application layer derives the tenant from it.
- **Docker naming.** Docker identifiers stay parameterized with `PROJECT_NAME`.

## 1. Outcome

A project that adopts this module serves every `<label>.${DOMAIN}` host from its web app
over HTTPS, using one wildcard certificate obtained through the DNS-01 challenge. Server
setup asks for the DNS provider and its credentials once. Requests for `${DOMAIN}` and
`api.${DOMAIN}` keep routing exactly as before.

## 2. Evidence and reason

Observed: `traefik.sh` generates only an HTTP-01 resolver, and HTTP-01 cannot issue
wildcard certificates. `docker-compose.yml` routes the PWA only for `Host(${DOMAIN})`.
Veravoy needs `{slug}.veravoy.com` storefronts (brief 028). The capability is generic
tenant-subdomain hosting, so it belongs in an optional boilerplate module rather than in
`boilerplate/main`.

## 3. Decided behavior

1. **Branch.** Create `boilerplate/main-tenant-subdomains` from current `boilerplate/main`.
2. **Setup prompts.** On this branch, `traefik.sh` always asks for:
   - `SETUP_TRAEFIK_DNS_PROVIDER`: a lego DNS provider code such as `cloudflare`;
   - the provider's credential variables, as `NAME=value` pairs entered through
     `prompt_secret`.

   It writes them to `/opt/traefik/dns.env` with mode 600 and passes that file to the
   container with `--env-file`. Re-running setup with recreate replaces the file.
3. **Resolver.** `traefik.yml` gains a second resolver `letsencrypt-dns`:
   `acme.email` and `storage: /letsencrypt/acme.json` as today, plus
   `dnsChallenge.provider: <provider>`. The existing `letsencrypt` resolver is unchanged.
4. **Compose router.** The PWA service gains router `${PROJECT_NAME}-pwa-subdomains`:
   - rule: Traefik v3 `HostRegexp` matching exactly one DNS label under `${DOMAIN}`, i.e.
     `^[a-z0-9-]+\.${DOMAIN}$`. Compose cannot escape the dots inside `${DOMAIN}`; accept
     that, because the application validates the exact host.
   - `priority=2` (see §0 Router priority); entrypoint `websecure`;
   - `tls.certresolver=letsencrypt-dns`;
   - `tls.domains[0].main=${DOMAIN}` and `tls.domains[0].sans=*.${DOMAIN}`;
   - the existing `${PROJECT_NAME}-pwa` service.
5. **Docs.** Document the module on the branch (`SETUP.md` deployment section). Cover:
   - the `*.${DOMAIN}` DNS record pointing at the server;
   - the provider token's minimum scope (for Cloudflare: Zone → DNS → Edit on that zone);
   - a recommended first run against the Let's Encrypt staging CA;
   - the fact that one Traefik instance holds one DNS-01 provider.
6. **Merge here.** After the branch lands, merge it into this project on a branch off
   `main`, following the upstream-sync procedure.

## 4. Scope

**In:** `traefik.sh` prompts, env file and resolver; the Compose router labels; module docs;
the merge into this project.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Application host-to-tenant handling | Project brief 028; this module only delivers traffic. |
| Partner custom domains (per-host HTTP-01 certificates) | A later partner-domain decision. |
| Real DNS records, provider tokens, production certificate issuance | Founder-owned rollout. Veravoy's `.env.example` suggests Cloudflare manages `veravoy.com`; confirm at rollout. |
| Several DNS providers on one shared Traefik | No observed need. |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

- `bash -n` passes for every changed setup script.
- **Generated config:** a setup dry run, or the config generator called directly with
  sample answers, prints a `traefik.yml` that:
  - contains both resolvers;
  - contains no credential value;
  - writes the credentials only to the env file path, with mode 600.
- **Compose config:** `docker compose config` with sample `PROJECT_NAME`/`DOMAIN` values
  renders the new router with the wildcard SANs and `priority=2`. The existing routers are
  unchanged.
- **Merge:** the project merge produces no conflict markers. `docker compose config` in
  this project renders the router.
- **Forbidden:** no request to the production Let's Encrypt CA, no DNS change, no real
  token.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | Module documentation on the boilerplate branch (`SETUP.md` deployment section). In this project, add a one-line note to `docs/engine/partner-sales.md` §Storefront slug that hosting comes from `main-tenant-subdomains` (there is no §Storefront hosting section). |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | None. |
