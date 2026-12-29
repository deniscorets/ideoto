#!/bin/bash
# Packs build/Ideoto.app: Ideoto.zip is what the app updates itself from, Ideoto.dmg is for people. Run build.sh first.
set -euo pipefail
cd "$(dirname "$0")"
B="$PWD/build"
codesign --verify --strict --deep "$B/Ideoto.app"
rm -f "$B/Ideoto.zip" "$B/Ideoto.dmg"
ditto -c -k --keepParent "$B/Ideoto.app" "$B/Ideoto.zip"

[ -x "$B/venv/bin/dmgbuild" ] || { python3 -m venv "$B/venv"; "$B/venv/bin/pip" install -q --disable-pip-version-check dmgbuild==1.6.7; }
swift dmg-background.swift "$B"
"$B/venv/bin/dmgbuild" -s dmg-settings.py -D build="$B" Ideoto "$B/Ideoto.dmg" >/dev/null
ls -lh "$B"/Ideoto.{zip,dmg} | awk '{print $5, $NF}'
