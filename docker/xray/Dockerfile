# Bakes the committed, secret-free xray config into the image instead of a
# bind mount. A bind mount's relative path (`./docker/xray/config.template.json`)
# is resolved by the Drone deploy against the *host* Docker daemon (Drone's
# pipeline talks to it over the bind-mounted socket, see .drone.yml), which has
# no such path — Docker silently creates it as an empty directory and xray
# fails to start. A build context is uploaded by the client instead of resolved
# as a host path, so this works the same in Drone and locally. See ../xray/README.md
# for why the config itself is safe to commit and bake in.
FROM ghcr.io/xtls/xray-core:latest

COPY config.template.json /opt/xray/config.json
