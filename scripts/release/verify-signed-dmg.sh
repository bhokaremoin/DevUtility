#!/bin/bash
# Checks that a release DMG opens on any Mac without a Gatekeeper warning, and that the app in it
# still finds the data of earlier installs.
# Usage: verify-signed-dmg.sh <path to DMG>
set -euo pipefail

DMG_PATH="${1:?path to the release DMG}"
MOUNT_POINT="$(mktemp -d)"
APP_PATH="$MOUNT_POINT/DevUtility.app"

fail() {
  echo "Error: $1" >&2
  exit 1
}

unmount_dmg() {
  hdiutil detach "$MOUNT_POINT" -quiet || true
  rmdir "$MOUNT_POINT" || true
}

hdiutil attach "$DMG_PATH" -mountpoint "$MOUNT_POINT" -nobrowse -readonly -quiet
trap unmount_dmg EXIT

codesign --verify --deep --strict "$APP_PATH" || fail "the app's signature is missing or broken"

SIGNATURE="$(codesign --display --verbose=2 "$APP_PATH" 2>&1)"
grep -q "^Authority=Developer ID Application: " <<< "$SIGNATURE" || fail "the app is not signed with a Developer ID certificate"
grep -q "flags=.*runtime" <<< "$SIGNATURE" || fail "the app is signed without the hardened runtime"

# A sandboxed app reads its data from ~/Library/Containers instead of ~/Library/Application Support,
# so an upgrade would look like it deleted the user's snippets and clipboard history.
ENTITLEMENTS="$(codesign --display --entitlements - --xml "$APP_PATH" 2>/dev/null)"
if grep -q "com.apple.security.app-sandbox" <<< "$ENTITLEMENTS"; then
  fail "the app is sandboxed, which would hide existing users' data"
fi

spctl --assess --type execute --verbose "$APP_PATH" || fail "Gatekeeper rejects the app"
xcrun stapler validate "$DMG_PATH" || fail "the DMG has no notarization ticket attached"
spctl --assess --type open --context context:primary-signature --verbose "$DMG_PATH" || fail "Gatekeeper rejects the DMG"

echo "$DMG_PATH is signed, notarized and accepted by Gatekeeper"
