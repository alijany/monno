#!/usr/bin/env bash

set -euo pipefail

resolve_docker_registry() {
  prompt_required SETUP_DOCKER_REGISTRY_MIRROR "Docker registry mirror URL (e.g. https://mirror.example.com)"
}

module_docker_install() {
  print_info "Installing Docker via get.docker.com..."
  exec_script_root <<'SH'
set -eu
tmp="$(mktemp)"
curl -fsSL https://get.docker.com -o "$tmp"
sudo sh "$tmp"
rm -f "$tmp"
SH
  print_success "Docker installation completed"
}

module_docker_configure_registry() {
  print_info "Configuring Docker registry mirror..."
  exec_script_root "$SETUP_DOCKER_REGISTRY_MIRROR" <<'SH'
set -eu
mirror=$1
sudo mkdir -p /etc/docker
printf '{\n  "registry-mirrors": ["%s"]\n}\n' "$mirror" | sudo tee /etc/docker/daemon.json >/dev/null
docker logout >/dev/null 2>&1 || true
sudo systemctl restart docker
SH
  print_success "Docker registry mirror configured"
}

module_docker_configure_user() {
  local target_user
  if [[ "${DEPLOY_TARGET:-local}" == "local" ]]; then
    target_user="${SUDO_USER:-${USER:-$(id -un)}}"
  else
    target_user="$REMOTE_USER"
  fi

  print_info "Configuring Docker permissions for user '$target_user'..."
  exec_script_root "$target_user" <<'SH'
set -eu
user=$1
sudo groupadd docker 2>/dev/null || true
sudo usermod -aG docker "$user"
SH
  print_success "Docker user permissions configured"
  print_info "Log out and back in for group membership to take effect"
}
