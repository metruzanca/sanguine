# Gothic, written in Blood

Gothic is an experiment in writing a web application entirely in Blood and
running its client half as plain JavaScript. There is no WebAssembly, no Go, and
no npm dependency graph. A small compiler written in Blood reads a deliberately
limited part of the language and emits ES modules that patch the DOM directly.

The same Blood view function renders HTML in a native Blood server and becomes
DOM bindings in the browser. The browser adopts the server-rendered nodes during
hydration, runs updates, calls typed server procedures, and loads one client
module per page.

```
app.blood
   |
   |-- blood check ----------> native server (SSR, procedures)
   |
   `-- gothicc --------------> ES modules (DOM bindings, commands)
                                  |
                             runtime.js (hydration, update loop, transport)
```

## Try it

You need Blood 0.0.25 or newer, Clang for the native server, and Chrome or
Chromium for the browser checks.

```sh
mise run build
mise run serve:site      # http://localhost:8083
mise run serve:counter   # http://localhost:8080
mise run serve:todo      # http://localhost:8081
mise run serve:greet     # http://localhost:8082
mise run ci              # blood check, blood test, build, headless browser tests
```

All example servers bind to `0.0.0.0`.

## What is here

- `lexer.blood`, `parser.blood`, `ast.blood`: a lexer and recursive-descent
  parser for the client subset, written in Blood.
- `gen.blood`: JavaScript lowering, including direct DOM bindings for views and
  command values for effects.
- `main.blood`: the `gothicc` command line compiler.
- `html.blood`: the native view builder and server HTML renderer. It emits the
  comment markers used for hydration.
- `cmd.blood`: command and update-step types shared with Blood's type checker.
- `server.blood`: a small native HTTP/1.1 server for pages, assets and RPC.
- `runtime.js`: the browser host. It handles hydration, keyed-free list updates,
  branches, events, command lifetimes and JSON procedure calls. It is plain
  JavaScript because it is the browser runtime generated code calls, not
  application logic.
- `examples/counter`: a server-owned counter. Increment and decrement commands
  update the `CounterStore` service, and every page request renders its current
  value.
- `examples/todo`: tasks stored in the `TodoStore` service. Inputs and lists stay
  interactive in the browser, while add and toggle commands persist on the
  server and the next page request renders the saved list.
- `examples/greet`: a typed request and response sent to a Blood procedure with
  `gothic.cmd.call`.
- `examples/site`: two routes, each with its own client entry module. The pages
  reuse the counter and todo state services and their client modules, showing
  route-level code splitting with the same server-backed apps.

## A view in Blood, a binding in JavaScript

This is the view from `examples/counter/app.blood`:

```blood
pub fn view(m: Model) -> gothic.html.View<Msg> {
    gothic.html.main(
        [gothic.html.class("counter")],
        [
            gothic.html.h1([], [gothic.html.text("Counter")]),
            gothic.html.p([], [gothic.html.text(std.text.show(m.count))]),
            gothic.html.button(
                [gothic.html.attr("aria-label", "decrement"), gothic.html.on_click(Msg.Dec)],
                [gothic.html.text("-")],
            ),
        ],
    )
}
```

`blood check` type-checks it as ordinary Blood. The native server calls it and
gets HTML. `gothicc` turns the same function into code shaped like this:

```js
export function view(__e, m) {
  const __root = __g.el("main", [__g.attr("class", "counter")], [
    __g.el("h1", [], [__g.textStatic("Counter")]),
    __g.el("p", [], [__g.text(() => String(m.count))]),
    __g.el("button", [
      __g.attr("aria-label", "decrement"),
      __g.on("click", () => __e.send({ __enum: "Msg", tag: "Dec" })),
    ], [__g.textStatic("-")]),
  ]);
  return __g.model(__root, (__next) => { m = __next; });
}
```

Static parts are built once. Dynamic text is a closure over the current model.
Events send message values. Branch and list helpers keep their nodes and update
only what changed. There is no virtual DOM and no second render pass.

On the first page load the server markup is already there. `runtime.js` walks the
compiled helpers alongside the existing DOM, attaches listeners, and adopts the
nodes. If the shape does not match, it reports a hydration warning and falls back
to a fresh client mount. The app root records `data-gothic-hydrated="true"` or
`"false"` so the browser checks can verify which path ran.

## Server state and real SSR

The page renderer runs on every request. `server.blood` receives a render
closure and calls it with the request path. That closure reads the application's
current state and returns a `gothic.server.Route`: the title, client module,
initial JSON and freshly rendered body HTML.

Counter and todo keep their authoritative data in Blood services backed by
`std.sync.Shared<std.sync.Mutex<...>>`:

```blood
service TodoStore {
    fn snapshot() -> TodoResult
    fn add(text: str) -> TodoResult
    fn toggle(index: u64) -> TodoResult
}

