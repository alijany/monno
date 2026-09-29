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

`.mcp.json` starts it through `.devcontainer/playwright-mcp.sh`, which pins the
browser to the build baked into the image at `/ms-playwright`. Without that, a
client whose harness does not apply `.mcp.json`'s `env` block resolves the empty
user cache instead and downloads a second Chromium into the runtime user's home
(`docs/agent-friction-log.md` FR-20260830-001). **Never install a browser to
work around a Playwright failure** — if the wrapper reports that the expected
revision is missing, rebuild the devcontainer so the image and
`@playwright/mcp` agree.
`.devcontainer/playwright-mcp.sh` resolves the versioned Chromium executable in
`/ms-playwright` and passes it explicitly to the MCP server; do not run a second
browser installer when the MCP server cannot find its executable.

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

## Receive Instagram webhooks and OAuth callbacks

Meta cannot reach `localhost`, so both the OAuth callback (browser-mediated) and
webhook deliveries (server-to-server) need a public HTTPS origin. The optional
`cloudflared` service publishes **core-api only** at `https://api.veravoy.com`
through the remotely-managed Cloudflare Tunnel `veravoy-core-api`.

It needs `TUNNEL_TOKEN` in the repository-root `.env` (gitignored; the name is
fixed by cloudflared, not ours). Without it the container idles harmlessly, so
it never blocks startup for anyone not working on E2.

```bash
# The Compose project name is dynamic — see "Troubleshoot container reachability".
docker compose -p <project> -f .devcontainer/docker-compose.yml up -d --no-deps cloudflared
docker logs <project>-cloudflared-1 | grep 'Registered tunnel connection'   # expect 4
```

Ingress is **remotely managed**: the routing table lives in Cloudflare, not in a
local config file, and maps `api.veravoy.com` → `http://localhost:4000`. Two
consequences worth knowing before you debug the wrong layer:

- It points at core-api directly, **not** nginx `:80`. Only `/api/v1/` is
  publicly reachable; the frontend is not published. Keep it that way — do not
  repoint ingress at nginx to "make it consistent".
- `cloudflared` shares the app container's network namespace
  (`network_mode: service:app`), so its `localhost:4000` is the same loopback
  `pnpm dev:back` binds. If core-api is down you get a Cloudflare **502**, which
  is a stopped API, not a broken tunnel.

Verify the path Meta actually uses — the subscription handshake echoes
`hub.challenge` back verbatim:

```bash
TOKEN=$(grep '^INSTAGRAM_WEBHOOK_VERIFY_TOKEN=' apps/core-api/.env | cut -d= -f2)
curl -s "https://api.veravoy.com/api/v1/instagram/webhook?hub.mode=subscribe&hub.challenge=ok&hub.verify_token=$TOKEN"
# -> ok
```

`POST` deliveries are rejected unless signed with `INSTAGRAM_APP_SECRET` over the
raw body; an unsigned probe returning `403` is the guard working, not a failure.
Sign a test payload with
`openssl dgst -sha256 -hmac "$INSTAGRAM_APP_SECRET"` and send it as
`X-Hub-Signature-256: sha256=<digest>`. Use a non-`comments` payload unless you
intend to exercise auto-reply: a well-formed `comments` change enqueues a real
private reply.

DNS is a **proxied** CNAME (`api` → `<tunnel-id>.cfargotunnel.com`). Proxied is
required; a DNS-only record does not route to a tunnel.

This makes the devcontainer reachable. It does not change what Meta chooses to
send: while the app is unpublished, only dashboard test deliveries arrive. See
`docs/e2-state.md`.

## Exercise the outbound proxy sidecar

The `xray` service runs the committed `docker/xray/config.template.json` and is
reachable from the app container as `xray` — :1080 SOCKS5, :1081 HTTP, :10085
control API. `XRAY_API_ADDR` defaults to `xray:10085`, so `src/proxy/` connects
with no configuration at all.

It starts with an **empty upstream pool**, and traffic through :1080 then fails
closed against `blackhole`. That is the origin-IP leak guard working, not a
broken sidecar — confirm it, since a `302` here means the guard regressed:

```bash
curl -s -o /dev/null -w '%{http_code}\n' --max-time 10 \
  --socks5-hostname xray:1080 https://www.instagram.com/favicon.ico   # expect 000
```

Give it upstreams the way an operator would, as an admin (see the login section
above); no restart is involved, and the reconciler pushes them within seconds:

```bash
curl -s -X POST http://127.0.0.1:4000/api/v1/proxies/import \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"uris":"vless://...#label\nss://...#label"}'

curl -s http://127.0.0.1:4000/api/v1/proxies -H "Authorization: Bearer $TOKEN"
```

The `xray` CLI is baked into the devcontainer image, so you can read the
sidecar's own view directly. **Flags must precede positionals** — `xray api bi
upstreams -s host` silently dials 127.0.0.1:8080 and tells you nothing:

```bash
xray api lso -s xray:10085                  # outbounds actually running
xray api bi  -s xray:10085 -json upstreams  # which upstream is selected
```

Expect a **warm-up window** after adding upstreams: traffic fails until the
first observatory probe lands (20s interval; up to ~50s with dead upstreams in
the pool). Restarting the sidecar wipes its runtime outbounds, and the
reconciler restores them within its 60s interval — that is the intended
behavior, so do not re-import after a restart.

## Lint the provisioning scripts

ShellCheck is baked into the devcontainer image. `scripts/setup/**` must pass
it with no `SC2086`/`SC2046`/`SC2048` (unquoted-expansion) findings:

```bash
( cd scripts/setup && shellcheck -x main.sh commands/*.sh lib/*.sh modules/*.sh )
find scripts/setup -name '*.sh' -print0 | xargs -0 -n1 bash -n   # parse-only
```

If `shellcheck` is missing, rebuild the devcontainer rather than installing it
ad hoc — the point is that the documented environment provides the gate.

## Share a database snapshot

`scripts/db-backup.sh` bundles the core-api Postgres database and every object
in its RustFS bucket into one archive that a teammate can import:

```bash
pnpm db:export                           # -> backups/app-<date>-<commit>.tar.gz
pnpm db:export demo-data                 # -> backups/demo-data.tar.gz
pnpm db:import backups/demo-data.tar.gz  # asks before replacing; add -y to skip
```

Import **replaces** the local database and all bucket contents, then asks you
to restart the API so newer migrations apply. The archive records the commit
it was taken on; if your branch is older than that commit, the database may
contain migrations your code does not know, so update your branch first.
Archives are not sanitized — they carry your local tokens, DMs, and personal
data — so share them only with team members. `backups/` is gitignored.

Settings come from `apps/core-api/.env`; an exported variable such as
`POSTGRES_DB` or `S3_BUCKET_NAME` overrides it, which is how to restore into a
scratch database or bucket.

## Troubleshoot container reachability

Dev Containers assigns the Compose project name dynamically. If plain
`docker compose ... ps` shows no services, inspect `docker ps` for the actual
prefix and pass it with `docker compose -p <project> ...`. Never hardcode the
project name in repository files.

Some coding-agent command sandboxes use an isolated network namespace. If a
localhost probe fails there, repeat the reachability check in the
devcontainer's real network context before diagnosing nginx or changing bind
addresses.
