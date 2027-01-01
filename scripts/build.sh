#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$PWD"
BLOOD_JS="$ROOT/.tools/blood/bin/blood"
STD_STORE="$ROOT/.tools/blood/std-store"
BLOOD_NATIVE="${BLOOD_NATIVE:-blood}"

if [ ! -x "$BLOOD_JS" ] || [ ! -d "$STD_STORE" ]; then
    echo "missing vendored JS compiler; run: mise run toolchain" >&2
    exit 1
fi

mkdir -p bin
rm -rf examples/counter/dist examples/todo/dist examples/greet/dist examples/site/dist

compile_client() {
    local entry="$1" out="$2"
    mkdir -p "$out"
    BLOOD_STD_STORE="$STD_STORE" "$BLOOD_JS" build "$entry" --emit js -o "$out"
}

# Each page package compiles to one ES module graph. The graph contains the
# Blood runtime and sanguine library modules it imports.
compile_client counter.app examples/counter/dist/counter
compile_client todo.app examples/todo/dist/todo
compile_client greet.app examples/greet/dist/greet
compile_client counter.app examples/site/dist/counter
compile_client todo.app examples/site/dist/todo

for dir in examples/counter/dist examples/todo/dist examples/greet/dist examples/site/dist; do
    cp runtime.js "$dir/sanguine-runtime.js"
done

# The fork's native backend cannot build this generic view API yet, so server
# binaries use the stable Blood toolchain; page code is checked by both.
"$BLOOD_NATIVE" build counter_server.main -o bin/counter-server
"$BLOOD_NATIVE" build todo_server.main -o bin/todo-server
"$BLOOD_NATIVE" build greet.main -o bin/greet-server
"$BLOOD_NATIVE" build site.main -o bin/site-server

echo "built client modules, sanguine runtime, and server binaries"
