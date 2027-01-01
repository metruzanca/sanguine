# Toolchain and compiler decisions

Sanguine has no compiler of its own. It uses two Blood compilers for two jobs,
because the JavaScript backend is newer than the native backend in the fork.

## The two compilers

| Job | Compiler | Invocation |
| --- | --- | --- |
| Browser page modules | `jfrolich/blood` at `35bed0d302a8975ebe2e26604895426f49f958d7` | `BLOOD_STD_STORE=.tools/blood/std-store .tools/blood/bin/blood build <page>.app --emit js -o <dir>` |
| Native server binaries and `blood test` / `blood check` | Blood 0.0.25 from `PATH` | `blood build <server>.main -o bin/<server>` |

Why this split:

- Upstream Blood 0.0.25 has no JavaScript target. The fork has `--emit js`,
  including ESM modules per namespace, source maps and `.d.ts` output.
- The fork's `pkg/react` package is optional. Sanguine does not use it.
- The fork's native backend currently rejects the generic view API with
  `generic_in_concrete`, so server binaries must use Blood 0.0.25.
- Both compilers check the same page code. `mise run check` and `mise run test`
  use Blood 0.0.25; `mise run check:js` uses the fork.

Never use the fork for a native build or the global Blood for `--emit js`.

## Building the vendored JS compiler

The fork has no releases. `scripts/toolchain.sh` pins one commit and builds
both the compiler and its sealed std store into `.tools/blood`:

```sh
mise run toolchain
```

The script:

1. Installs seed compiler Blood 0.0.19 with `blood toolchain install` if
   `~/.blood/toolchains/v0.0.19/blood` is missing.
2. Fetches the exact fork commit from `https://github.com/jfrolich/blood.git`.
3. Runs the fork's `tools/stage-bootstrap-ws.sh` to produce a minimal bootstrap
   workspace.
4. Builds `blood.drive.main` with the seed compiler into
   `.tools/blood/bin/blood`.
5. Builds the fork's std store into `.tools/blood/std-store` with that new
   compiler.

`.tools/blood/COMMIT` records the built commit. If the pin changes, rerun
`mise run toolchain`; it rebuilds when the stamp does not match. `.tools/` and
`bin/` are generated and ignored by git.

The JS compiler must see `BLOOD_STD_STORE=.tools/blood/std-store`. Without it,
ordinary names such as `std.text.show` appear unbound even in a fresh project.
The native compiler must not see that variable; the build script scopes it to
JS calls only.

To move to a newer fork commit: change `FORK_COMMIT` in `scripts/toolchain.sh`,
run `mise run toolchain`, then `mise run ci`. Expect JS backend behavior or
blood-runtime output to change.

## Building pages and servers

`scripts/build.sh` is the reference build:

- `compile_client <package>.app <out-dir>` builds one page module graph with the
  fork. Examples: `counter.app`, `todo.app`, `greet.app`.
- Each output directory contains the package module, `sanguine.js`, `std/`,
  `blood-runtime.js`, `.d.ts` and `.js.map` files. Serve the whole directory.
  Copying only `<package>.js` breaks its relative imports.
- Page package module paths follow the output directory:
  `/assets/counter/counter.js`, `/assets/todo/todo.js`.
- `runtime.js` is copied to each asset root as `sanguine-runtime.js` and is shared
  by pages. The server document loads it, then calls `start(moduleUrl,
  stateText, root)`.
- Server binaries build with Blood 0.0.25 from packages whose entry is
  `<name>_server.main` (`counter_server.main`, `todo_server.main`) or
  `greet.main`, `site.main`.

Page libraries (`examples/counter`, `examples/todo`) have no `main`. Native
server packages depend on them, and `site` depends on both. This avoids workspace
program-root conflicts: a package with `pub fn main()` providing
`std.sys.Host` is rejected when another workspace member depends on it, even
with `entry` set. Keep page logic in library packages and host access in leaf
server packages.

