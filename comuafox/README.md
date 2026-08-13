# Custom Camoufox sidecar (GeoIP forced on)

This folder builds the **browser sidecar** the crawler talks to. It exists to fix
a bot-check block (e.g. Google's `/sorry/` "unusual traffic" page) that happens
even from a clean residential IP that loads the site fine in a normal browser.

## The bug it fixes

The stock `@askjo/camofox-browser` image only turns on Camoufox's **geoip**
alignment when a proxy is configured. With **no proxy** it hard-codes a US
fingerprint on every browser context (`en-US`, `America/Los_Angeles`, San
Francisco geolocation). On a non-US connection that contradicts the IP's real
geolocation, and sites with bot detection block it on sight.

`Dockerfile` builds on the stock image and patches the launch configuration so
**geoip is always on**. With geoip on and no proxy, Camoufox derives
locale/timezone/geolocation from the host's own public IP, so the fingerprint
matches the connection and the block goes away.

The image also excludes camoufox-js's optional default uBlock addon. If its
runtime download fails, camoufox-js leaves an empty addon directory behind and
then rejects every browser launch because `manifest.json` is missing. The
browser remains fully usable without that optional addon. See the comments in
`Dockerfile` for the exact patches.

## `main.py` (reference only)

`main.py` is the original raw-`camoufox` recipe that first proved `geoip=True`
fixes the block. It launches a **Playwright WebSocket** server, which is a
different protocol from the REST API the engine's `CamofoxBrowserGateway`
depends on — so we don't run it directly. It's kept here only to document the
working geoip recipe.

## Using a proxy (optional)

For a different exit region (or to scale past a single IP), set the sidecar's
`PROXY_*` env (see `.env.example`). With a proxy set, Camoufox aligns the
fingerprint to the **proxy's** exit IP instead of the host IP.

## Build / run

Wired into both compose files as the `camofox` service (`build: ./comuafox`).
After changing the `Dockerfile`, rebuild just this service:

```bash
# from the repo root (devcontainer)
docker compose -f .devcontainer/docker-compose.yml build camofox
docker compose -f .devcontainer/docker-compose.yml up -d camofox
```
