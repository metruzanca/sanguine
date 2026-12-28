// Gothic browser runtime. Generated modules import these helpers. This file
// owns DOM adoption and the update loop; it contains no application logic.

function attrDescriptor(kind, name, value) {
  return { kind, name, value };
}

export function textStatic(value) {
  return {
    mount(parent, before) {
      this.node = document.createTextNode(String(value));
      parent.insertBefore(this.node, before);
    },
    update() {},
    dispose() {
      if (this.node) this.node.remove();
    },
  };
}

export function text(getter) {
  return {
    mount(parent, before) {
      this.node = document.createTextNode(String(getter()));
      parent.insertBefore(this.node, before);
    },
    update() {
      this.node.nodeValue = String(getter());
    },
    dispose() {
      if (this.node) this.node.remove();
    },
  };
}

export function attr(name, value) {
  return attrDescriptor("static", name, value);
}

export function attrLive(name, getter) {
  return attrDescriptor("live", name, (() => getter()));
}

function applyAttribute(el, name, value) {
  if (value == null || value === false) {
    el.removeAttribute(name);
    return;
  }
  if (name === "checked" || name === "selected" || name === "disabled" || name === "hidden") {
    if (value) el.setAttribute(name, "");
    else el.removeAttribute(name);
    return;
  }
  const next = String(value);
  if (name === "value" && "value" in el) {
    if (el.value !== next) el.value = next;
  }
  if (el.getAttribute(name) !== next) el.setAttribute(name, next);
}

export function on(event, handler) {
  return attrDescriptor("event", event, handler);
}

export function onInput(handler) {
  return attrDescriptor("event", "input", (event) => {
    const target = event.target;
    handler({ value: target && target.value != null ? String(target.value) : "", checked: !!(target && target.checked) });
  });
}

export function el(tag, attrs, children) {
  const listeners = [];
  const view = {
    dom: null,
    mount(parent, before) {
      const dom = document.createElement(tag);
      this.dom = dom;
      for (const item of attrs) {
        if (item.kind === "static") applyAttribute(dom, item.name, item.value);
        else if (item.kind === "live") applyAttribute(dom, item.name, item.value());
        else if (item.kind === "event") {
          const controller = new AbortController();
          dom.addEventListener(item.name, item.value, { signal: controller.signal });
          listeners.push(controller);
        }
      }
      for (const child of children) child.mount(dom, null);
      parent.insertBefore(dom, before);
    },
    update() {
      for (const item of attrs) {
        if (item.kind === "live") applyAttribute(this.dom, item.name, item.value());
      }
      for (const child of children) child.update();
    },
    dispose() {
      for (const controller of listeners) controller.abort();
      for (const child of children) child.dispose();
      if (this.dom) this.dom.remove();
    },
  };
  return view;
}

export function frag(children) {
  return {
    children,
    mount(parent, before) {
      for (const child of children) child.mount(parent, before);
    },
    update() {
      for (const child of children) child.update();
    },
    dispose() {
      for (const child of children) child.dispose();
    },
  };
}

export function branch(test, buildThen, buildElse) {
  return {
    current: null,
    active: null,
    mount(parent, before) {
      const start = document.createComment("g:if");
      const end = document.createComment("g:if:end");
      this.start = start;
      this.end = end;
      parent.insertBefore(start, before);
      parent.insertBefore(end, before);
      this.parent = parent;
      this.buildThen = buildThen;
      this.buildElse = buildElse;
      this.set(test() ? "then" : "else", buildThen, buildElse);
    },
    set(next, buildThen, buildElse) {
      if (this.current === next) return;
      if (this.current && this.currentView) {
        this.currentView.dispose();
        this.currentView = null;
      }
      this.current = next;
      const view = next === "then" ? buildThen() : buildElse();
      this.currentView = view;
      view.mount(this.parent, this.end);
    },
    update() {
      this.set(test() ? "then" : "else", this.buildThen, this.buildElse);
      if (this.currentView) this.currentView.update();
    },
    dispose() {
      if (this.currentView) this.currentView.dispose();
      this.currentView = null;
      if (this.start) this.start.remove();
      if (this.end) this.end.remove();
    },
  };
}


export function row(root, set) {
  return {
    mount(parent, before) {
      root.mount(parent, before);
    },
    updateItem(nextItem, nextIndex) {
      set(nextItem, nextIndex);
      root.update();
    },
    dispose() {
      root.dispose();
    },
  };
}

