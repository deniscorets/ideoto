#!/bin/bash
# Builds build/Ideoto.app. Needs Node.js and the command line tools: xcode-select --install
set -euo pipefail
cd "$(dirname "$0")"
VERSION="${VERSION:-$(node -p "require('../package.json').version")}"
# Where the app looks for new versions.
RELEASES="${RELEASES-https://api.github.com/repos/deniscorets/ideoto/releases/latest}"
OUT="${OUT:-$PWD/build}"
APP="$OUT/Ideoto.app"
ID="${BUNDLE_ID:-name.corets.ideoto}"

mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" "$OUT/icon.iconset"
[ -d node_modules ] || npm ci
[ -d ../node_modules ] || (cd .. && npm ci)
WEB_OUT="$APP/Contents/Resources/web" npx vite build -c web/vite.config.ts --logLevel error 2>/dev/null
swiftc -O -swift-version 5 -parse-as-library -target "$(uname -m)-apple-macos14.0" ${FLAGS:-} Sources/*.swift ${EXTRA:-} -o "$APP/Contents/MacOS/Ideoto"
swift icon.swift ../app/icon.svg "$OUT/icon.iconset"
iconutil -c icns "$OUT/icon.iconset" -o "$APP/Contents/Resources/icon.icns"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>$ID</string>
  <key>CFBundleName</key><string>Ideoto</string>
  <key>CFBundleExecutable</key><string>Ideoto</string>
  <key>CFBundleIconFile</key><string>icon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundleVersion</key><string>$VERSION</string>
  <key>CFBundleDevelopmentRegion</key><string>ru</string>
  <key>CFBundleLocalizations</key><array><string>ru</string></array>
  <key>IdeotoReleases</key><string>$RELEASES</string>
  <key>LSMinimumSystemVersion</key><string>14.0</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.productivity</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSLocalNetworkUsageDescription</key><string>Чтобы подключаться к серверу Ideoto в вашей домашней сети.</string>
  <key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
PLIST
chmod -R u+rwX,go+rX "$APP"
codesign --force --sign - "$APP"
echo "$APP"
