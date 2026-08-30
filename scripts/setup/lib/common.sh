#!/usr/bin/env bash

set -euo pipefail

COMMON_LIB_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# scripts/setup/lib -> repo root
REPO_ROOT="$(cd "$COMMON_LIB_DIR/../../.." && pwd)"

# Secure hand-off file for credentials generated during provisioning. It is
# never Drone's production .env: the operator copies values from here through
# the existing operational secret path. SETUP_SECRETS_FILE overrides the path
# for tests.
SECRETS_FILE="${SETUP_SECRETS_FILE:-$REPO_ROOT/deploy/.secrets.generated.env}"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Diagnostics go to stderr so they never contaminate a `var="$(...)"` capture
# and stay visible when stdout is redirected.
print_success() { printf "%b\n" "${GREEN}✓ $1${NC}"; }
print_error() { printf "%b\n" "${RED}✗ $1${NC}" >&2; }
print_info() { printf "%b\n" "${BLUE}ℹ $1${NC}" >&2; }
print_warning() { printf "%b\n" "${YELLOW}⚠ $1${NC}" >&2; }

# True when a human can answer a prompt. Every helper below refuses to call
# `read` when this is false.
is_interactive() { [[ -t 0 ]]; }

require_cmd() {
  local cmd="$1"
  if ! command -v "$cmd" >/dev/null 2>&1; then
    print_error "Required command not found: $cmd"
    exit 1
  fi
}

# ---------------------------------------------------------------------------
# Shell-safe execution primitives
#
# `exec_cmd` and `exec_script` are the only public ways to run a command on the
# target. Neither interpolates data into a shell string. Building a command by
# string evaluation, and the escape hatch `exec_cmd bash -c "... $data ..."`,
# are forbidden anywhere in this tree.
# ---------------------------------------------------------------------------

