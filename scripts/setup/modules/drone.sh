#!/usr/bin/env bash

set -euo pipefail

resolve_drone() {
  prompt_required SETUP_DRONE_HOST "Drone server host / Traefik subdomain (e.g. ci.example.com)"
  validate_host SETUP_DRONE_HOST
  prompt_required SETUP_GITHUB_CLIENT_ID "GitHub OAuth client ID"
  prompt_secret   SETUP_GITHUB_CLIENT_SECRET "GitHub OAuth client secret"
  prompt_required SETUP_GITHUB_ADMIN_USERNAME "GitHub admin username"
  # Registration is closed and sign-in is restricted to these GitHub logins/orgs
  # (comma-separated). Defaults to just the admin so a fresh Drone is not open to
  # every GitHub account that finds the URL; widen it to share access.
  prompt_default SETUP_DRONE_USER_FILTER \
    "GitHub logins/orgs allowed to sign in (comma-separated)" \
    "$SETUP_GITHUB_ADMIN_USERNAME"
  if container_exists "drone"; then
    prompt_yes_no SETUP_RECREATE_DRONE "Drone already exists. Recreate it?" "n"
  fi
}

module_drone_install() {
  if [[ "${DEPLOY_TARGET:-local}" == "local" ]]; then
    require_cmd docker
  fi

  if container_exists "drone"; then
    if [[ "${SETUP_RECREATE_DRONE:-n}" != "y" ]]; then
      print_info "Skipping Drone installation (already exists)"
      return 0
    fi
  fi

  # Fetch both pinned releases before removing a working installation.
  exec_cmd docker pull drone/drone:2.28.2
  exec_cmd docker pull drone/drone-runner-docker:1.8.5

  if container_exists "drone"; then
    exec_cmd docker rm -f drone
    exec_script <<'SH'
docker rm -f runner >/dev/null 2>&1 || true
SH
  fi

  local rpc_secret
  rpc_secret="$(openssl rand -hex 16)"

  # Drone server listens on :80 inside the container; Traefik terminates TLS.
  ensure_traefik_network
  traefik_label_args drone "$SETUP_DRONE_HOST" 80

  local -a server=(
    docker run --detach --name=drone --restart=always
    --volume=/var/lib/drone:/data
    --env=DRONE_GITHUB_CLIENT_ID="$SETUP_GITHUB_CLIENT_ID"
    --env=DRONE_GITHUB_CLIENT_SECRET="$SETUP_GITHUB_CLIENT_SECRET"
    --env=DRONE_RPC_SECRET="$rpc_secret"
    --env=DRONE_SERVER_HOST="$SETUP_DRONE_HOST"
    --env=DRONE_SERVER_PROTO=https
    --env=DRONE_TLS_AUTOCERT=false
    --env=DRONE_REGISTRATION_CLOSED=true
    --env=DRONE_USER_FILTER="$SETUP_DRONE_USER_FILTER"
    --env=DRONE_USER_CREATE="username:${SETUP_GITHUB_ADMIN_USERNAME},admin:true"
    --network traefik-public
    "${TRAEFIK_LABEL_ARGS[@]}"
    drone/drone:2.28.2
  )
  exec_cmd "${server[@]}"

  local -a runner=(
    docker run --detach --name=runner --restart=always
    --volume=/var/run/docker.sock:/var/run/docker.sock
    --env=DRONE_RPC_PROTO=https
    --env=DRONE_RPC_HOST="$SETUP_DRONE_HOST"
    --env=DRONE_RPC_SECRET="$rpc_secret"
    --env=DRONE_RUNNER_CAPACITY=2
    --env=DRONE_RUNNER_NAME=runner
    --env=DRONE_RPC_SKIP_VERIFY=true
    --publish=3000:3000
    drone/drone-runner-docker:1.8.5
  )
  exec_cmd "${runner[@]}"

  persist_secret DRONE_RPC_SECRET "$rpc_secret"
  print_success "Drone installed"
}
