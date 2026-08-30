#!/usr/bin/env bash

set -euo pipefail

resolve_rustfs() {
  prompt_default SETUP_RUSTFS_VOLUME "Docker volume name for RustFS" "rustfs_data"
  prompt_enum SETUP_RUSTFS_EXPOSURE "RustFS S3 API exposure" "host" "traefik" "host"
  if [[ "$SETUP_RUSTFS_EXPOSURE" == "traefik" ]]; then
    prompt_required SETUP_RUSTFS_DOMAIN "RustFS S3 API domain(s), comma-separated (e.g. s3.example.com,s3.example.org)"
    validate_host_list SETUP_RUSTFS_DOMAIN
  else
    prompt_default SETUP_RUSTFS_PORT "RustFS S3 API host port" "9000"
    validate_port SETUP_RUSTFS_PORT
  fi
  # Absent key overrides mean generate them.
  prompt_optional SETUP_RUSTFS_ACCESS_KEY "RustFS access key"
  prompt_secret_optional SETUP_RUSTFS_SECRET_KEY "RustFS secret key"
  if container_exists "rustfs"; then
    prompt_yes_no SETUP_RECREATE_RUSTFS "RustFS already exists. Recreate it?" "n"
  fi
}

module_rustfs_install() {
  if [[ "${DEPLOY_TARGET:-local}" == "local" ]]; then
    require_cmd docker
  fi

  if container_exists "rustfs"; then
    if [[ "${SETUP_RECREATE_RUSTFS:-n}" != "y" ]]; then
      print_info "Skipping RustFS installation (already exists)"
      return 0
    fi
    exec_cmd docker rm -f rustfs
  fi

  local access_key secret_key gen_access=n gen_secret=n rustfs_image
  access_key="${SETUP_RUSTFS_ACCESS_KEY:-}"
  secret_key="${SETUP_RUSTFS_SECRET_KEY:-}"
  if [[ -z "$access_key" ]]; then
    access_key="rustfsuser$(date +%s | tail -c 5)"
    gen_access=y
  fi
  if [[ -z "$secret_key" ]]; then
    secret_key="$(openssl rand -base64 32 | tr -d '\n')"
    gen_secret=y
  fi
  # Pure-Rust S3 store with no x86-64-v2 glibc baseline; override with RUSTFS_IMAGE.
  rustfs_image="${RUSTFS_IMAGE:-rustfs/rustfs:latest}"

  ensure_project_network
  exec_cmd docker volume create "$SETUP_RUSTFS_VOLUME"

  # RustFS serves the S3 API on :9000 inside the container.
  local -a expose
  if [[ "$SETUP_RUSTFS_EXPOSURE" == "traefik" ]]; then
    ensure_traefik_network
    traefik_label_args rustfs-api "$SETUP_RUSTFS_DOMAIN" 9000
    expose=(--network traefik-public "${TRAEFIK_LABEL_ARGS[@]}")
  else
    expose=(--network="$PROJECT_NAME" -p "${SETUP_RUSTFS_PORT}:9000")
  fi

  print_info "Starting RustFS container..."
  exec_cmd docker run -d --name=rustfs --restart=always \
    "${expose[@]}" \
    -v "${SETUP_RUSTFS_VOLUME}:/data" \
    -e RUSTFS_ACCESS_KEY="$access_key" \
    -e RUSTFS_SECRET_KEY="$secret_key" \
    -e RUSTFS_ADDRESS=0.0.0.0:9000 \
    -e RUSTFS_VOLUMES=/data \
    "$rustfs_image"

  # When fronted by Traefik the container started on traefik-public; also attach
  # it to the project network so the app can reach RustFS internally.
  if [[ "$SETUP_RUSTFS_EXPOSURE" == "traefik" ]]; then
    exec_script "$PROJECT_NAME" <<'SH'
docker network connect "$1" rustfs >/dev/null 2>&1 || true
SH
  fi

  print_info "Waiting for RustFS to be ready..."
  if ! rustfs_wait_ready; then
    print_error "RustFS did not become ready in time"
    exit 1
  fi

  [[ "$gen_access" == "y" ]] && persist_secret S3_ACCESS_KEY "$access_key"
  [[ "$gen_secret" == "y" ]] && persist_secret S3_SECRET_KEY "$secret_key"
  print_success "RustFS installed and running"
  if [[ "$SETUP_RUSTFS_EXPOSURE" == "traefik" ]]; then
    local rustfs_domains="${SETUP_RUSTFS_DOMAIN//,/ }"
    print_info "API endpoint: https://${rustfs_domains%% *}"
    [[ "$rustfs_domains" == *" "* ]] && print_info "Also routed: ${rustfs_domains#* }"
  else
    print_info "API endpoint: http://localhost:${SETUP_RUSTFS_PORT}"
  fi
}

rustfs_wait_ready() {
  exec_script <<'SH'
for _ in $(seq 1 30); do
  if docker exec rustfs sh -c 'exec 3<>/dev/tcp/127.0.0.1/9000' 2>/dev/null; then
    exit 0
  fi
  sleep 1
done
exit 1
SH
}
