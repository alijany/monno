#!/usr/bin/env bash

set -euo pipefail

# Build the SSH option array into the caller-declared `ssh_opts_result` array.
# BatchMode=yes is always set so a missing key or a password requirement fails
# fast instead of hanging on a prompt.
ssh_opts() {
  ssh_opts_result=(
    -p "${REMOTE_PORT:-22}"
    -o BatchMode=yes
    -o StrictHostKeyChecking=accept-new
    -o ConnectTimeout=10
  )
  if [[ -n "${SSH_IDENTITY:-}" ]]; then
    ssh_opts_result+=(-i "$SSH_IDENTITY")
  fi
}

# Execute one already-encoded command string on the remote target. The payload
# must already be POSIX-safe (see shell_quote in common.sh); this function never
# re-quotes or word-splits it. `--` stops REMOTE_USER@REMOTE_HOST from being
# read as an option.
ssh_exec() {
  local remote_cmd="$1"
  local -a ssh_opts_result
  ssh_opts
  ssh "${ssh_opts_result[@]}" -- "${REMOTE_USER}@${REMOTE_HOST}" "$remote_cmd"
}
