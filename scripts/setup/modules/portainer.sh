#!/usr/bin/env bash

set -euo pipefail

resolve_portainer() {
  prompt_default SETUP_PORTAINER_VOLUME "Docker volume name for Portainer" "portainer_data"
  prompt_enum SETUP_PORTAINER_EXPOSURE "Portainer exposure" "host" "traefik" "host"
  if [[ "$SETUP_PORTAINER_EXPOSURE" == "traefik" ]]; then
    prompt_required SETUP_PORTAINER_DOMAIN "Portainer domain (e.g. portainer.example.com)"
    validate_host SETUP_PORTAINER_DOMAIN
  else
    prompt_default SETUP_PORTAINER_PORT "Portainer UI host port" "9000"
    validate_port SETUP_PORTAINER_PORT
  fi
  if container_exists "portainer"; then
    prompt_yes_no SETUP_RECREATE_PORTAINER "Portainer already exists. Recreate it?" "n"
  fi
}

module_portainer_install() {
  if [[ "${DEPLOY_TARGET:-local}" == "local" ]]; then
    require_cmd docker
  fi

  if container_exists "portainer"; then
    if [[ "${SETUP_RECREATE_PORTAINER:-n}" != "y" ]]; then
      print_info "Skipping Portainer installation (already exists)"
      return 0
    fi
    exec_cmd docker rm -f portainer
  fi

  local -a expose
  if [[ "$SETUP_PORTAINER_EXPOSURE" == "traefik" ]]; then
    ensure_traefik_network
    # Portainer UI listens on :9000 inside the container.
    traefik_label_args portainer "$SETUP_PORTAINER_DOMAIN" 9000
    expose=(--network traefik-public "${TRAEFIK_LABEL_ARGS[@]}")
  else
    expose=(-p 8000:8000 -p "${SETUP_PORTAINER_PORT}:9000")
  fi

  exec_cmd docker volume create "$SETUP_PORTAINER_VOLUME"
  exec_cmd docker run -d --name=portainer --restart=always \
    "${expose[@]}" \
    -v /var/run/docker.sock:/var/run/docker.sock \
    -v "${SETUP_PORTAINER_VOLUME}:/data" \
    portainer/portainer-ce:latest

  print_success "Portainer installed"
}
