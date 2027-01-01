#!/usr/bin/env bash
# Build the pinned JavaScript compiler from jfrolich/blood into .tools/blood.
# The native server keeps using the installed Blood 0.0.25 toolchain.
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$PWD"
FORK_REPO="https://github.com/jfrolich/blood.git"
FORK_COMMIT="35bed0d302a8975ebe2e26604895426f49f958d7"
SEED_VERSION="0.0.19"
BLOOD_DIR="$ROOT/.tools/blood"
SRC="$BLOOD_DIR/src"
BOOTSTRAP="$BLOOD_DIR/bootstrap"
STAMP="$BLOOD_DIR/COMMIT"
SEED="${BLOOD_SEED:-$HOME/.blood/toolchains/v$SEED_VERSION/blood}"

if [ -x "$BLOOD_DIR/bin/blood" ] && [ -d "$BLOOD_DIR/std-store" ] && [ -f "$STAMP" ] && [ "$(cat "$STAMP")" = "$FORK_COMMIT" ]; then
    echo "vendored JS compiler already present in .tools/blood at $FORK_COMMIT"
    exit 0
fi

if [ ! -x "$SEED" ]; then
    blood toolchain install "$SEED_VERSION"
fi

rm -rf "$SRC" "$BOOTSTRAP" "$BLOOD_DIR/std-store" "$STAMP"
mkdir -p "$SRC" "$BLOOD_DIR/bin"
git -C "$SRC" init -q
git -C "$SRC" remote add origin "$FORK_REPO"
git -C "$SRC" fetch --depth 1 origin "$FORK_COMMIT"
git -C "$SRC" checkout -q FETCH_HEAD

sh "$SRC/tools/stage-bootstrap-ws.sh" "$BOOTSTRAP"
rm -rf "$BLOOD_DIR/stage1-db"
(
    cd "$BOOTSTRAP"
    SOURCE_DATE_EPOCH=0 BLOOD_STD_STORE=0 BLOOD_OBJ_CACHE=0 \
        "$SEED" build --db "$BLOOD_DIR/stage1-db" blood.drive.main -o "$BLOOD_DIR/bin/blood"
)
(
    cd "$SRC"
    BLOOD_STD_STORE=0 "$BLOOD_DIR/bin/blood" build --std-store "$BLOOD_DIR/std-store"
)
printf '%s\n' "$FORK_COMMIT" > "$STAMP"
echo "built JS compiler from jfrolich/blood@$FORK_COMMIT"
