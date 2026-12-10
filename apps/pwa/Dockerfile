###################
# Builder stage
###################
ARG PROJECT_NAME=app
FROM ${PROJECT_NAME}-base:dependencies AS builder
WORKDIR /app

COPY pnpm-workspace.yaml package.json ./
COPY apps/pwa ./apps/pwa

ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_CLARITY_PROJECT_ID
# Inlined into the client bundle at build time; compose supplies it from the
# API's SMS_ENABLED so a deployment configures its phone channel in one place.
ARG NEXT_PUBLIC_SMS_ENABLED
# The partner-storefront parent host, for the dashboard's copy links; compose
# supplies DOMAIN, the same value the proxy reads at runtime.
ARG NEXT_PUBLIC_STOREFRONT_PARENT_HOST

ENV NEXT_TELEMETRY_DISABLED=1
ARG PROJECT_NAME
RUN --mount=type=cache,id=${PROJECT_NAME}-nextjs,target=/app/apps/pwa/.next/cache \
    pnpm --filter pwa build

###################
# Production runtime stage
###################
FROM node:22-alpine AS runner
RUN sed -i 's|https://cdn.alpinelinux.org/|https://dl-cdn.alpinelinux.org/alpine/|' /etc/apk/repositories \
    && apk add --no-cache dumb-init
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8000
# Next's standalone server binds to $HOSTNAME, and Docker sets that to the
# container id — so without this it listens only on the container's eth0 IP and
# the compose healthcheck (127.0.0.1) gets ECONNREFUSED. Pin it to all
# interfaces; the runtime PORT still comes from the env file.
ENV HOSTNAME=0.0.0.0
ENV NEXT_TELEMETRY_DISABLED=1

COPY --chown=node:node --from=builder /app/apps/pwa/.next/standalone ./
COPY --chown=node:node --from=builder /app/apps/pwa/.next/static ./apps/pwa/.next/static
COPY --chown=node:node --from=builder /app/apps/pwa/public ./apps/pwa/public

USER node
WORKDIR /app/apps/pwa/
EXPOSE 8000
ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "server.js"]
