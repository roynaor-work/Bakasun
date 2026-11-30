#!/usr/bin/env bash
set -euo pipefail
bundle_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
target_dir="${1:?Pass an absolute path to a clean copy of the pinned main commit}"
base=6806a715a5507a62b6e07193e89c91b2519187be
{ test -d "$target_dir/.git" || test -f "$target_dir/.git"; } || { echo 'Expected a separate clean Git checkout' >&2; exit 2; }
test "$(cd "$target_dir" && pwd)" != "$(cd "$bundle_dir/../../../.." && pwd)" || { echo 'Use a separate clean copy' >&2; exit 2; }
test -z "$(git -C "$target_dir" status --porcelain)" || { echo 'Target has local changes' >&2; exit 2; }
if test "${2:-}" = '--source-copy'; then
 test -f "$target_dir/.git/kids-patch-base" && test "$(cat "$target_dir/.git/kids-patch-base")" = "$base" || { echo 'Source copy has no pinned provenance' >&2; exit 2; }
else
 test "$(git -C "$target_dir" rev-parse HEAD)" = "$base" || { echo 'Target commit differs from pinned main' >&2; exit 2; }
fi
for patch_file in "$bundle_dir"/patches/*.patch; do
 git -C "$target_dir" apply --check "$patch_file"
 git -C "$target_dir" apply "$patch_file"
done
echo "Applied review patches to $target_dir"
