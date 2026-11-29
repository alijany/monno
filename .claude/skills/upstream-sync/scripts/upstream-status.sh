#!/usr/bin/env bash
# Report how a derived project relates to its boilerplate: which module branches
# it has adopted, how far behind it is, and which project-only changes touch
# files the boilerplate also owns. Read-only apart from `git fetch`.
#
# Usage: upstream-status.sh [--no-fetch] [remote]      (remote defaults to "boilerplate")
set -euo pipefail

fetch=1
if [[ "${1:-}" == "--no-fetch" ]]; then
  fetch=0
  shift
fi
remote="${1:-boilerplate}"

if ! git remote get-url "$remote" >/dev/null 2>&1; then
  echo "No '$remote' remote. Either this checkout is the boilerplate itself, or the" >&2
  echo "project has not wired it: git remote add $remote <boilerplate-url>" >&2
  exit 2
fi

if [[ $fetch -eq 1 ]]; then
  git fetch --quiet --prune "$remote"
fi

main="$remote/main"
if ! git rev-parse --verify --quiet "$main" >/dev/null; then
  echo "Remote '$remote' has no main branch." >&2
  exit 2
fi

echo "## Core"
echo "$main: behind $(git rev-list --count "HEAD..$main"), base $(git merge-base HEAD "$main" | cut -c1-7)"

echo
echo "## Module branches"
echo "adopted = HEAD already contains commits that exist only on that module branch"
adopted=("$main")
while read -r branch; do
  unique=$(git rev-list --count "$main..$branch")
  missing=$(git rev-list --count "$branch" "^$main" ^HEAD)
  if [[ $unique -eq 0 ]]; then
    state="empty"
  elif [[ $missing -lt $unique ]]; then
    state="adopted"
    adopted+=("$branch")
  else
    state="not adopted"
  fi
  printf '%-40s %-12s behind %-4s last commit %s\n' \
    "$branch" "$state" "$missing" "$(git log -1 --format=%ad --date=short "$branch")"
done < <(git for-each-ref --format='%(refname:short)' "refs/remotes/$remote/main-*")

# Project-only history: everything on HEAD that no boilerplate branch contains.
project_only=(HEAD --not "--remotes=$remote")

echo
echo "## Project-only commits: $(git rev-list --count "${project_only[@]}")"

# Paths those commits touched that still exist; work the project later removed is not drift.
touched=$(comm -12 \
  <(git log --name-only --format= "${project_only[@]}" | grep . | sort -u || true) \
  <(git ls-tree -r --name-only HEAD | sort -u))

# A path is boilerplate-owned when main or an adopted module branch tracks it.
owned=$(for ref in "${adopted[@]}"; do git ls-tree -r --name-only "$ref"; done | sort -u)

shared=$(comm -12 <(echo "$touched") <(echo "$owned") || true)
added=$(comm -23 <(echo "$touched") <(echo "$owned") || true)

count() { if [[ -z "$1" ]]; then echo 0; else echo "$1" | wc -l | tr -d ' '; fi; }

echo
echo "## Boilerplate-owned files changed by the project: $(count "$shared")"
echo "Each is either a fix or improvement the boilerplate is missing, or a deliberate"
echo "project customization. Review with: git diff $main...HEAD -- <path>"
echo "$shared"

echo
echo "## Files the project added, by directory: $(count "$added")"
echo "Look for directories with no product noun in their name or contents."
if [[ -n "$added" ]]; then
  echo "$added" | awk -F/ '{
    depth = (NF - 1 < 5) ? NF - 1 : 5
    dir = (depth == 0) ? "." : $1
    for (i = 2; i <= depth; i++) dir = dir "/" $i
    n[dir]++
  } END { for (d in n) printf "%5d  %s\n", n[d], d }' | sort -k2
fi
