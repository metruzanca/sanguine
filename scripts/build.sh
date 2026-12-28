#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
mkdir -p bin

blood build gothic.cli.main -o bin/gothicc

mkdir -p examples/counter/dist examples/todo/dist examples/greet/dist examples/site/dist

bin/gothicc examples/counter/app.blood -o examples/counter/dist/app.js
bin/gothicc examples/todo/app.blood -o examples/todo/dist/app.js
bin/gothicc examples/greet/app.blood -o examples/greet/dist/app.js
for dir in examples/counter/dist examples/todo/dist examples/greet/dist examples/site/dist; do
    cp runtime.js "$dir/runtime.js"
done
cp examples/counter/dist/app.js examples/site/dist/counter.js
cp examples/todo/dist/app.js examples/site/dist/todo.js

blood build counter.main -o bin/counter-server
blood build todo.main -o bin/todo-server
blood build greet.main -o bin/greet-server
blood build site.main -o bin/site-server

echo "built client modules, runtime, and server binaries"
