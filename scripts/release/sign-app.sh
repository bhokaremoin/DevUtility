#!/bin/bash
# Signs the app with the Developer ID certificate, ready for notarization.
# Usage: sign-app.sh <path to DevUtility.app>
# Env: SIGNING_IDENTITY, e.g. "Developer ID Application"
set -euo pipefail

APP_PATH="${1:?path to DevUtility.app}"
: "${SIGNING_IDENTITY:?is not set}"

# Code inside the app has to be signed before the app that contains it.
find "$APP_PATH/Contents/Frameworks" -name "*.dylib" -print0 \
  | xargs -0 codesign --force --timestamp --options runtime --sign "$SIGNING_IDENTITY"

# DevUtility.entitlements is left out on purpose: it turns on the sandbox, which moves the app's
# data folder and would hide the snippets and clipboard history of everyone who upgrades.
codesign --force --timestamp --options runtime --sign "$SIGNING_IDENTITY" "$APP_PATH"