# POSIX single-quote every argument and join with spaces. The result re-parses
# in any POSIX shell to exactly the original argument vector, so it is safe to
# hand to a remote login shell as one command string. Embedded single quotes
# are closed, escaped as '\'', and reopened.
shell_quote() {
  local out='' arg
  for arg in "$@"; do
    out+=" '"
    out+=${arg//\'/\'\\\'\'}
    out+="'"
  done
  printf '%s' "${out# }"
}

# Run one command with its arguments and NO shell interpretation.
#   local  -> exec the argv directly
#   remote -> POSIX-quote the argv into one payload for the login shell
# Redirections and pipelines are not possible here by design; use exec_script.
exec_cmd() {
  if [[ "${DEPLOY_TARGET:-local}" == "local" ]]; then
    "$@"
  else
    ssh_exec "$(shell_quote "$@")" </dev/null
  fi
}

# Run a FIXED script with data exposed positionally as $1, $2, ... . The script
# body arrives on this function's stdin (a quoted heredoc) and is never built
# from data. Pipelines and redirections are fine inside the body; data still
# only ever arrives as positional parameters.
#   exec_script "$arg1" "$arg2" <<'SH'
#   printf '%s\n' "$1" > /some/file
#   SH
exec_script() {
  local script
  script="$(cat)"
  if [[ "${DEPLOY_TARGET:-local}" == "local" ]]; then
    printf '%s' "$script" | bash -s -- "$@"
  else
    printf '%s' "$script" | ssh_exec "bash -s -- $(shell_quote "$@")"
  fi
}

# Like exec_script, but the body may call `sudo`. In non-interactive mode that
# resolves to `sudo -n` so a password requirement fails immediately instead of
# hanging on a prompt. Body data is still $1..$N.
exec_script_root() {
  local mode="interactive"
  if ! is_interactive; then
    mode="batch"
  fi
  {
    # Literal $1/$@ on purpose: this prelude runs on the target, not here.
    # shellcheck disable=SC2016
    printf '%s\n' 'if [ "$1" = batch ]; then sudo() { command sudo -n "$@"; }; fi; shift'
    cat
  } | exec_script "$mode" "$@"
}

# ---------------------------------------------------------------------------
# Prompt / environment contract
#
# Every helper takes the environment variable NAME first and writes its result
# back into that variable. Presence is tested with `[[ -v NAME ]]`, so an
# explicitly empty optional override is distinct from a missing one. When stdin
# is not a TTY no helper calls `read`: a missing required value exits non-zero
# naming the exact variable; only safe scalar defaults are applied silently.
# ---------------------------------------------------------------------------

# Required free-form string.
prompt_required() {
  local name="$1" message="$2" value
  if [[ -v $name ]]; then
    if [[ -z "${!name}" ]]; then
      print_error "$name is set but empty; provide a non-empty value."
      exit 1
    fi
    return 0
  fi
  if ! is_interactive; then
    print_error "Missing required setting: $name"
    exit 1
  fi
  while true; do
    read -r -p "$message: " value
    if [[ -n "$value" ]]; then
      printf -v "$name" '%s' "$value"
      return 0
    fi
    print_warning "A value is required."
  done
}

# Optional free-form string. Non-interactive + unset resolves to empty.
prompt_optional() {
  local name="$1" message="$2" value
  if [[ -v $name ]]; then
    return 0
  fi
  if ! is_interactive; then
    printf -v "$name" '%s' ''
    return 0
  fi
  read -r -p "$message: " value
  printf -v "$name" '%s' "$value"
}

# String with a safe scalar default that may be applied without an override.
prompt_default() {
  local name="$1" message="$2" default_value="$3" value
  if [[ -v $name ]]; then
    return 0
  fi
  if ! is_interactive; then
    printf -v "$name" '%s' "$default_value"
    return 0
  fi
  read -r -p "$message [default: $default_value]: " value
  printf -v "$name" '%s' "${value:-$default_value}"
}

# Required secret; interactive input is hidden.
prompt_secret() {
  local name="$1" message="$2" value
  if [[ -v $name ]]; then
    if [[ -z "${!name}" ]]; then
      print_error "$name is set but empty; provide a non-empty value."
      exit 1
    fi
    return 0
  fi
  if ! is_interactive; then
    print_error "Missing required secret: $name"
    exit 1
  fi
  read -r -s -p "$message: " value
  printf '\n' >&2
  if [[ -z "$value" ]]; then
    print_error "A value is required."
    exit 1
  fi
  printf -v "$name" '%s' "$value"
}

# Optional secret; interactive input is hidden. Non-interactive + unset (and an
# empty interactive answer) resolve to empty so the caller can generate one.
prompt_secret_optional() {
  local name="$1" message="$2" value
  if [[ -v $name ]]; then
    return 0
  fi
  if ! is_interactive; then
    printf -v "$name" '%s' ''
    return 0
  fi
  read -r -s -p "$message (press enter to generate): " value
  printf '\n' >&2
  printf -v "$name" '%s' "$value"
}

# Strict y/n choice. Never defaults in non-interactive mode: action, target,
# exposure, redirect, dashboard, and recreate choices must be explicit.
prompt_yes_no() {
  local name="$1" message="$2" default_value="${3:-}" value
  if [[ -v $name ]]; then
    case "${!name}" in
      y|n) return 0 ;;
      *) print_error "$name must be 'y' or 'n' (got: '${!name}')."; exit 1 ;;
    esac
  fi
  if ! is_interactive; then
    print_error "Missing required choice: $name (must be 'y' or 'n')"
    exit 1
  fi
  while true; do
    if [[ -n "$default_value" ]]; then
      read -r -p "$message (y/n) [default: $default_value]: " value
      value="${value:-$default_value}"
    else
      read -r -p "$message (y/n): " value
    fi
    case "$value" in
      y|n) printf -v "$name" '%s' "$value"; return 0 ;;
      *) print_warning "Please answer 'y' or 'n'." ;;
    esac
  done
}

_enum_contains() {
  local needle="$1"; shift
  local item
  for item in "$@"; do
    [[ "$item" == "$needle" ]] && return 0
  done
  return 1
}

