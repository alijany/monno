# Devcontainer runtime validation

Read only the section needed for the current validation task.

## Start the applications

Run the applications in separate terminals from the repository root:

```bash
pnpm dev:back    # NestJS on :4000
pnpm dev:front   # Next.js on :8000
```

The devcontainer forwards nginx on port 80 as the canonical browser entrypoint:

- `http://127.0.0.1/` → frontend
- `http://127.0.0.1/api/v1/` → backend
- `http://127.0.0.1/rustfs/` → object storage

Use direct ports to isolate an app and nginx URLs to validate real routing. For
a normal smoke check, request both the changed page and one relevant API
endpoint; a successful frontend HTML response does not prove its data requests
work.

## Validate rendered pages with Playwright

Use the Playwright MCP server registered in the repository-root `.mcp.json`.
It is baked into `.devcontainer/Dockerfile`, so no install step is needed. Its
browser runs as a child process inside the `app` container rather than in a
sidecar with a separate network namespace. Reach pages as `curl` would, through
`http://127.0.0.1/` or a direct app port; no hostname rewriting is required.

A minimal validation flow is:

1. Use `browser_navigate` for the changed route, for example
   `http://127.0.0.1/en`.
2. Use `browser_snapshot` for the accessibility tree and
   `browser_take_screenshot` for visual evidence.
3. Exercise the changed interaction with `browser_click` or `browser_type`,
   then take another snapshot.
4. Use `browser_close` when done.

This is unrelated to the Camoufox sidecar, which remains `core-api`'s crawler
browser gateway for third-party sites. See
`docs/crawler/developer/browser-gateway-camofox.md`.

## Log in and reach admin-only routes

Login is phone plus OTP. The API loads `apps/core-api/.env`; the root `.env` is
for Compose. With `NODE_ENV=development`, the API prints the OTP instead of
sending an SMS. `pnpm dev:back` mirrors backend output to `/tmp/back.log`, so
after requesting a code read it with:

```bash
grep 'OTP for' /tmp/back.log | tail -1
```

`ADMIN_PHONE` in `apps/core-api/.env` is the admin identity. Every boot ensures
that user exists with the `admin` role, so use it for admin-only routes such as
`/dashboard/users`, `/dashboard/agencies`, `/dashboard/crawler`, and
`/dashboard/inquiries`. Never add an auth bypass or relax a route's roles to
make validation easier.

In the browser, navigate to `/en/login`, fill "Mobile number", submit, read the
code from the log, fill "One-time code", and submit. The app lands on
`/dashboard`.

For later runs, the tokens returned by the real endpoints can be reused: call
`POST /api/v1/auth/otp/send`, then `/verify` with the logged code, and use
`browser_evaluate` to set `auth_token` and `refresh_token` in `localStorage`
before navigating. Access tokens last 15 minutes.

`otp/send` is throttled to five requests per minute. Verifying an unknown number
creates a real user row, so reuse an existing development number. Delete the row
if validation does create one.

## Troubleshoot container reachability

Dev Containers assigns the Compose project name dynamically. If plain
`docker compose ... ps` shows no services, inspect `docker ps` for the actual
prefix and pass it with `docker compose -p <project> ...`. Never hardcode the
project name in repository files.

Some coding-agent command sandboxes use an isolated network namespace. If a
localhost probe fails there, repeat the reachability check in the
devcontainer's real network context before diagnosing nginx or changing bind
addresses.
