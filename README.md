# Sanguine, written in Blood

Sanguine is an experiment in building a web UI layer in Blood while delegating
language compilation to Blood itself. Page code is normal Blood: state, update,
draw, effects, JSON decoders and server state. A small JavaScript runtime owns
DOM hydration, reconciliation, timers and server procedure calls.

There is no custom compiler, no Go, no WebAssembly and no npm dependency graph
on the happy path.

```
page.blood (ordinary Blood)
   |
   |-- jfrolich/blood --emit js -----> ES modules + source maps + .d.ts
   |                                      |
   |                                      `--> sanguine runtime (hydration, effects, RPC)
   |
   `-- Blood 0.0.25 native ------------> server binary (SSR, state, procedures)
```

## Try it

Requirements: Blood 0.0.25 on `PATH`, Clang, Node and Chrome or Chromium. The
JavaScript compiler is a pinned build of
[`jfrolich/blood`](https://github.com/jfrolich/blood/tree/35bed0d302a8975ebe2e26604895426f49f958d7)
at commit `35bed0d`; build it into this project's `.tools` directory once:

```sh
mise run toolchain
mise run build
mise run serve:site      # http://localhost:8083
mise run serve:counter   # http://localhost:8080
mise run serve:todo      # http://localhost:8081
mise run serve:greet     # http://localhost:8082
mise run ci              # toolchain, checks, Blood tests, build, browser tests
```

See [`docs/TOOLCHAIN.md`](docs/TOOLCHAIN.md) for the compiler split, vendored
build, JS backend conventions, page/server layout, and design decisions.

All example servers bind to `0.0.0.0`.

The fork's native backend currently rejects the generic view API, so its
compiler is used for `--emit js` page builds, while server binaries and Blood
tests use the installed Blood 0.0.25 toolchain. Both check the same page code.

## The runtime API

Sanguine follows the `ui` package's model-view-update shape:

```blood
pub fn update(mut m: Model, move msg: Msg, mut cmds: sanguine.Cmds<Msg>) {
    match msg {
        .Inc => {
            m.count += 1
            cmds.call("change", std.json.encode(ChangeArgs { delta: 1 }), on_change, on_failure)
        }
        .Synced { count } => m.count = count
        .Failed => {}
    }
}

pub fn draw(m: Model) -> sanguine.View<Msg> {
    sanguine.el(
        "main",
        [sanguine.class("counter")],
        [
            sanguine.el("h1", [], [sanguine.text("Counter")]),
            sanguine.el("p", [], [sanguine.text(std.text.show(m.count))]),
            sanguine.el("button", [sanguine.on_click(Msg.Inc)], [sanguine.text("+")]),
        ],
    )
}

pub fn app() -> sanguine.App<Model, Msg> {
    sanguine.App { init: init, draw: draw, update: update }
}
```

- `Effect<Msg>` values describe `Send`, `After` and `Call`. Update pushes them
  into `Cmds`, and the runtime performs them after the update returns.
- `View<Msg>` is ordinary data: text and elements with static attributes,
  click messages and typed input mappings. The runtime hydrates server DOM and
  reconciles later draws.
- No compiler recognizes Sanguine APIs. They are normal Blood declarations that
  the JavaScript backend emits like any other library.
- See [`docs/RUNTIME_API.md`](docs/RUNTIME_API.md) for the complete API.

## Server rendering and state

The server runs the same `draw` function natively. It renders HTML with
`sanguine.render`, embeds current state as JSON, and the browser runtime hydrates
that DOM. `CounterStore` and `TodoStore` are Blood services backed by
`Shared<Mutex<...>>`; RPC handlers mutate them, and every subsequent page request
renders the updated state.

The browser tests verify that:

- a counter change survives a reload and appears in the server HTML
- a todo added and toggled on the server is rendered into a fresh page and
  hydrated with the populated list
- a typed procedure round trip works
- `/` loads `counter.js` without `todo.js`, `/tasks` loads `todo.js` without
  `counter.js`, and no `.wasm` is requested

## Repository map

- `effect.blood`: `sanguine.Effect`, `Cmds` and `RpcError`
- `html.blood`: `View`, `Attr`, builders and the native HTML renderer
- `app.blood`: `sanguine.App`
- `runtime.js`: browser hydration, reconciliation, effects and RPC
- `server.blood`: small native HTTP/1.1 server for pages, nested assets and RPC
- `examples/counter`: server-state counter page and store
- `examples/counter_server`: native server binary for counter
- `examples/todo`: server-state task list and store
- `examples/todo_server`: native server binary for todo
- `examples/greet`: typed RPC round trip
- `examples/site`: two routes, separate client module graphs, shared stores
- `scripts/toolchain.sh`: builds and stamps the pinned JS compiler in `.tools/blood`
- `docs/TOOLCHAIN.md`: compilers, vendored build, conventions and decisions
- `tests/browser.mjs`: headless Chrome checks

## Limits

- The JS compiler is experimental and pinned to one commit. Updating it is a
  deliberate toolchain change.
- Native server builds use Blood 0.0.25 because the fork's native backend cannot
  yet compile the generic view API.
- The runtime uses a small keyed virtual DOM rather than generated DOM bindings.
- Lists can be keyed with `sanguine.keyed`; the example todo rows rely on stable
  order and use positional reconciliation.
- The native server accepts requests up to 1 MiB that arrive within 10 seconds,
  serves them sequentially and has no TLS. It is for demos and tests, not
  production serving.
- Streaming procedures, subscriptions, client-side routing and minification are
  not implemented yet.
