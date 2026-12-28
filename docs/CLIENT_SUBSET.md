# Client Blood subset

`gothicc` does not type-check. `blood check` must accept the source first. The
compiler then parses the subset below and lowers it to an ES module. Anything
else is rejected with a line and column, so unsupported syntax cannot silently
change meaning.

## Declarations

Supported at the top of a client source file:

- `namespace a.b`
- `struct` with named fields
- `enum` with unit, tuple and named-field variants
- `fn` with parameters and a block body
- `pub`, attributes such as `@derive(...)`, and `test` blocks are accepted;
  attributes and tests are ignored by code generation

Traits, services, layers, constants, methods on types, nested namespaces after
the first, explicit generic declarations and module imports are not lowered.
Generic type arguments on calls are parsed and erased, so calls such as
`gothic.cmd.none<Msg>()` work when the body does not need type information.

## Functions and statements

Supported statements:

```blood
let name = expression
target = expression
return expression
expression
```

A final expression without `return` is the function result. Branches, matches
and blocks are expressions.

Supported expressions:

- numeric, boolean and string literals
- local names, field access and paths
- struct and enum construction, including shorthand and `..base` in records
- calls, method calls on a supported method, and generic call syntax
- `+ - * / %`, comparisons, `&&`, `||`, `!` and unary `-`
- `if` with an optional `else`
- `match` with guards and variant patterns
- blocks, list literals, indexing field access after indexing
- closures passed to known framework calls or ordinary functions

Not supported in client code: `for`, `while`, `loop`, destructuring `let`,
mutating `mut` patterns beyond assignments, `fails`/`?`/`try`, `needs`,
interpolation, `view` strings and generic operators on user types. Put
server-only functions in another file so the client compiler does not see them.

## Values and names

- Structs become plain objects.
- Enum values become `{ __enum: "Name", tag: "Variant", ...fields }`.
- `Option` and `Result` use the same shape and are recognized when constructed
  with an explicit or unique name.
- Lists and `Vec` become arrays.
- Function parameters and the model are references to JavaScript objects.
  Update functions should return new objects or mutate the model they own, in
  the style used by `examples/todo`. Structural equality uses a deep helper for
  `==` and `!=`; arithmetic uses JavaScript numbers.

## Views

A function whose final expression is a `gothic.html.*` view constructor is
compiled as a view function. It receives the runtime environment and its first
parameter is treated as the model. Each update reassigns that parameter and
refreshes bindings.

Supported view constructors:

- `gothic.html.text(value)`: literal text is static, anything else is a dynamic
  text binding
- element constructors `div`, `main`, `section`, `header`, `footer`, `nav`,
  `aside`, `article`, `h1`, `h2`, `h3`, `h4`, `p`, `span`, `strong`, `em`,
  `button`, `label`, `ul`, `ol`, `li`, `pre`, `code`, `blockquote`, `table`,
  `thead`, `tbody`, `tr`, `th`, `td`, `form`, `a`, `img`, `hr`, and `input`
- `gothic.html.element("tag", attrs, children)` with a literal tag
- `gothic.html.if_(cond, then_children, else_children)`
- `gothic.html.each(items, { item, index => view })`
- attributes `class("name")`, `attr("name", value)` and
  `on_click(message)`
- input events `on_input({ event => message })`

Attribute and child arguments must be list literals. A view function currently
does not support local `let` statements or calls to helper view functions.
`each` is indexed: deleting or reordering rows updates existing row views in
place rather than matching keys.

The server renderer in `html.blood` mirrors this shape and emits marker comments
for branches and lists. `runtime.js` uses those markers to hydrate the same DOM
instead of replacing it.

## Commands

Updates may return a model or `gothic.cmd.Step<Model, Msg>`. The following
constructors are lowered:

- `gothic.cmd.none()`
- `gothic.cmd.after(ms, msg)`
- `gothic.cmd.batch([commands])`
- `gothic.cmd.call<Args, Result, Msg>(name, args, { result => msg }, { error => msg })`

The server-side definitions in `cmd.blood` return an opaque value so Blood can
check the code. The client compiler recognizes these calls and emits plain
command objects that `runtime.js` executes. Commands are discarded when the
page is disposed; in-flight procedure calls are aborted.

## Errors from `gothicc`

Lexer, parser and generator errors are printed as `line:column: message` on
standard error and the process exits without writing the output file. The test
suite exercises the lexer, parser and generator directly.
