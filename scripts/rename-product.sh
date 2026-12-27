#!/usr/bin/env bash
# Usage: scripts/rename-product.sh OldName NewName
# Renames the PRODUCT name in app code, components, lib and docs. Does NOT touch supabase/migrations (history),
# lib/erpcrypto.ts (changing it would break saved ERP credentials), package-lock.json or .git.
set -euo pipefail
old="${1:?old name}"; new="${2:?new name}"
cd "$(dirname "$0")/.."
files=$(grep -rIl --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=.git --exclude-dir=migrations \
  --exclude=package-lock.json --exclude=tsconfig.tsbuildinfo --exclude=erpcrypto.ts --exclude=rename-product.sh -e "$old" . || true)
for f in $files; do sed -i "s/$old/$new/g" "$f"; done
echo "Renamed in $(echo "$files" | wc -w) files. Review with git diff, then build and deploy."