## JavaScript backend conventions

The fork emits these shapes, and the runtime depends on them:

- Enum data variants are `{ $: "Variant", field: value }`. Unit variants are
  plain strings (`"Inc"`).
- Struct fields and enum fields in generated JS are camelCase by default.
  Runtime-facing fields in `Effect`, `Cmds`, `View` and `Attr` are deliberately
  single words (`name`, `args`, `ok`, `fail`, `effects`, `tag`, `key`, `attrs`,
  `children`, `msg`, `map`) so no name mapping is needed.
- Generated page entry functions are normal exported functions. Sanguine page
  packages export `app() -> sanguine.App<Model, Msg>`, and the JS runtime calls
  `module.app()`. They do not export `main`, which would conflict with native
  server entries in the same package.
- Function pointers are emitted as JavaScript functions. Sanguine uses them for
  input maps and RPC result decoders. Blood cannot store capturing closures in
  values, so these callbacks are non-capturing top-level Blood functions.
- `sanguine.App.update` has type
  `fn(mut Model, move Msg, mut Cmds<Msg>) -> ()`. The `move` parameter convention
  must match `update(mut m: Model, move msg: Msg, mut cmds: Cmds<Msg>)`.
- Never let the runtime decode application state directly with `JSON.parse`.
  The server encodes Blood structs with snake_case field names, while generated
  JS structs use camelCase. Page `init(text)` decodes `text` with
  `std.json.decode<Model>(text) ?? fallback`, and RPC `ok`/`fail` callbacks
  decode their JSON text in Blood. This keeps field mapping inside generated
  codecs.
- `sanguine.Cmds.effects` is public. The runtime creates `{ effects: [] }`, passes
  it as the third argument to `update`, then drains the pushed `Effect` values.
- Source maps and `.d.ts` files are emitted next to modules. The server serves
  `.map` as JSON.

## Decisions made in this experiment

- **No Sanguine compiler.** Delete syntax, ownership and codegen work from Sanguine;
  use the fork's checked Blood to JS pipeline and keep Sanguine to a Blood API,
  browser runtime, and native server integration.
- **TEA shape mirrors `ui`, not imports it.** `sanguine.Effect<Msg>` and
  `sanguine.Cmds<Msg>` copy the naming and sink pattern of the native `ui`
  package, with web variants `Send`, `After` and `Call`. The native enum carries
  window focus and animation effects that have no browser meaning.
- **Update mutates state and pushes effects.** `update` returns `()`, like
  `ui.App.on`. There is no `Step` type and no command-returning update.
- **RPC callbacks are typed Blood decoders.** `Call` carries JSON text and
  function pointers for success and failure. Decoding stays in compiled Blood
  instead of duplicating Blood's JSON layout in JavaScript.
- **Views are ordinary data.** `draw` returns a `View<Msg>` tree. The runtime
  hydrates and reconciles it with a small keyed virtual DOM. There is no
  view-to-DOM compiler and no generated binding code.
- **Server state stays in Blood.** Counter and todo use Blood services backed by
  `Shared<Mutex<...>>`. Every GET runs a render closure and emits fresh SSR HTML
  and initial JSON. RPC handlers mutate the same store. Tests cover hydration of
  populated SSR state and persistence across requests.
- **Pages own separate module graphs.** Each page package compiles to its own
  output directory with only the modules it reaches. Shared Blood libraries may
  be duplicated across page outputs today; the browser still loads only the
  current page graph.

## Verification

`mise run ci` runs:

1. `mise run toolchain` (no-op when the pinned compiler is current)
2. `mise run check` and `mise run test` with Blood 0.0.25
3. `mise run check:js` with the fork
4. `mise run build`
5. `mise run test:browser` with headless Chrome against the real servers

Browser tests cover counter persistence and SSR hydration, todo server state
and list hydration, typed RPC, and per-route module loading without wasm.
