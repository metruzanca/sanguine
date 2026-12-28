import * as __g from "./runtime.js";

const __eq = (a, b) => {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => __eq(x, b[i]));
  }
  const ak = Object.keys(a);
  const bk = Object.keys(b);
  return ak.length === bk.length && ak.every((k) => __eq(a[k], b[k]));
};

export function init() { return { count: 0 }; }

export function update(m, msg) { return (() => { const __v = msg; if (__v && (__v && __v.tag === "Inc")) { return { model: { count: (m.count + 1) }, cmd: { kind: "call", name: "change", args: { delta: 1 }, onSuccess: (result) => ({ __enum: "Msg", tag: "Synced", count: result.count }), onFailure: (error) => ({ __enum: "Msg", tag: "Failed" }) } }; } if (__v && (__v && __v.tag === "Dec")) { return { model: { count: (m.count - 1) }, cmd: { kind: "call", name: "change", args: { delta: (-1) }, onSuccess: (result) => ({ __enum: "Msg", tag: "Synced", count: result.count }), onFailure: (error) => ({ __enum: "Msg", tag: "Failed" }) } }; } if (__v && (__v && __v.tag === "Synced")) { const count = __v.count; return { model: { count: count }, cmd: { kind: "none" } }; } if (__v && (__v && __v.tag === "Failed")) { return { model: { count: m.count }, cmd: { kind: "none" } }; } throw new Error("non-exhaustive match"); })(); }

export function view(__e, m) { const __root = __g.el("main", [__g.attr("class", "counter")], [__g.el("h1", [], [__g.textStatic("Counter")]), __g.el("p", [], [__g.text(() => String(String(m.count)))]), __g.el("button", [__g.attr("aria-label", "decrement"), __g.on("click", () => __e.send({ __enum: "Msg", tag: "Dec" }))], [__g.textStatic("-")]), __g.textStatic(" "), __g.el("button", [__g.attr("aria-label", "increment"), __g.on("click", () => __e.send({ __enum: "Msg", tag: "Inc" }))], [__g.textStatic("+")])]); return __g.model(__root, (__next) => { m = __next; }); }

export function start(root, initial) { return __g.mount({ root, initial, init, update, view }); }