layer TodoStore.Live: TodoStore {
    let state: std.sync.Shared<std.sync.Mutex<TodoResult>> =
        std.sync.Shared.new_mutex(TodoResult { items: [] })

    fn add(text: str) -> TodoResult {
        std.sync.Shared.with_mutex(state, { mut s => {
            s.items.push(Item { text: text.clone(), done: false })
            s.clone()
        } })
    }
}
```

The RPC handler mutates the same service. A browser command calls it, receives
the new state as a message, and updates the client. A later `GET /` runs the
process again, reads the service, renders the tasks into the HTML, and embeds
matching initial JSON. The browser then hydrates that populated list. The browser
tests verify both halves by checking the RPC response, fetching the next server
HTML, and opening a fresh page against the persisted state.

The site example uses the same two services behind two routes. `/` renders the
counter state and loads `counter.js`; `/tasks` renders the todo state and loads
`todo.js`.

## Commands and procedures

Updates are ordinary Blood functions. They can return a model directly, or a
`gothic.cmd.Step` with a model and a command. `gothic.cmd.none`, `batch`, `after`
and `call` are type-checked in Blood. `gothicc` lowers `call` and its success and
failure closures to a JavaScript command object. The runtime performs the fetch,
keeps an abort controller for the page lifetime, and turns the result into the
message returned by the closure.

`examples/greet/app.blood` declares JSON argument and result records and calls
the `greet` procedure. `examples/greet/rpc.blood` decodes the request and encodes
the response on the Blood server. There is no generated client stub in this
experiment: the shared Blood types keep both sides honest, and a wrong field
name fails `blood check` or JSON decoding.

## Code splitting

`examples/site` registers two routes in `server.blood`. Each route names one
client module. `/` loads only `counter.js` and the shared `runtime.js`.
`/tasks` loads only `todo.js` and the shared runtime. Both are the counter and
todo client modules built from their own Blood sources, served under different
names. The headless browser test asserts the requested asset names and also
checks that no `.wasm` request is made.

## Scope and limits

This is an experiment, not a production framework. The compiler is intentionally
narrow, and some gaps are deliberate:

- The client subset, supported methods and view constructors are listed in
  [`docs/CLIENT_SUBSET.md`](docs/CLIENT_SUBSET.md).
- Server-only Blood lives beside client Blood, in separate files. `gothicc`
  compiles a file as a client module; it does not yet analyze reachability or
  accept multiple modules with imports.
- Lists are indexed, not keyed. There are no subscriptions, streaming
  procedures, keyed reconciliation or soft client-side routing yet.
- The native server is a compact HTTP/1.1 implementation for small requests.
  It reads one receive buffer, serves requests sequentially, and has no TLS.
- Numbers use JavaScript's number model in the client subset. Fixed-width
  overflow and the server's integer types are not reproduced in generated
  JavaScript.
- Generated modules are readable and debug-friendly, but source maps are not
  emitted yet. Minification, caching and a file watcher are future work.

What works is checked two ways: Blood tests cover the compiler, native views and
model logic; `tests/browser.mjs` drives real servers with headless Chrome and
checks hydration, events, lists, procedures and the per-route module graph.
