#!/usr/bin/env bash
set -euo pipefail

if (( $# < 2 || $# > 3 )); then
  printf 'Usage: bash verify.sh OUTPUT_DIR /absolute/path/to/node [QA_URL]\n' >&2
  exit 2
fi

bundle=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
repo=$(git -C "$bundle" rev-parse --show-toplevel)
base=589b632ee2de36de772a72ce31e38a1010d3abf5
patch="$bundle/node24-test-fix.diff"
node_bin=$2
if [[ "$node_bin" != /* || ! -x "$node_bin" ]]; then
  printf 'Supply an absolute path to an executable Node binary.\n' >&2
  exit 2
fi

export PATH="$(dirname -- "$node_bin"):$PATH"
if [[ "$(command -v node)" != "$node_bin" ]]; then
  printf 'The selected executable must be named node.\n' >&2
  exit 2
fi
unset NODE_OPTIONS NODE_TEST_CONTEXT FORCE_COLOR
export NO_COLOR=1 npm_config_offline=true npm_config_update_notifier=false

phases=(before after)
if (( $# == 3 )); then
  phase=$(node -e '
    const value = new URL(process.argv[1]).searchParams.get("node24TestFix");
    process.stdout.write(value === "0" ? "before" : "after");
  ' "$3")
  phases=("$phase")
fi

mkdir -p -- "$1"
output=$(cd -- "$1" && pwd)
scratch=$(mktemp -d)
cleanup() {
  for phase in "${phases[@]}"; do
    if [[ -f "$scratch/$phase/.git" ]]; then
      git -C "$repo" worktree remove --force "$scratch/$phase"
    fi
  done
  rmdir -- "$scratch"
}
trap cleanup EXIT

{
  printf 'base %s\n' "$base"
  printf 'node %s\n' "$(node --version)"
  printf 'npm %s\n' "$(npm --version)"
  printf 'files %s\n' "$(git -C "$repo" ls-tree -r --name-only "$base" tests | awk '/^tests\/[^/]+\.mjs$/ {n++} END {print n}')"
} > "$output/environment.txt"

status=0
for phase in "${phases[@]}"; do
  tree="$scratch/$phase"
  git -C "$repo" worktree add --quiet --detach --no-checkout "$tree" "$base"
  git -C "$tree" read-tree "$base"
  if [[ "$phase" == after ]]; then
    git -C "$tree" apply --cached --check "$patch"
    git -C "$tree" apply --cached "$patch"
  fi
  git -C "$tree" checkout-index --all

  command=(npm test)
  if [[ "${TRACE_NETWORK:-0}" == 1 ]]; then
    command=(strace -f -qq -e trace=connect,sendto,sendmsg,sendmmsg -o "$output/$phase.network" "${command[@]}")
  fi
  status=0
  (cd -- "$tree" && "${command[@]}") > "$output/$phase.log" 2>&1 || status=$?
  printf '%s\n' "$status" > "$output/$phase.exit"
  printf '%s exit=%s\n' "$phase" "$status"
  awk '/^(ℹ|#) (tests|suites|pass|fail|cancelled|skipped|todo|duration_ms) / {print}' "$output/$phase.log"

  git -C "$repo" worktree remove --force "$tree"
done
exit "$status"
