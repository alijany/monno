#!/usr/bin/env bash

set -euo pipefail

# Execution context. In non-interactive mode every choice below must come from
# the environment; nothing here defaults silently except safe scalars.
DEPLOY_TARGET="${DEPLOY_TARGET:-}"
REMOTE_HOST="${REMOTE_HOST:-}"
REMOTE_USER="${REMOTE_USER:-}"
REMOTE_PORT="${REMOTE_PORT:-}"
SSH_IDENTITY="${SSH_IDENTITY:-}"

# exec_cmd / exec_script live in lib/common.sh and are the only execution path.
# This file must not define its own.

_yn_mark() { [[ "${!1:-n}" == y ]] && printf '✓' || printf '○'; }

run_setup_wizard() {
  print_info "Server Setup Wizard"

  # Target first: a bare non-interactive run must fail naming DEPLOY_TARGET
  # before anything else is considered. Interactive default is local.
  if [[ -z "$DEPLOY_TARGET" ]]; then
    unset DEPLOY_TARGET
  fi
  prompt_enum DEPLOY_TARGET "Deployment target" "local" "local" "remote"

  prompt_required PROJECT_NAME "Project name (used for the Docker network and container prefixes)"
  validate_project_name "$PROJECT_NAME"
  export PROJECT_NAME

  if [[ "$DEPLOY_TARGET" == "remote" ]]; then
    [[ -z "$REMOTE_HOST" ]] && unset REMOTE_HOST
    [[ -z "$REMOTE_USER" ]] && unset REMOTE_USER
    [[ -z "$REMOTE_PORT" ]] && unset REMOTE_PORT
    prompt_required REMOTE_HOST "Remote host"
    prompt_required REMOTE_USER "Remote user"
    prompt_default  REMOTE_PORT "SSH port" "22"
    prompt_optional SSH_IDENTITY "SSH identity file (optional)"

    validate_host REMOTE_HOST
    validate_username "$REMOTE_USER"
    validate_port REMOTE_PORT
    if [[ -n "$SSH_IDENTITY" && ! -f "$SSH_IDENTITY" ]]; then
      print_error "SSH_IDENTITY '$SSH_IDENTITY' does not exist."
      exit 1
    fi

    print_info "Checking SSH reachability (read-only)..."
    if ! exec_cmd true; then
      print_error "Cannot reach ${REMOTE_USER}@${REMOTE_HOST}:${REMOTE_PORT} over SSH (BatchMode=yes)."
      exit 1
    fi
    print_success "SSH reachable"
  fi

  # --- Docker presence (read-only probe) ---
  local docker_present=n
  if target_has_cmd docker; then
    docker_present=y
    print_success "Docker present on $DEPLOY_TARGET"
  else
    print_info "Docker not found on $DEPLOY_TARGET"
  fi

  # --- Action selection ---
  prompt_yes_no SETUP_INSTALL_DNS "Configure DNS (resolvconf)?" "n"

  if [[ "$docker_present" == y ]]; then
    SETUP_INSTALL_DOCKER=n
  else
    prompt_yes_no SETUP_INSTALL_DOCKER "Install Docker?" "y"
  fi

  local docker_will_exist=n
  if [[ "$docker_present" == y || "$SETUP_INSTALL_DOCKER" == y ]]; then
    docker_will_exist=y
  fi

  if [[ "$docker_will_exist" == y ]]; then
    prompt_yes_no SETUP_CONFIGURE_DOCKER_REGISTRY "Configure Docker registry mirror?" "n"
    prompt_yes_no SETUP_CONFIGURE_DOCKER_USER "Configure Docker to run without sudo?" "y"
  else
    SETUP_CONFIGURE_DOCKER_REGISTRY=n
    SETUP_CONFIGURE_DOCKER_USER=n
  fi

  prompt_yes_no SETUP_INSTALL_TRAEFIK    "Install Traefik reverse proxy?" "y"
  prompt_yes_no SETUP_INSTALL_DRONE      "Install Drone CI/CD?" "n"
  prompt_yes_no SETUP_INSTALL_PORTAINER  "Install Portainer?" "n"
  prompt_yes_no SETUP_INSTALL_CLOUDFLARED "Install Cloudflare Tunnel (cloudflared)?" "n"
  prompt_yes_no SETUP_INSTALL_REDIS     "Install Redis?" "y"
  prompt_yes_no SETUP_INSTALL_RUSTFS    "Install RustFS (S3-compatible storage)?" "y"

  if [[ "$SETUP_INSTALL_CLOUDFLARED" == y ]]; then
    if ! is_interactive; then
      print_error "SETUP_INSTALL_CLOUDFLARED=y is not supported non-interactively: cloudflared needs browser authentication. Select 'n' for automation."
      exit 1
    fi
    if [[ "$DEPLOY_TARGET" == "remote" ]]; then
      print_error "cloudflared can only be installed on a local target (browser authentication)."
      exit 1
    fi
  fi

  # --- Resolve per-module configuration (prompts + validation only; no target
  #     mutation). A missing non-interactive override fails here, before the
  #     summary and before anything is changed. ---
  [[ "$SETUP_INSTALL_DNS" == y ]] && resolve_dns
  [[ "$SETUP_CONFIGURE_DOCKER_REGISTRY" == y ]] && resolve_docker_registry
  [[ "$SETUP_INSTALL_TRAEFIK" == y ]] && resolve_traefik
  [[ "$SETUP_INSTALL_DRONE" == y ]] && resolve_drone
  [[ "$SETUP_INSTALL_PORTAINER" == y ]] && resolve_portainer
  [[ "$SETUP_INSTALL_REDIS" == y ]] && resolve_redis
  [[ "$SETUP_INSTALL_RUSTFS" == y ]] && resolve_rustfs

  # --- Root preflight (read-only). Non-interactive runs must have passwordless
  #     sudo for the modules that need it; interactive runs may be prompted. ---
  local needs_root=n
  if [[ "$SETUP_INSTALL_DNS" == y || "$SETUP_INSTALL_DOCKER" == y \
     || "$SETUP_CONFIGURE_DOCKER_REGISTRY" == y || "$SETUP_CONFIGURE_DOCKER_USER" == y \
     || "$SETUP_INSTALL_TRAEFIK" == y ]]; then
    needs_root=y
  fi
  if [[ "$needs_root" == y ]] && ! is_interactive; then
    if ! exec_script <<'SH'
sudo -n true 2>/dev/null
SH
    then
      print_error "Passwordless sudo (sudo -n true) is required on $DEPLOY_TARGET for the selected modules."
      exit 1
    fi
  fi

  # --- Summary ---
  echo
  echo "========================================"
  echo "  Installation Summary"
  echo "========================================"
  echo "Project: $PROJECT_NAME"
  echo "Target:  $DEPLOY_TARGET"
  [[ "$DEPLOY_TARGET" == "remote" ]] && echo "Remote:  ${REMOTE_USER}@${REMOTE_HOST}:${REMOTE_PORT}"
  echo "----------------------------------------"
  echo "$(_yn_mark SETUP_INSTALL_DNS) DNS Configuration"
  echo "$(_yn_mark SETUP_INSTALL_DOCKER) Docker Installation"
  echo "$(_yn_mark SETUP_CONFIGURE_DOCKER_REGISTRY) Docker Registry Mirror"
  echo "$(_yn_mark SETUP_CONFIGURE_DOCKER_USER) Docker User Permissions"
  echo "$(_yn_mark SETUP_INSTALL_TRAEFIK) Traefik Reverse Proxy"
  echo "$(_yn_mark SETUP_INSTALL_DRONE) Drone CI/CD"
  echo "$(_yn_mark SETUP_INSTALL_PORTAINER) Portainer"
  echo "$(_yn_mark SETUP_INSTALL_CLOUDFLARED) Cloudflare Tunnel"
  echo "$(_yn_mark SETUP_INSTALL_REDIS) Redis"
  echo "$(_yn_mark SETUP_INSTALL_RUSTFS) RustFS"
  echo "----------------------------------------"
  echo "First-seen SSH host keys may be added to your local known_hosts"
  echo "(StrictHostKeyChecking=accept-new). Generated secrets are written to"
  echo "deploy/.secrets.generated.env (mode 0600, git-ignored)."
  echo "========================================"

  confirm_or_exit "Proceed with installation? (y/n): "

  # --- Execution (everything below mutates the target) ---
  if [[ "$needs_root" == y ]]; then
    print_info "Updating package index on $DEPLOY_TARGET..."
    exec_script_root <<'SH'
sudo apt-get update -y
SH
  fi

  [[ "$SETUP_INSTALL_DNS" == y ]] && module_dns_install
  [[ "$SETUP_INSTALL_DOCKER" == y ]] && module_docker_install

  if ! target_has_cmd docker; then
    print_error "Docker is not available on $DEPLOY_TARGET. Cannot continue with Docker-dependent steps."
    exit 1
  fi

  [[ "$SETUP_CONFIGURE_DOCKER_REGISTRY" == y ]] && module_docker_configure_registry
  [[ "$SETUP_CONFIGURE_DOCKER_USER" == y ]] && module_docker_configure_user
  # Traefik first: it owns the traefik-public network and must front the
  # services below when they are exposed via a subdomain.
  [[ "$SETUP_INSTALL_TRAEFIK" == y ]] && module_traefik_install
  [[ "$SETUP_INSTALL_DRONE" == y ]] && module_drone_install
  [[ "$SETUP_INSTALL_PORTAINER" == y ]] && module_portainer_install
  [[ "$SETUP_INSTALL_CLOUDFLARED" == y ]] && module_cloudflared_install
  [[ "$SETUP_INSTALL_REDIS" == y ]] && module_redis_install
  [[ "$SETUP_INSTALL_RUSTFS" == y ]] && module_rustfs_install

  print_success "Server setup completed on $DEPLOY_TARGET"
  [[ "$DEPLOY_TARGET" == "remote" ]] && print_info "Remote server: ${REMOTE_USER}@${REMOTE_HOST}"
  return 0
}
