// Sanguine browser runtime. It hydrates a view tree produced by compiled Blood,
// reconciles later draws, and executes sanguine.Effect values. No compiler
// output is tied to this file: apps only expose init/draw/update.

function textVNode(raw) {
  return { kind: "text", value: raw.value == null ? "" : String(raw.value), dom: null };
}

function toVNode(raw) {
  if (!raw || typeof raw !== "object") return textVNode({ value: raw == null ? "" : raw });
  if (raw.$ === "Text") return textVNode(raw);
  const children = [];
  for (const child of raw.children || []) children.push(toVNode(child));
  return {
    kind: "element",
    tag: String(raw.tag || "div").toLowerCase(),
    key: raw.key == null ? "" : String(raw.key),
    attrs: raw.attrs || [],
    children,
    dom: null,
  };
}

function childKey(vnode, index) {
  if (vnode.kind === "element" && vnode.key) return `k:${vnode.key}`;
  return `i:${index}`;
}

function applyAttributes(dom, vnode) {
  const previous = dom.__sanguineAttrs || new Map();
  const next = new Map();
  for (const attr of vnode.attrs || []) {
    if (attr.$ === "Static") next.set(attr.name, attr.value == null ? "" : String(attr.value));
  }
  for (const name of previous.keys()) {
    if (!next.has(name)) dom.removeAttribute(name);
  }
  for (const [name, value] of next) {
    if (name === "value") {
      if ("value" in dom && dom.value !== value) dom.value = value;
      if (dom.getAttribute(name) !== value) dom.setAttribute(name, value);
    } else if (dom.getAttribute(name) !== value) {
      dom.setAttribute(name, value);
    }
  }
  dom.__sanguineAttrs = next;
}

function syncListeners(dom, vnode, dispatch) {
  const handlers = (dom.__sanguineHandlers ||= {});
  handlers.click = null;
  handlers.input = null;
  handlers.submit = null;
  for (const attr of vnode.attrs || []) {
    if (attr.$ === "OnClick") {
      const msg = attr.msg;
      handlers.click = () => dispatch(msg);
    } else if (attr.$ === "OnInput") {
      const map = attr.map;
      handlers.input = (event) => {
        const target = event.target;
        dispatch(map(target && target.value != null ? String(target.value) : ""));
      };
    }
  }
  const attached = (dom.__sanguineListeners ||= {});
  for (const eventName of ["click", "input"]) {
    if (!attached[eventName] && handlers[eventName]) {
      dom.addEventListener(eventName, (event) => {
        const handler = dom.__sanguineHandlers && dom.__sanguineHandlers[eventName];
        if (handler) handler(event);
      });
      attached[eventName] = true;
    }
  }
}

function createNode(vnode, dispatch) {
  if (vnode.kind === "text") {
    vnode.dom = document.createTextNode(vnode.value);
    return vnode;
  }
  const dom = document.createElement(vnode.tag);
  vnode.dom = dom;
  if (vnode.key) dom.setAttribute("data-sanguine-key", vnode.key);
  applyAttributes(dom, vnode);
  syncListeners(dom, vnode, dispatch);
  for (const child of vnode.children) dom.appendChild(createNode(child, dispatch).dom);
  return vnode;
}

function hydrateNode(existing, vnode, dispatch) {
  if (vnode.kind === "text") {
    if (!existing || existing.nodeType !== 3) throw new Error("sanguine hydration: expected text");
    vnode.dom = existing;
    if (existing.nodeValue !== vnode.value) existing.nodeValue = vnode.value;
    return vnode;
  }
  if (!existing || existing.nodeType !== 1 || existing.tagName.toLowerCase() !== vnode.tag) {
    throw new Error(`sanguine hydration: expected <${vnode.tag}>`);
  }
  vnode.dom = existing;
  if (vnode.key) existing.setAttribute("data-sanguine-key", vnode.key);
  applyAttributes(existing, vnode);
  syncListeners(existing, vnode, dispatch);
  const domChildren = Array.from(existing.childNodes);
  if (domChildren.length !== vnode.children.length) {
    throw new Error(`sanguine hydration: <${vnode.tag}> has ${domChildren.length} children, expected ${vnode.children.length}`);
  }
  for (let i = 0; i < vnode.children.length; i++) {
    hydrateNode(domChildren[i], vnode.children[i], dispatch);
  }
  return vnode;
}

function canPatch(oldVNode, newVNode) {
  if (oldVNode.kind !== newVNode.kind) return false;
  if (oldVNode.kind === "text") return true;
  return oldVNode.tag === newVNode.tag && oldVNode.key === newVNode.key;
}

