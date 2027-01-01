# Runtime API

Sanguine no longer parses or type-checks Blood. Page code is ordinary Blood,
compiled to JavaScript by the pinned `jfrolich/blood` compiler and to native
code by the Blood 0.0.25 toolchain for the server. See
[`TOOLCHAIN.md`](TOOLCHAIN.md) for the compiler build and conventions.

## App

A page package exports an entry function that returns `sanguine.App`:

```blood
pub fn app() -> sanguine.App<Model, Msg> {
    sanguine.App { init: init, draw: draw, update: update }
}
```

- `init: fn(str) -> Model` decodes the JSON produced by the server and returns
  the initial model. `std.json.decode<Model>(text) ?? fallback` is the usual
  body.
- `draw: fn(Model) -> sanguine.View<Msg>` builds a fresh view tree.
- `update: fn(mut Model, move Msg, mut sanguine.Cmds<Msg>) -> ()` changes the
  model in place and pushes effects into the command sink.

`update` returns nothing. Effects are values, following the `ui` package's
`Effect` and `Cmds` pattern.

## Effects

`sanguine.Effect<Msg>` has three variants:

- `Send { msg }`: dispatch another message before rendering.
- `After { delay, msg }`: dispatch `msg` after `delay` milliseconds.
- `Call { name, args, ok, fail }`: POST JSON `args` to `/rpc/<name>`. `ok`
  receives the result as JSON text and `fail` receives an error object as JSON
  text. Both functions return the next message.

`sanguine.Cmds.new<Msg>()` creates a sink. `send`, `after`, `call` and `push`
append effects to it. The browser runtime drains `cmds.effects` after each
update.

Callbacks are non-capturing Blood function pointers because Blood does not
store capturing closures. Each callback decodes its JSON argument into the type
it needs before returning a message:

```blood
fn on_change(body: str) -> Msg {
    let result = std.json.decode<ChangeResult>(body) ?? ChangeResult { count: 0 }
    Msg.Synced { count: result.count }
}
```

`sanguine.RpcError` is available for `fail` decoders.

## Views

`sanguine.View<Msg>` is either text or an element:

```blood
sanguine.el("button", [sanguine.on_click(Msg.Inc)], [sanguine.text("+")])
```

Attributes are `sanguine.attr(name, value)`, `sanguine.class(name)`,
`sanguine.on_click(msg)` and `sanguine.on_input(map)`. `map` is a non-capturing
`fn(str) -> Msg` called with the input's current value.

`sanguine.keyed(key, tag, attrs, children)` marks an element with a stable key for
list reconciliation. The server writes `data-sanguine-key`; the runtime matches
keyed children during updates.

The native server turns the same tree into HTML with `sanguine.render(draw(model))`.
The browser runtime hydrates the existing DOM, diffs later draws, and updates
only changed attributes, text and nodes.

## Page loading

The server embeds initial state in `<script id="sanguine-state"
type="application/json">` and starts the browser runtime with the page module's
URL. The runtime imports the module, calls its exported `app()`, decodes state,
hydrates the root, and dispatches events. Failed hydration falls back to a fresh
mount and records `data-sanguine-hydrated="false"`.

## Server integration

A page package can also export its state service, a route builder, and an RPC
handler. `examples/counter/state.blood` and `examples/todo/state.blood` own
`Shared<Mutex<...>>` stores. `serve` receives a render closure, so every GET
reads the current store, renders fresh HTML, and embeds matching JSON.

The runtime, not the compiler, owns:

- DOM creation, hydration and reconciliation
- effect scheduling, timers and RPC cancellation
- mapping Blood `Effect` values onto fetch and timers

The Blood compiler owns syntax, types, ownership, generics, closures, JSON
codecs, ESM output, source maps and TypeScript declarations.
