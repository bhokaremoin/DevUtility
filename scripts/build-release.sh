#!/bin/bash
# Builds build/DevUtility-$VERSION.dmg. With SIGNING_IDENTITY set (and the notary variables that
# scripts/release/notarize-dmg.sh needs) the DMG is signed and notarized, as releases must be;
# without it the build is unsigned and only good for trying out on this Mac.
set -e

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORKSPACE="$PROJECT_ROOT/macos/DevUtility.xcworkspace"
SCHEME="DevUtility-macOS"
ARCHIVE_PATH="$PROJECT_ROOT/build/DevUtility.xcarchive"
EXPORT_PATH="$PROJECT_ROOT/build/export"
VERSION="${VERSION:-0.0.0-dev}"
NODE_BINARY="$(which node)"

echo "==> Cleaning previous build artifacts..."
rm -rf "$ARCHIVE_PATH" "$EXPORT_PATH"
mkdir -p "$PROJECT_ROOT/build"

echo "==> Archiving..."
xcodebuild archive \
  -workspace "$WORKSPACE" \
  -scheme "$SCHEME" \
  -configuration Release \
  -archivePath "$ARCHIVE_PATH" \
  NODE_BINARY="$NODE_BINARY" \
  CODE_SIGN_IDENTITY="" \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGNING_ALLOWED=NO

echo "==> Copying .app from archive..."
mkdir -p "$EXPORT_PATH"
cp -R "$ARCHIVE_PATH/Products/Applications/DevUtility.app" "$EXPORT_PATH/DevUtility.app"

# Info.plist holds a placeholder version; the release tag is the real one.
echo "==> Stamping version $VERSION..."
/usr/libexec/PlistBuddy \
  -c "Set :CFBundleShortVersionString $VERSION" \
  -c "Set :CFBundleVersion $VERSION" \
  "$EXPORT_PATH/DevUtility.app/Contents/Info.plist"

echo "==> Stripping quarantine xattrs..."
xattr -cr "$EXPORT_PATH/DevUtility.app"

if [ -n "$SIGNING_IDENTITY" ]; then
  echo "==> Signing the app..."
  "$PROJECT_ROOT/scripts/release/sign-app.sh" "$EXPORT_PATH/DevUtility.app"
fi

echo "==> Creating DMG..."
rm -f "$PROJECT_ROOT/build/DevUtility-$VERSION.dmg"

create-dmg \
  --volname "DevUtility" \
  --window-size 600 400 \
  --icon-size 120 \
  --icon "DevUtility.app" 150 185 \
  --app-drop-link 450 185 \
  --hide-extension "DevUtility.app" \
  "$PROJECT_ROOT/build/DevUtility-$VERSION.dmg" \
  "$EXPORT_PATH/DevUtility.app"

if [ -n "$SIGNING_IDENTITY" ]; then
  echo "==> Notarizing the DMG (waiting for Apple can take over 30 minutes)..."
  "$PROJECT_ROOT/scripts/release/notarize-dmg.sh" "$PROJECT_ROOT/build/DevUtility-$VERSION.dmg"
  "$PROJECT_ROOT/scripts/release/verify-signed-dmg.sh" "$PROJECT_ROOT/build/DevUtility-$VERSION.dmg"
else
  echo "==> SIGNING_IDENTITY is not set: this DMG is UNSIGNED, don't publish it"
fi

echo ""
echo "Done! Artifacts:"
echo "  App:  $EXPORT_PATH/DevUtility.app"
echo "  DMG:  $PROJECT_ROOT/build/DevUtility-$VERSION.dmg"