function patchNode(parent, oldVNode, newVNode, dispatch) {
  if (!canPatch(oldVNode, newVNode)) {
    const fresh = createNode(newVNode, dispatch);
    parent.insertBefore(fresh.dom, oldVNode.dom);
    oldVNode.dom.remove();
    return fresh;
  }
  if (newVNode.kind === "text") {
    newVNode.dom = oldVNode.dom;
    if (oldVNode.value !== newVNode.value) newVNode.dom.nodeValue = newVNode.value;
    return newVNode;
  }
  const dom = oldVNode.dom;
  newVNode.dom = dom;
  if (newVNode.key) dom.setAttribute("data-sanguine-key", newVNode.key);
  applyAttributes(dom, newVNode);
  syncListeners(dom, newVNode, dispatch);
  patchChildren(dom, oldVNode.children, newVNode.children, dispatch);
  return newVNode;
}

function patchChildren(parent, oldChildren, newChildren, dispatch) {
  const oldByKey = new Map();
  oldChildren.forEach((child, index) => oldByKey.set(childKey(child, index), child));
  const used = new Set();
  const nextChildren = [];
  for (let i = 0; i < newChildren.length; i++) {
    const next = newChildren[i];
    const key = childKey(next, i);
    const old = oldByKey.get(key);
    if (old && canPatch(old, next)) {
      used.add(old);
      nextChildren.push(patchNode(parent, old, next, dispatch));
    } else {
      nextChildren.push(createNode(next, dispatch));
    }
  }
  for (const old of oldChildren) {
    if (!used.has(old)) old.dom.remove();
  }
  let cursor = parent.firstChild;
  for (const child of nextChildren) {
    if (child.dom !== cursor) parent.insertBefore(child.dom, cursor);
    cursor = child.dom.nextSibling;
  }
}

export async function start(moduleUrl, initialText, root) {
  const module = await import(moduleUrl);
  const app = module.app();
  let model = app.init(initialText == null ? "{}" : String(initialText));
  let current = null;
  let disposed = false;
  const queue = [];
  let draining = false;
  const timers = new Set();
  const controller = new AbortController();

  function render() {
    if (disposed) return;
    const next = toVNode(app.draw(model));
    if (!current) {
      current = next;
      root.replaceChildren();
      root.appendChild(createNode(current, dispatch).dom);
      root.setAttribute("data-sanguine-hydrated", "false");
    } else {
      current = patchNode(root, current, next, dispatch);
    }
  }

  async function runEffect(effect) {
    if (!effect || disposed) return;
    if (effect.$ === "Send") {
      queue.push(effect.msg);
      return;
    }
    if (effect.$ === "After") {
      const timer = setTimeout(() => {
        timers.delete(timer);
        dispatch(effect.msg);
      }, Math.max(0, Number(effect.delay) || 0));
      timers.add(timer);
      return;
    }
    if (effect.$ === "Call") {
      try {
        const response = await fetch(`/rpc/${encodeURIComponent(effect.name)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: effect.args == null ? "{}" : String(effect.args),
          signal: controller.signal,
        });
        let payload = null;
        try {
          payload = await response.json();
        } catch (_) {}
        if (disposed) return;
        if (!response.ok || (payload && payload.error)) {
          const error = (payload && payload.error) || { message: `request failed with ${response.status}` };
          const message = effect.fail(JSON.stringify({ status: response.status, ...error }));
          if (message !== undefined) dispatch(message);
          return;
        }
        const message = effect.ok(JSON.stringify(payload ? payload.result : null));
        if (message !== undefined) dispatch(message);
      } catch (error) {
        if (disposed || (error && error.name === "AbortError")) return;
        const message = effect.fail(JSON.stringify({ status: 0, message: String(error && error.message ? error.message : error) }));
        if (message !== undefined) dispatch(message);
      }
    }
  }

  function dispatch(msg) {
    if (disposed || msg === undefined) return;
    queue.push(msg);
    if (draining) return;
    draining = true;
    try {
      while (queue.length && !disposed) {
        const next = queue.shift();
        const cmds = { effects: [] };
        app.update(model, next, cmds);
        for (const effect of cmds.effects || []) {
          if (!effect) continue;
          if (effect.$ === "Send") queue.push(effect.msg);
          else runEffect(effect);
        }
      }
    } catch (error) {
      console.error("sanguine update failed", error);
    } finally {
      draining = false;
    }
    render();
  }

  const initialVNode = toVNode(app.draw(model));
  current = null;
  if (root.firstChild) {
    try {
      let cursor = root.firstChild;
      const adopted = hydrateNode(cursor, initialVNode, dispatch);
      let stray = adopted.dom.nextSibling;
      if (stray) throw new Error("sanguine hydration: extra root nodes");
      current = adopted;
      root.setAttribute("data-sanguine-hydrated", "true");
    } catch (error) {
      console.warn(String(error && error.message ? error.message : error));
      root.replaceChildren();
      current = createNode(initialVNode, dispatch);
      root.appendChild(current.dom);
      root.setAttribute("data-sanguine-hydrated", "false");
    }
  } else {
    current = createNode(initialVNode, dispatch);
    root.appendChild(current.dom);
    root.setAttribute("data-sanguine-hydrated", "false");
  }

  return {
    dispatch,
    get model() {
      return model;
    },
    get hydrated() {
      return root.getAttribute("data-sanguine-hydrated") === "true";
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      controller.abort();
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      root.replaceChildren();
    },
  };
}
