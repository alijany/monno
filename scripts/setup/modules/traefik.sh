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
  # Wildcard certificates need the DNS-01 challenge, so this module always asks
  # for one lego DNS provider and its credentials.
  prompt_required SETUP_TRAEFIK_DNS_PROVIDER "DNS provider for the wildcard certificate (lego code, e.g. cloudflare)"
  validate_dns_provider SETUP_TRAEFIK_DNS_PROVIDER
  prompt_secret SETUP_TRAEFIK_DNS_CREDENTIALS "DNS provider credentials as space-separated NAME=value pairs (e.g. CF_DNS_API_TOKEN=...)"
  validate_dns_credentials SETUP_TRAEFIK_DNS_CREDENTIALS
  if container_exists "traefik"; then
    prompt_yes_no SETUP_RECREATE_TRAEFIK "Traefik already exists. Recreate it?" "n"
  fi
}

# A lego DNS provider code: lowercase letters, digits, and hyphens.
validate_dns_provider() {
  local name="$1" value="${!1}"
  if [[ ! "$value" =~ ^[a-z0-9][a-z0-9-]*$ ]]; then
    print_error "$name '$value' is not a lego DNS provider code (e.g. cloudflare)."
    exit 1
  fi
}

# Whitespace-separated NAME=value pairs. Errors name the variable, never a value.
validate_dns_credentials() {
  local name="$1" value="${!1}" pair found=0
  local -a pairs
  if [[ "$value" == *$'\n'* ]]; then
    print_error "$name must be on one line."
    exit 1
  fi
  # Process substitution, not a here-string: older bash writes here-strings to a
  # temporary file, which would put the secret on disk.
  read -r -a pairs < <(printf '%s\n' "$value")
  for pair in "${pairs[@]}"; do
    found=1
    if [[ ! "$pair" =~ ^[A-Z_][A-Z0-9_]*=.+$ ]]; then
      print_error "$name has an entry that is not NAME=value (NAME in upper case, value non-empty)."
      exit 1
    fi
  done
  if (( ! found )); then
    print_error "$name contains no NAME=value pairs."
    exit 1
  fi
}

# Emit the Docker env-file body (one NAME=value per line) for the credentials.
traefik_build_dns_env() {
  local -a pairs
  read -r -a pairs < <(printf '%s\n' "$1")
  printf '%s\n' "${pairs[@]}"
}

# Emit the traefik.yml body. $1 = redirect flag (y/n), $2 = ACME email,
# $3 = lego DNS provider code for the wildcard resolver.
traefik_build_config() {
  local redirect="$1" email="$2" dns_provider="$3"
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
  letsencrypt-dns:
    acme:
      email: '"$email"'
      storage: /letsencrypt/acme.json
      dnsChallenge:
        provider: '"$dns_provider"'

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
  local config dns_env
  config="$(traefik_build_config "$SETUP_TRAEFIK_REDIRECT" "$SETUP_TRAEFIK_EMAIL" "$SETUP_TRAEFIK_DNS_PROVIDER")"
  dns_env="$(traefik_build_dns_env "$SETUP_TRAEFIK_DNS_CREDENTIALS")"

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

  # DNS provider credentials live only in this env file. The docker CLI reads
  # --env-file as the invoking user, so that user owns it, mode 600.
  exec_script_root "$dns_env" <<'SH'
set -eu
umask 077
tmp="$(mktemp)"
printf '%s\n' "$1" > "$tmp"
chmod 600 "$tmp"
sudo mv "$tmp" /opt/traefik/dns.env
sudo chown "$(id -u):$(id -g)" /opt/traefik/dns.env
sudo chmod 600 /opt/traefik/dns.env
SH

  local -a run=(
    docker run --detach --name traefik --restart always
    --network traefik-public
    -p "${SETUP_TRAEFIK_HTTP_PORT}:80"
    -p "${SETUP_TRAEFIK_HTTPS_PORT}:443"
    --env-file /opt/traefik/dns.env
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
