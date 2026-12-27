#!/bin/bash
# Signs the DMG, has Apple notarize it and attaches the resulting ticket.
# Usage: notarize-dmg.sh <path to DMG>
# Env: SIGNING_IDENTITY, NOTARY_KEY_PATH (.p8 file), NOTARY_KEY_ID, NOTARY_ISSUER_ID
set -euo pipefail

DMG_PATH="${1:?path to the release DMG}"
: "${SIGNING_IDENTITY:?is not set}"
: "${NOTARY_KEY_PATH:?is not set}"
: "${NOTARY_KEY_ID:?is not set}"
: "${NOTARY_ISSUER_ID:?is not set}"
notary_credentials=(--key "$NOTARY_KEY_PATH" --key-id "$NOTARY_KEY_ID" --issuer "$NOTARY_ISSUER_ID")

codesign --force --timestamp --sign "$SIGNING_IDENTITY" "$DMG_PATH"

RESULT_PATH="$(mktemp)"
trap 'rm -f "$RESULT_PATH"' EXIT
xcrun notarytool submit "$DMG_PATH" "${notary_credentials[@]}" \
  --wait --timeout 45m --output-format plist > "$RESULT_PATH"
SUBMISSION_ID="$(/usr/libexec/PlistBuddy -c "Print :id" "$RESULT_PATH")"
STATUS="$(/usr/libexec/PlistBuddy -c "Print :status" "$RESULT_PATH")"

if [ "$STATUS" != "Accepted" ]; then
  echo "Error: Apple did not notarize the DMG (status: $STATUS). Its report:" >&2
  xcrun notarytool log "$SUBMISSION_ID" "${notary_credentials[@]}" >&2
  exit 1
fi

xcrun stapler staple "$DMG_PATH"
