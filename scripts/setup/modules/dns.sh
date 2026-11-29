#!/usr/bin/env bash

set -euo pipefail

resolve_dns() {
  prompt_default SETUP_DNS_PRIMARY "Primary nameserver" "1.1.1.1"
  prompt_default SETUP_DNS_SECONDARY "Secondary nameserver" "8.8.8.8"
  validate_host SETUP_DNS_PRIMARY
  validate_host SETUP_DNS_SECONDARY
}

module_dns_install() {
  print_info "Installing and configuring resolvconf..."
  exec_script_root "$SETUP_DNS_PRIMARY" "$SETUP_DNS_SECONDARY" <<'SH'
set -eu
sudo apt-get install -y resolvconf
head=/etc/resolvconf/resolv.conf.d/head
printf 'nameserver %s\nnameserver %s\n' "$1" "$2" | sudo tee "$head" >/dev/null
sudo resolvconf -u
sudo service resolvconf restart
SH
  print_success "DNS configuration completed"
}
