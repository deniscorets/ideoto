#!/bin/bash
# Packs what a server needs into build/ideoto-server.tar.gz: compose.yaml, the example of settings and the instructions. The image comes from Docker Hub.
set -euo pipefail
cd "$(dirname "$0")"
D=build/ideoto-server
rm -rf "$D"
mkdir -p "$D"
cp compose.yaml .env.example README.md "$D/"
chmod -R u+rwX,go+rX "$D"
COPYFILE_DISABLE=1 tar --uid 0 --gid 0 -czf build/ideoto-server.tar.gz -C build ideoto-server
rm -rf "$D"
ls -lh build/ideoto-server.tar.gz | awk '{print $5, $NF}'
