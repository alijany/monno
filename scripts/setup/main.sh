#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=./lib/common.sh
source "$SCRIPT_DIR/lib/common.sh"
# shellcheck source=./lib/ssh.sh
source "$SCRIPT_DIR/lib/ssh.sh"
# shellcheck source=./modules/dns.sh
source "$SCRIPT_DIR/modules/dns.sh"
# shellcheck source=./modules/docker.sh
source "$SCRIPT_DIR/modules/docker.sh"
# shellcheck source=./modules/drone.sh
source "$SCRIPT_DIR/modules/drone.sh"
# shellcheck source=./modules/portainer.sh
source "$SCRIPT_DIR/modules/portainer.sh"
# shellcheck source=./modules/traefik.sh
source "$SCRIPT_DIR/modules/traefik.sh"
# shellcheck source=./modules/cloudflared.sh
source "$SCRIPT_DIR/modules/cloudflared.sh"
# shellcheck source=./modules/redis.sh
source "$SCRIPT_DIR/modules/redis.sh"
# shellcheck source=./modules/rustfs.sh
source "$SCRIPT_DIR/modules/rustfs.sh"
# shellcheck source=./commands/setup.sh
source "$SCRIPT_DIR/commands/setup.sh"

show_help() {
  cat <<'EOF'
Setup Toolkit

Usage:
  ./scripts/setup/main.sh [command] [options]

Commands:
  setup      Server setup wizard (local or remote)
  help       Show this help

Options (setup):
  --yes      Skip the final confirmation prompt (same as SETUP_ASSUME_YES=1).
             Does not select any value; every choice must still be provided
             interactively or via SETUP_* environment variables.

Non-interactive use:
  With stdin closed, no value is read from the terminal. Provide DEPLOY_TARGET,
  PROJECT_NAME, the SETUP_INSTALL_* / SETUP_CONFIGURE_* action flags, and every
  conditional SETUP_* variable for the modules you select. A missing required
  variable exits non-zero naming that exact variable. See
  scripts/setup/README.md for the full contract.

Setup Wizard:
  Interactive wizard that guides you through setting up a server.
  Choose to deploy locally or to a remote server via SSH.

  Components available for installation:
  - DNS (resolvconf with custom nameservers)
  - Docker (with optional registry mirror and user permissions)
  - Drone CI/CD (GitHub OAuth-integrated)
  - Portainer (Docker management UI)
  - Traefik (reverse proxy with Let's Encrypt SSL)
  - Cloudflare Tunnel (cloudflared - local only)
  - Redis (in-memory data store)
  - RustFS (S3-compatible object storage)

  The wizard will:
  1. Ask if you want to deploy locally or remotely
  2. If remote, collect SSH connection details
  3. Prompt for which components to install
  4. Show a summary for confirmation
  5. Execute the installation

Examples:
  ./scripts/setup/main.sh setup
  ./scripts/setup/main.sh help

Remote Deployment:
  When selecting remote deployment, you'll need:
  - Remote host (IP or hostname)
  - SSH username
  - SSH port (default: 22)
  - Optional: SSH identity file path

  All prompts happen locally, but commands execute on the remote server.
EOF
}


main() {
  local command="${1:-setup}"
  shift || true

  case "$command" in
    setup)
      local arg
      for arg in "$@"; do
        case "$arg" in
          --yes)
            export SETUP_ASSUME_YES=1
            ;;
          *)
            print_error "Unknown setup option: $arg"
            show_help
            exit 1
            ;;
        esac
      done
      run_setup_wizard
      ;;
    help|-h|--help)
      show_help
      ;;
    *)
      print_error "Unknown command: $command"
      show_help
      exit 1
      ;;
  esac
}

main "$@"
