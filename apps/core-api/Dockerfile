###################
# Builder stage
###################
ARG PROJECT_NAME=app
FROM ${PROJECT_NAME}-base:dependencies AS builder
WORKDIR /app

COPY pnpm-workspace.yaml package.json ./
COPY apps/core-api ./apps/core-api

RUN pnpm --filter core-api build

###################
# Production deps stage
###################
ARG PROJECT_NAME
FROM ${PROJECT_NAME}-base:dependencies AS prod-deps
WORKDIR /app

COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY apps/core-api/package.json apps/core-api/

ARG PROJECT_NAME
RUN --mount=type=cache,id=${PROJECT_NAME}-pnpm,target=/pnpm/store \
    pnpm --filter core-api --prod deploy /prod/core-api

###################
# Production runtime stage
###################
FROM node:22-alpine AS core-api
RUN apk add --no-cache dumb-init
ENV NODE_ENV=production
WORKDIR /prod/core-api

# The xray CLI, used only as an API client against the sidecar
# (src/proxy/xray-control.service.ts). `xray api ado` accepts ordinary xray JSON
# and does the protobuf conversion itself, so bundling the binary is what keeps
# us from hand-maintaining typed message construction for every protocol and
# re-verifying it on every xray upgrade.
# Same image tag the sidecar runs (docker-compose.yml) so the CLI client and the
# server stay in lockstep — a client newer than the server can emit a config the
# server cannot parse. Referenced by tag, not digest: the old GHCR digest
# stopped resolving and this build host has flaky GHCR egress, so the image is
# pre-loaded into the host docker daemon and BuildKit resolves it locally.
COPY --from=ghcr.io/xtls/xray-core:latest /usr/local/bin/xray /usr/local/bin/xray

COPY --chown=node:node --from=prod-deps /prod/core-api/node_modules ./node_modules
COPY --chown=node:node --from=prod-deps /prod/core-api/package.json ./package.json
COPY --chown=node:node --from=builder /app/apps/core-api/dist ./

USER node
ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "src/main.js"]
