#!/bin/sh
# Fetch the MediaMTX binary the two real-server tests need, then run them:
#   sh test/fetch-mediamtx.sh && REMUX_MEDIAMTX=$PWD/vendor/mediamtx node --test test/mediamtx.test.js test/forward.test.js
set -e
VERSION="${MEDIAMTX_VERSION:-v1.22.1}"
DIR="$(cd "$(dirname "$0")/.." && pwd)/vendor"
mkdir -p "$DIR"
OS="$(uname -s | tr 'A-Z' 'a-z')"
ARCH="$(uname -m)"
case "$ARCH" in x86_64|amd64) ARCH=amd64;; aarch64|arm64) ARCH=arm64;; esac
URL="https://github.com/bluenviron/mediamtx/releases/download/${VERSION}/mediamtx_${VERSION}_${OS}_${ARCH}.tar.gz"
echo "fetching $URL"
curl -sSL "$URL" -o "$DIR/mediamtx.tar.gz"
tar xzf "$DIR/mediamtx.tar.gz" -C "$DIR" mediamtx
rm -f "$DIR/mediamtx.tar.gz"
chmod +x "$DIR/mediamtx"
"$DIR/mediamtx" --version
echo "now run: REMUX_MEDIAMTX=$DIR/mediamtx node --test test/mediamtx.test.js test/forward.test.js"
