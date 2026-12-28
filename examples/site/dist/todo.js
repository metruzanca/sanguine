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

export function init() { return { draft: "", items: [] }; }

export function update(m, msg) { return (() => { const __v = msg; if (__v && (__v && __v.tag === "Draft")) { const value = __v.value; return (() => { m.draft = value; return { model: m, cmd: { kind: "none" } }; })(); } if (__v && (__v && __v.tag === "Add")) { return (() => { return (__eq(m.draft.length, 0) ? (() => { return { model: m, cmd: { kind: "none" } }; })() : (() => { let cmd = { kind: "call", name: "add", args: { text: structuredClone(m.draft) }, onSuccess: (result) => ({ __enum: "Msg", tag: "Synced", items: structuredClone(result.items), clear_draft: true }), onFailure: (error) => ({ __enum: "Msg", tag: "Failed" }) }; return { model: m, cmd: cmd }; })()); })(); } if (__v && (__v && __v.tag === "Toggle")) { const index = __v.index; return (() => { let cmd = { kind: "call", name: "toggle", args: { index: index }, onSuccess: (result) => ({ __enum: "Msg", tag: "Synced", items: structuredClone(result.items), clear_draft: false }), onFailure: (error) => ({ __enum: "Msg", tag: "Failed" }) }; return { model: m, cmd: cmd }; })(); } if (__v && (__v && __v.tag === "Synced")) { const items = __v.items; const clear_draft = __v.clear_draft; return (() => { m.items = items; (clear_draft ? (() => { m.draft = ""; })() : undefined); return { model: m, cmd: { kind: "none" } }; })(); } if (__v && (__v && __v.tag === "Failed")) { return { model: m, cmd: { kind: "none" } }; } throw new Error("non-exhaustive match"); })(); }

export function view(__e, m) { const __root = __g.el("main", [__g.attr("class", "todo")], [__g.el("h1", [], [__g.textStatic("Gothic tasks")]), __g.el("div", [__g.attr("class", "composer")], [__g.el("input", [__g.attr("placeholder", "What needs doing?"), __g.attrLive("value", () => String(m.draft)), __g.onInput((e) => __e.send({ __enum: "Msg", tag: "Draft", value: structuredClone(e.value) }))], []), __g.el("button", [__g.on("click", () => __e.send({ __enum: "Msg", tag: "Add" }))], [__g.textStatic("Add")])]), __g.branch(() => __eq(m.items.length, 0), () => __g.frag([__g.el("p", [__g.attr("class", "empty")], [__g.textStatic("Nothing yet.")])]), () => __g.frag([])), __g.el("ul", [__g.attr("class", "items")], [__g.each(() => m.items, (item, i) => { const __root = __g.el("li", [], [__g.el("span", [], [__g.text(() => String(item.text))]), __g.branch(() => item.done, () => __g.frag([__g.el("span", [__g.attr("class", "state")], [__g.textStatic(" done")])]), () => __g.frag([__g.el("span", [__g.attr("class", "state")], [__g.textStatic(" open")])])), __g.el("button", [__g.on("click", () => __e.send({ __enum: "Msg", tag: "Toggle", index: i }))], [__g.textStatic("toggle")])]); return __g.row(__root, (__nextItem, __nextIndex) => { item = __nextItem; i = __nextIndex; }); })])]); return __g.model(__root, (__next) => { m = __next; }); }

export function start(root, initial) { return __g.mount({ root, initial, init, update, view }); }
