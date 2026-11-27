#!/usr/bin/env bash

set -euo pipefail

resolve_traefik() {
  prompt_default SETUP_TRAEFIK_HTTP_PORT "Traefik HTTP port" "8080"
  prompt_default SETUP_TRAEFIK_HTTPS_PORT "Traefik HTTPS port" "8443"
  validate_port SETUP_TRAEFIK_HTTP_PORT
  validate_port SETUP_TRAEFIK_HTTPS_PORT
  prompt_required SETUP_TRAEFIK_EMAIL "Email for Let's Encrypt"
  validate_email SETUP_TRAEFIK_EMAIL
  prompt_yes_no SETUP_TRAEFIK_REDIRECT "Enable HTTP to HTTPS redirect?" "y"
  prompt_yes_no SETUP_TRAEFIK_DASHBOARD "Enable the Traefik dashboard?" "n"
  if [[ "$SETUP_TRAEFIK_DASHBOARD" == "y" ]]; then
    prompt_required SETUP_TRAEFIK_DASHBOARD_DOMAIN "Traefik dashboard domain"
    validate_host SETUP_TRAEFIK_DASHBOARD_DOMAIN
    prompt_default SETUP_TRAEFIK_DASHBOARD_USER "Traefik dashboard username" "admin"
    prompt_secret SETUP_TRAEFIK_DASHBOARD_PASSWORD "Traefik dashboard password"
  fi
  if container_exists "traefik"; then
    prompt_yes_no SETUP_RECREATE_TRAEFIK "Traefik already exists. Recreate it?" "n"
  fi
}

# Emit the traefik.yml body. $1 = redirect flag (y/n), $2 = ACME email.
traefik_build_config() {
  local redirect="$1" email="$2"
  local cfg='api:
  dashboard: true
  insecure: false

entryPoints:
  web:
    address: ":80"'
  if [[ "$redirect" == "y" ]]; then
    cfg+='
    http:
      redirections:
        entryPoint:
          to: websecure
          scheme: https
          permanent: true'
  fi
  cfg+='
  websecure:
    address: ":443"

certificatesResolvers:
  letsencrypt:
    acme:
      email: '"$email"'
      storage: /letsencrypt/acme.json
      httpChallenge:
        entryPoint: web

providers:
  docker:
    endpoint: "unix:///var/run/docker.sock"
    exposedByDefault: false
    network: traefik-public
    watch: true'
  printf '%s\n' "$cfg"
}

module_traefik_install() {
  if [[ "${DEPLOY_TARGET:-local}" == "local" ]]; then
    require_cmd docker
  fi

  if container_exists "traefik"; then
    if [[ "${SETUP_RECREATE_TRAEFIK:-n}" != "y" ]]; then
      print_info "Skipping Traefik setup (already exists)"
      return 0
    fi
    exec_cmd docker rm -f traefik
  fi

  ensure_traefik_network

  local traefik_image="${TRAEFIK_IMAGE:-traefik:3}"
  local config
  config="$(traefik_build_config "$SETUP_TRAEFIK_REDIRECT" "$SETUP_TRAEFIK_EMAIL")"

  # Prepare ACME storage and drop the config file (root). Config text arrives as
  # $1 and is never interpolated into the script body.
  exec_script_root "$config" <<'SH'
set -eu
sudo mkdir -p /opt/traefik/letsencrypt /opt/traefik/logs
sudo touch /opt/traefik/letsencrypt/acme.json
sudo chmod 600 /opt/traefik/letsencrypt/acme.json
tmp="$(mktemp)"
printf '%s\n' "$1" > "$tmp"
sudo mv "$tmp" /opt/traefik/traefik.yml
sudo chmod 644 /opt/traefik/traefik.yml
SH

  local -a run=(
    docker run --detach --name traefik --restart always
    --network traefik-public
    -p "${SETUP_TRAEFIK_HTTP_PORT}:80"
    -p "${SETUP_TRAEFIK_HTTPS_PORT}:443"
    -v /var/run/docker.sock:/var/run/docker.sock:ro
    -v /opt/traefik/traefik.yml:/traefik.yml:ro
    -v /opt/traefik/letsencrypt:/letsencrypt
    -v /opt/traefik/logs:/var/log
  )

  if [[ "$SETUP_TRAEFIK_DASHBOARD" == "y" ]]; then
    local dashboard_hash
    # Computed on whichever side owns docker (local or remote) via exec_cmd.
    dashboard_hash="$(exec_cmd docker run --rm httpd:alpine htpasswd -nbB "$SETUP_TRAEFIK_DASHBOARD_USER" "$SETUP_TRAEFIK_DASHBOARD_PASSWORD")"
    run+=(
      --label 'traefik.enable=true'
      --label "traefik.http.routers.dashboard.rule=Host(\`${SETUP_TRAEFIK_DASHBOARD_DOMAIN}\`)"
      --label 'traefik.http.routers.dashboard.service=api@internal'
      --label 'traefik.http.routers.dashboard.entrypoints=websecure'
      --label 'traefik.http.routers.dashboard.tls.certresolver=letsencrypt'
      --label 'traefik.http.routers.dashboard.middlewares=dashboard-auth'
      --label "traefik.http.middlewares.dashboard-auth.basicauth.users=${dashboard_hash}"
    )
  fi

  run+=("$traefik_image")
  exec_cmd "${run[@]}"
  print_success "Traefik installed"
}
