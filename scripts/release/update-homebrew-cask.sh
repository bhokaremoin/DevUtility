#!/bin/bash
# Points the Homebrew cask at a released DMG: sets its version and the DMG's checksum.
# Usage: update-homebrew-cask.sh <version> <path to DMG> <path to devutility.rb>
set -euo pipefail

VERSION="${1:?version, e.g. 1.1.0}"
DMG_PATH="${2:?path to the release DMG}"
CASK_PATH="${3:?path to the cask file}"

if ! [[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "Error: version must look like 1.2.3, got '$VERSION'" >&2
  exit 1
fi

DMG_SHA256="$(shasum -a 256 "$DMG_PATH" | cut -d' ' -f1)"

sed -i '' -E \
  -e "s/^  version \"[^\"]*\"/  version \"$VERSION\"/" \
  -e "s/^  sha256 \"[^\"]*\"/  sha256 \"$DMG_SHA256\"/" \
  "$CASK_PATH"

# If the cask's layout ever changes, the substitutions above match nothing; fail loudly
# instead of publishing a cask that still points at the old release.
grep -q "^  version \"$VERSION\"$" "$CASK_PATH" || { echo "Error: version line not updated in $CASK_PATH" >&2; exit 1; }
grep -q "^  sha256 \"$DMG_SHA256\"$" "$CASK_PATH" || { echo "Error: sha256 line not updated in $CASK_PATH" >&2; exit 1; }

echo "Cask now points at DevUtility $VERSION (sha256 $DMG_SHA256)"
