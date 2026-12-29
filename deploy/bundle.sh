#!/bin/bash
# Packs the server into build/ideoto-server.tar.gz: the image, compose.yaml and the instructions. Build the image of this version first.
set -euo pipefail
cd "$(dirname "$0")"
V="${VERSION:-$(node -p "require('../package.json').version")}"
D=build/ideoto-server
[ "$(docker image inspect "deniscorets/ideoto:$V" --format '{{.Architecture}}')" = amd64 ]
rm -rf "$D"
mkdir -p "$D"
docker tag "deniscorets/ideoto:$V" deniscorets/ideoto:latest
docker save -o "$D/image.tar" "deniscorets/ideoto:$V" deniscorets/ideoto:latest
cp compose.yaml .env.example README.md "$D/"
chmod -R u+rwX,go+rX "$D"
COPYFILE_DISABLE=1 tar --uid 0 --gid 0 -czf build/ideoto-server.tar.gz -C build ideoto-server
rm -rf "$D"
ls -lh build/ideoto-server.tar.gz | awk '{print $5, $NF}'
