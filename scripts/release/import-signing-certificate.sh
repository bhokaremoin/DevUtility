#!/bin/bash
# Puts the Developer ID certificate in its own keychain, where codesign can use it without a prompt.
# Usage: import-signing-certificate.sh <path of the keychain to create>
# Env: SIGNING_CERTIFICATE_P12_BASE64, SIGNING_CERTIFICATE_PASSWORD
set -euo pipefail

KEYCHAIN_PATH="${1:?path of the keychain to create}"
: "${SIGNING_CERTIFICATE_P12_BASE64:?is not set}"
: "${SIGNING_CERTIFICATE_PASSWORD:?is not set}"

KEYCHAIN_PASSWORD="$(uuidgen)"
CERTIFICATE_PATH="$(mktemp)"
trap 'rm -f "$CERTIFICATE_PATH"' EXIT
base64 --decode <<< "$SIGNING_CERTIFICATE_P12_BASE64" > "$CERTIFICATE_PATH"

security create-keychain -p "$KEYCHAIN_PASSWORD" "$KEYCHAIN_PATH"
security set-keychain-settings -lut 21600 "$KEYCHAIN_PATH"
security unlock-keychain -p "$KEYCHAIN_PASSWORD" "$KEYCHAIN_PATH"
security import "$CERTIFICATE_PATH" -f pkcs12 -P "$SIGNING_CERTIFICATE_PASSWORD" \
  -k "$KEYCHAIN_PATH" -T /usr/bin/codesign

# Without this, macOS shows a password dialog the first time codesign uses the key.
security set-key-partition-list -S apple-tool:,apple: -s -k "$KEYCHAIN_PASSWORD" "$KEYCHAIN_PATH" > /dev/null

# codesign only finds certificates in keychains on the search list; keep the ones already there.
search_list=("$KEYCHAIN_PATH")
while IFS= read -r keychain; do
  search_list+=("$keychain")
done < <(security list-keychains -d user | sed -E 's/^ *"(.*)"$/\1/')
security list-keychains -d user -s "${search_list[@]}"

security find-identity -v -p codesigning "$KEYCHAIN_PATH" | grep "Developer ID Application" \
  || { echo "Error: no valid Developer ID Application certificate was imported" >&2; exit 1; }