# Enum choice. Signature: prompt_enum NAME "message" DEFAULT val1 val2 ...
# DEFAULT may be "" to force an explicit interactive choice. Values outside the
# documented set are rejected. Never defaults in non-interactive mode.
prompt_enum() {
  local name="$1" message="$2" default_value="$3"; shift 3
  local -a allowed=("$@")
  local joined value
  joined="$(IFS='|'; printf '%s' "${allowed[*]}")"
  if [[ -v $name ]]; then
    if _enum_contains "${!name}" "${allowed[@]}"; then
      return 0
    fi
    print_error "$name must be one of: $joined (got: '${!name}')."
    exit 1
  fi
  if ! is_interactive; then
    print_error "Missing required choice: $name (one of: $joined)"
    exit 1
  fi
  while true; do
    if [[ -n "$default_value" ]]; then
      read -r -p "$message ($joined) [default: $default_value]: " value
      value="${value:-$default_value}"
    else
      read -r -p "$message ($joined): " value
    fi
    if _enum_contains "$value" "${allowed[@]}"; then
      printf -v "$name" '%s' "$value"
      return 0
    fi
    print_warning "Please choose one of: $joined"
  done
}

# Only suppresses the final confirmation; it never selects a value.
confirm_or_exit() {
  local prompt="${1:-Proceed? (y/n): }"
  if [[ "${SETUP_ASSUME_YES:-}" == "1" ]]; then
    print_info "Proceeding without confirmation (SETUP_ASSUME_YES=1)."
    return 0
  fi
  if ! is_interactive; then
    print_error "Confirmation required but stdin is not a TTY. Pass --yes or set SETUP_ASSUME_YES=1."
    exit 1
  fi
  local confirm
  read -r -p "$prompt" confirm
  if [[ "$confirm" != "y" ]]; then
    print_warning "Operation cancelled by user"
    exit 0
  fi
}

# ---------------------------------------------------------------------------
# Target-data validation (runs before any command touches the target)
# ---------------------------------------------------------------------------

validate_project_name() {
  local value="$1"
  # Valid for Compose `-p`, Docker image prefixes, container names, and networks.
  if [[ ! "$value" =~ ^[a-z0-9][a-z0-9_-]*$ ]]; then
    print_error "PROJECT_NAME '$value' is invalid; expected ^[a-z0-9][a-z0-9_-]*$ (lowercase)."
    exit 1
  fi
}

validate_username() {
  local value="$1"
  # Unix-style username: leading lowercase letter or underscore, then
  # lowercase / digit / underscore / hyphen, optional trailing '$'.
  if [[ ! "$value" =~ ^[a-z_][a-z0-9_-]*\$?$ ]]; then
    print_error "REMOTE_USER '$value' is not a valid Unix username."
    exit 1
  fi
}

# DNS hostname or IPv4/IPv6 literal. Rejecting a leading '-' also stops a
# combined SSH target being parsed as an option.
_is_valid_host() {
  local value="$1"
  [[ -n "$value" && "$value" != -* && ! "$value" =~ [^A-Za-z0-9.:_-] ]]
}

validate_host() {
  local name="$1" value="${!1}"
  if ! _is_valid_host "$value"; then
    print_error "$name '$value' is not a valid hostname or IP address."
    exit 1
  fi
}

