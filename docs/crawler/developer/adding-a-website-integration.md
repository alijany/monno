# Adding a New Website Integration

End-to-end checklist for onboarding a new target site. Builds on
[adding-a-crawler.md](./adding-a-crawler.md) (the provider) and
[authentication-providers.md](./authentication-providers.md) (the auth, if needed).

## Backend

1. **Domain module (first time only).** If this is the first site you're onboarding, create a
   domain module under `apps/core-api/src/<domain>/` with its own entity + `CrawlResultSink`
   (see [data-flow.md](../architecture/data-flow.md)). It imports `CrawlerModule` and exports
   nothing the engine needs.
2. **Provider + auth.** Implement `CrawlerProvider` (and `CrawlerAuthProvider` if the site
   needs login) under `<domain>/providers/<site>/`. Pick a unique `siteKey`. Providers return
   generic `RawCrawlItem[]`.
3. **Register.** Add them to the domain module's `providers`, then register the provider (and
   a sink for its `siteKey`) in the domain's `<domain>.registration.ts` — the engine never
   imports provider code.
4. **Seed a target.** Add a default in the domain's `*.bootstrap.service.ts` (idempotent —
   keyed by `siteKey`) so the dashboard shows it out of the box:

   ```ts
   {
     siteKey: 'acme',
     name: 'Acme listings',
     baseUrl: 'https://acme.example',
     startPath: '/listings',
     status: CrawlTargetStatus.NOT_CONFIGURED, // or READY if no config needed
     requiresAuth: false,
   }
   ```

5. New entities auto-migrate on startup (`MigrationService` diffs entities against the schema
   snapshot and runs the generated migration automatically in non-production environments).

## Frontend

The dashboard is **data-driven** — it lists whatever targets the API returns, so a new
target appears automatically with status pills, run (with a debug-mode toggle), and
scheduling. Browser login/session controls are intentionally absent from the current
deployment surface.

Only touch the frontend if the site needs bespoke config UI or a domain-specific results view
(then add a route under `apps/pwa/src/app/[locale]/dashboard/<domain>/`).

## Config

- Add any site-specific secrets to the root and `apps/core-api` `.env.example` (documented,
  not committed) and read them via `ConfigService`.
- If the site needs the browser, ensure `CAMOFOX_BASE_URL` is set — see
  [browser-gateway-camofox.md](./browser-gateway-camofox.md).

## Verify

`lint` both apps (per the root `AGENTS.md`, this also type-checks), start the API (target
seeds + migrates), then exercise the flow: enqueue job → records appear via your domain's
search endpoint. Try one run with the debug toggle on and confirm the trace
shows up in the job list.