export function each(getItems, buildRow) {
  return {
    rows: [],
    mount(parent, before) {
      this.parent = parent;
      this.start = document.createComment("g:each");
      this.end = document.createComment("g:each:end");
      parent.insertBefore(this.start, before);
      parent.insertBefore(this.end, before);
      this.refresh();
    },
    addRow(item, index) {
      const start = document.createComment("g:row");
      const end = document.createComment("g:row:end");
      this.parent.insertBefore(start, this.end);
      this.parent.insertBefore(end, this.end);
      const view = buildRow(item, index);
      view.mount(this.parent, end);
      const entry = { start, end, view };
      this.rows.push(entry);
      return entry;
    },
    removeRow(entry) {
      entry.view.dispose();
      entry.start.remove();
      entry.end.remove();
    },
    refresh() {
      const items = getItems() || [];
      while (this.rows.length > items.length) {
        const entry = this.rows.pop();
        this.removeRow(entry);
      }
      for (let i = 0; i < items.length; i++) {
        if (i < this.rows.length) this.rows[i].view.updateItem(items[i], i);
        else this.addRow(items[i], i);
      }
    },
    update() {
      this.refresh();
    },
    dispose() {
      for (const entry of this.rows) this.removeRow(entry);
      this.rows = [];
      if (this.start) this.start.remove();
      if (this.end) this.end.remove();
    },
  };
}

export function model(root, set) {
  return {
    mount(parent, before) {
      root.mount(parent, before);
    },
    update(next) {
      set(next);
      root.update();
    },
    dispose() {
      root.dispose();
    },
  };
}

export function mount({ root, initial, init, update, view }) {
  let modelValue = initial !== undefined ? initial : init();
  let current = null;
  let disposed = false;
  const queue = [];
  let draining = false;
  const controllers = new Set();
  const timers = new Set();

  function runCommand(cmd) {
    if (!cmd || disposed) return;
    if (cmd.kind === "none") return;
    if (cmd.kind === "batch") {
      for (const child of cmd.cmds || []) runCommand(child);
      return;
    }
    if (cmd.kind === "after") {
      const timer = setTimeout(() => {
        timers.delete(timer);
        if (!disposed) env.send(cmd.msg);
      }, Math.max(0, Number(cmd.ms) || 0));
      timers.add(timer);
      return;
    }
    if (cmd.kind === "call") {
      const controller = new AbortController();
      controllers.add(controller);
      fetch(`/rpc/${encodeURIComponent(cmd.name)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cmd.args ?? {}),
        signal: controller.signal,
      })
        .then(async (response) => {
          let payload = null;
          try {
            payload = await response.json();
          } catch (_) {}
          if (disposed) return;
          if (!response.ok || (payload && payload.error)) {
            const detail = (payload && payload.error) || {};
            const message = detail.message || `request failed with ${response.status}`;
            const msg = cmd.onFailure({ status: response.status, message });
            if (msg !== undefined) env.send(msg);
            return;
          }
          const msg = cmd.onSuccess(payload ? payload.result : null);
          if (msg !== undefined) env.send(msg);
        })
        .catch((error) => {
          if (disposed || (error && error.name === "AbortError")) return;
          const msg = cmd.onFailure({ status: 0, message: String(error && error.message ? error.message : error) });
          if (msg !== undefined) env.send(msg);
        })
        .finally(() => controllers.delete(controller));
      return;
    }
  }

  function apply(msg) {
    const next = update(modelValue, msg);
    if (
      next &&
      typeof next === "object" &&
      Object.prototype.hasOwnProperty.call(next, "model") &&
      Object.prototype.hasOwnProperty.call(next, "cmd")
    ) {
      modelValue = next.model;
      runCommand(next.cmd);
    } else {
      modelValue = next;
    }
    if (current) current.update(modelValue);
  }

  const env = {
    send(msg) {
      if (disposed) return;
      queue.push(msg);
      if (draining) return;
      draining = true;
      try {
        while (queue.length) apply(queue.shift());
      } catch (error) {
        console.error("gothic update failed", error);
        throw error;
      } finally {
        draining = false;
      }
    },
  };

  current = view(env, modelValue);
  root.replaceChildren();
  current.mount(root, null);

  return {
    send: env.send,
    get model() {
      return modelValue;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const controller of controllers) controller.abort();
      controllers.clear();
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      if (current) current.dispose();
      root.replaceChildren();
    },
  };
}
