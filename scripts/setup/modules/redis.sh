#!/usr/bin/env bash

set -euo pipefail

resolve_redis() {
  prompt_default SETUP_REDIS_VOLUME "Docker volume name for Redis" "redis_data"
  # Redis is reached by app containers over the project network (redis:6379), so
  # it never needs a published port. `loopback` binds 127.0.0.1 only, for
  # redis-cli from the host or an SSH tunnel — never 0.0.0.0.
  prompt_enum SETUP_REDIS_EXPOSURE "Redis host exposure" "none" "none" "loopback"
  if [[ "$SETUP_REDIS_EXPOSURE" == "loopback" ]]; then
    prompt_default SETUP_REDIS_PORT "Redis loopback host port" "6379"
    validate_port SETUP_REDIS_PORT
  fi
  # Absent SETUP_REDIS_PASSWORD means generate one.
  prompt_secret_optional SETUP_REDIS_PASSWORD "Redis password"
  if container_exists "redis"; then
    prompt_yes_no SETUP_RECREATE_REDIS "Redis already exists. Recreate it?" "n"
  fi
}

module_redis_install() {
  if [[ "${DEPLOY_TARGET:-local}" == "local" ]]; then
    require_cmd docker
  fi

  if container_exists "redis"; then
    if [[ "${SETUP_RECREATE_REDIS:-n}" != "y" ]]; then
      print_info "Skipping Redis installation (already exists)"
      return 0
    fi
    exec_cmd docker rm -f redis
  fi

  local password generated=n
  password="${SETUP_REDIS_PASSWORD:-}"
  if [[ -z "$password" ]]; then
    password="$(openssl rand -base64 32 | tr -d '\n')"
    generated=y
  fi

  ensure_project_network
  exec_cmd docker volume create "$SETUP_REDIS_VOLUME"

  local -a expose=()
  if [[ "$SETUP_REDIS_EXPOSURE" == "loopback" ]]; then
    expose=(-p "127.0.0.1:${SETUP_REDIS_PORT}:6379")
  fi

  print_info "Starting Redis container..."
  exec_cmd docker run -d --name=redis --restart=always \
    --network="$PROJECT_NAME" \
    "${expose[@]}" \
    -v "${SETUP_REDIS_VOLUME}:/data" \
    redis:7.4.1 \
    redis-server --appendonly yes --requirepass "$password"

  print_info "Waiting for Redis to be ready..."
  if ! redis_wait_ready "$password"; then
    print_error "Redis did not become ready in time"
    exit 1
  fi

  [[ "$generated" == "y" ]] && persist_secret REDIS_PASSWORD "$password"
  print_success "Redis installed and running"
  if [[ "$SETUP_REDIS_EXPOSURE" == "loopback" ]]; then
    print_info "Host access: 127.0.0.1:${SETUP_REDIS_PORT} (not reachable from outside this server)"
  fi
}

# Poll Redis readiness. The password arrives positionally and is never placed in
# the script text.
redis_wait_ready() {
  exec_script "$1" <<'SH'
for _ in $(seq 1 30); do
  if docker exec redis redis-cli -a "$1" --no-auth-warning ping 2>/dev/null | grep -q PONG; then
    exit 0
  fi
  sleep 1
done
exit 1
SH
}
