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

export function init() { return { draft: "", reply: "Type a name and ask the Blood server." }; }

export function update(m, msg) { return (() => { const __v = msg; if (__v && (__v && __v.tag === "Draft")) { const value = __v.value; return { model: { draft: value, reply: structuredClone(m.reply) }, cmd: { kind: "none" } }; } if (__v && (__v && __v.tag === "Send")) { return { model: { draft: structuredClone(m.draft), reply: structuredClone("Asking the server...") }, cmd: { kind: "call", name: "greet", args: { name: structuredClone(m.draft) }, onSuccess: (result) => ({ __enum: "Msg", tag: "Replied", message: structuredClone(result.message) }), onFailure: (error) => ({ __enum: "Msg", tag: "Failed", message: structuredClone(error.message) }) } }; } if (__v && (__v && __v.tag === "Replied")) { const message = __v.message; return { model: { draft: structuredClone(m.draft), reply: message }, cmd: { kind: "none" } }; } if (__v && (__v && __v.tag === "Failed")) { const message = __v.message; return { model: { draft: structuredClone(m.draft), reply: message }, cmd: { kind: "none" } }; } throw new Error("non-exhaustive match"); })(); }

export function view(__e, m) { const __root = __g.el("main", [__g.attr("class", "greet")], [__g.el("h1", [], [__g.textStatic("A Blood procedure")]), __g.el("div", [__g.attr("class", "composer")], [__g.el("input", [__g.attr("placeholder", "Name"), __g.attrLive("value", () => String(m.draft)), __g.onInput((e) => __e.send({ __enum: "Msg", tag: "Draft", value: structuredClone(e.value) }))], []), __g.el("button", [__g.on("click", () => __e.send({ __enum: "Msg", tag: "Send" }))], [__g.textStatic("Greet")])]), __g.el("p", [__g.attr("class", "reply")], [__g.text(() => String(m.reply))])]); return __g.model(__root, (__next) => { m = __next; }); }

export function start(root, initial) { return __g.mount({ root, initial, init, update, view }); }
