This is the Sanguine Blood workspace (`package.blood` + `.blood` files).

Before changing the toolchain, page packages, runtime, server, or examples, read:
- `docs/TOOLCHAIN.md` for the two Blood compilers, vendored JS compiler build, page/server package layout, JS backend conventions, and design decisions.
- `docs/RUNTIME_API.md` for the `sanguine.App`, `Effect`, `Cmds` and `View` API.

Use `mise run ci` after edits. JS page modules compile only with the pinned `.tools/blood` compiler; native servers and `blood test` use Blood 0.0.25. Do not run a global `blood build --emit js`.
