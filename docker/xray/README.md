# xray outbound sidecar

The SOCKS5 endpoint the API dials for everything that must not leave from the
origin IP: `src/instagram/` (the only code that talks to Meta) and the Telegram
notification channel. Everything else — SMS especially, which is a domestic
provider — keeps dialling direct.

`config.template.json` **is** the running config. Both `docker-compose.yml` and
`.devcontainer/docker-compose.yml` mount this file read-only at
`/opt/xray/config.json`, so production and local development run the same
bootstrap from the same pinned image.

It was once server-provisioned and kept out of the repository, because upstream
credentials were what made it work. They no longer live here: upstreams are rows
in Postgres, encrypted, pushed into the sidecar over its API at runtime by
`apps/core-api/src/proxy/`. Nothing secret remains in this file, and a
deployment therefore needs no manual provisioning step. A server that genuinely
needs a bespoke bootstrap can override that one volume.

## Why it is shaped this way

**`blackhole` is first in `outbounds`, and that is the security control.** When
the balancer has no healthy upstream, Xray dispatches to the *first* outbound.
Measured on 2026-08-29 with Xray 26.3.27: with `freedom` first and every
upstream dead, a request through the SOCKS inbound came back `302 Instagram` —
it had gone out direct from the origin IP. With `blackhole` first the same
request failed (`http_code=000`, curl exit 35). The leak happens below the SOCKS
boundary, so the application cannot see it or prevent it; only this ordering
can. Never reorder these.

**`domainStrategy` is `AsIs`** so names are resolved by the upstream, not by the
sidecar's resolver. The API dials `socks5h://` for the same reason: DNS on the
deployment network is filtered at the resolver, and a locally resolved name
would be poisoned even through a healthy tunnel.

**The template ships with an empty balancer pool.** Xray starts cleanly with no
`proxy-` outbound (verified), so this file is committable as-is: a server gets
its upstreams from the API at runtime, not from its copy of this file.

**The probe is an Instagram URL**, not a generic `generate_204`: an upstream that
can reach Google but not Meta is useless to this deployment, and `leastPing`
should rank upstreams by the reachability that actually matters here.

## Adding an upstream

Upstreams are managed over Xray's own API by `apps/core-api/src/proxy/`, not by
editing this file. An admin posts a subscription list to `POST /proxies/import`
and the outbounds appear within seconds, with no restart and no dropped
connections. `docs/engine/e2-engagement-agent.md` §10 owns that contract.

The bootstrap config still matters, because **runtime outbounds do not survive a
restart** — verified 2026-08-29: after `docker restart`, `lso` returned only the
tags in this file. That is why the database is the source of truth and a
reconciler re-asserts it every 60 seconds; measured recovery after a sidecar
restart was 15s, with no operator action.

What this file must therefore keep:

- **`api`** — the control plane's entry point, on `0.0.0.0:10085` with
  `HandlerService` (add/remove outbounds), `RoutingService` (`bi`, which reports
  the balancer's current pick) and `StatsService` (per-outbound traffic).
  Setting `api.listen` is enough on Xray 26.x; no `dokodemo-door` inbound and no
  routing rule for it are needed, and adding a rule risks routing the API port
  through the balancer.
- **`stats` and `policy.system.statsOutbound*`** — without these the counters
  exist but never move, and the panel shows every upstream at zero bytes.

⚠️ **The Xray API has no authentication of any kind.** Whoever reaches
`:10085` controls this deployment's routing. Network isolation is the only
control: keep the sidecar on the internal `app` network, with no published
ports and no reverse-proxy route. Never expose it to reach it from a laptop.

Anything the API adds is tagged `proxy-<row id>`, which is what both the
balancer `selector` and the observatory `subjectSelector` match — an added
outbound joins the pool with no routing change at all.

There is still a **warm-up window**: traffic fails until the first observatory
probe lands. Measured from a cold sidecar with three dead upstreams and one
live one, routing recovered 49s after the outbounds were added. The API treats
that as a transport outage and returns a due post to its slot rather than
burning it, so it is safe — but it is why a post can show one released attempt
right after upstreams are added.

## Running it locally

The devcontainer runs this sidecar as the `xray` service, so there is nothing to
start by hand: it is reachable from the app container as `xray` on :1080
(SOCKS5), :1081 (HTTP) and :10085 (control API), and `XRAY_API_ADDR` already
defaults to `xray:10085`. `.devcontainer/README.md` has the end-to-end loop.

Prove the fail-closed order still holds — with an empty pool this must print
`000`, and a `302` means the outbound order regressed and the origin IP is
leaking:

```bash
curl -s -o /dev/null -w '%{http_code}\n' --max-time 10 \
  --socks5-hostname xray:1080 https://www.instagram.com/favicon.ico
```

To run it outside Compose, note that the image's entrypoint is the binary itself
(`/usr/local/bin/xray`, non-root 65532), so the arguments are bare flags — there
is no `run` subcommand to pass:

```bash
docker run --rm -v "$PWD/docker/xray/config.template.json:/opt/xray/config.json:ro" \
  -p 1080:1080 ghcr.io/xtls/xray-core:latest -config /opt/xray/config.json
```