# One host or a comma/space-separated list of them; every entry must be a valid
# host and the list must be non-empty.
validate_host_list() {
  local name="$1" value="${!1}" host found=0
  for host in ${value//,/ }; do
    found=1
    if ! _is_valid_host "$host"; then
      print_error "$name entry '$host' is not a valid hostname or IP address."
      exit 1
    fi
  done
  if (( ! found )); then
    print_error "$name '$value' contains no hostnames."
    exit 1
  fi
}

validate_port() {
  local name="$1" value="${!1}"
  if [[ ! "$value" =~ ^[0-9]+$ ]] || (( value < 1 || value > 65535 )); then
    print_error "$name '$value' is not a valid port (1-65535)."
    exit 1
  fi
}

validate_email() {
  local name="$1" value="${!1}"
  if [[ ! "$value" =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]]; then
    print_error "$name '$value' is not a valid email address."
    exit 1
  fi
}

# ---------------------------------------------------------------------------
# Generated-secret hand-off
# ---------------------------------------------------------------------------

# Upsert KEY=VALUE into deploy/.secrets.generated.env (mode 0600): replace an
# existing key in place, append a new key once, never duplicate. The value is
# never printed.
persist_secret() {
  local key="$1" value="$2"
  mkdir -p "$(dirname "$SECRETS_FILE")"
  if [[ ! -f "$SECRETS_FILE" ]]; then
    ( umask 077; : > "$SECRETS_FILE" )
  fi
  chmod 600 "$SECRETS_FILE"
  local tmp
  tmp="$(mktemp "${SECRETS_FILE}.XXXXXX")"
  chmod 600 "$tmp"
  local replaced=0 line
  if [[ -s "$SECRETS_FILE" ]]; then
    while IFS= read -r line || [[ -n "$line" ]]; do
      if [[ "$line" == "${key}="* ]]; then
        printf '%s=%s\n' "$key" "$value"
        replaced=1
      else
        printf '%s\n' "$line"
      fi
    done < "$SECRETS_FILE" > "$tmp"
  fi
  if [[ "$replaced" -eq 0 ]]; then
    printf '%s=%s\n' "$key" "$value" >> "$tmp"
  fi
  mv "$tmp" "$SECRETS_FILE"
  chmod 600 "$SECRETS_FILE"
  print_warning "Wrote $key to $SECRETS_FILE (mode 0600, git-ignored). Copy it to the operator secret path."
}

# ---------------------------------------------------------------------------
# Docker / Traefik helpers
# ---------------------------------------------------------------------------

# Ensure the shared traefik-public network exists (idempotent). Services attach
# to it so Traefik's docker provider can route to them.
ensure_traefik_network() {
  exec_script <<'SH'
if ! docker network ls --format '{{.Name}}' | grep -Fxq -- 'traefik-public'; then
  docker network create traefik-public >/dev/null
fi
SH
}

# Ensure the project network exists (idempotent).
ensure_project_network() {
  exec_script "$PROJECT_NAME" <<'SH'
if ! docker network ls --format '{{.Name}}' | grep -Fxq -- "$1"; then
  docker network create "$1" >/dev/null
fi
SH
}

# Populate TRAEFIK_LABEL_ARGS with the `--label k=v` argv that exposes a
# container through Traefik on <domain>:<port> with Let's Encrypt TLS.
# `domain` is one host or a comma/space-separated list; each becomes a
# Host(`…`) matcher OR-joined into the router rule. A single host yields
# exactly `Host(`domain`)`, byte-for-byte identical to the earlier form.
traefik_label_args() {
  local name="$1" domain="$2" port="$3"
  local rule="" host
  for host in ${domain//,/ }; do
    [[ -z "$host" ]] && continue
    if [[ -n "$rule" ]]; then
      rule+=" || Host(\`${host}\`)"
    else
      rule="Host(\`${host}\`)"
    fi
  done
  # Consumed by the module docker-run arrays as "${TRAEFIK_LABEL_ARGS[@]}".
  # shellcheck disable=SC2034
  TRAEFIK_LABEL_ARGS=(
    --label 'traefik.enable=true'
    --label "traefik.http.routers.${name}.rule=${rule}"
    --label "traefik.http.routers.${name}.entrypoints=websecure"
    --label "traefik.http.routers.${name}.tls.certresolver=letsencrypt"
    --label "traefik.http.services.${name}.loadbalancer.server.port=${port}"
  )
}

container_exists() {
  local name="$1"
  exec_script "$name" <<'SH'
docker ps -a --format '{{.Names}}' | grep -Fxq -- "$1"
SH
}

target_has_cmd() {
  local cmd="$1"
  exec_script "$cmd" <<'SH'
command -v "$1" >/dev/null 2>&1
SH
}
