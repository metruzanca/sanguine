import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const servers = [];
let debugPort = 9333;

function chromePath() {
  for (const candidate of [
    process.env.CHROME,
    "google-chrome",
    "chromium",
    "chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ]) {
    if (!candidate) continue;
    if (candidate.includes("/") && existsSync(candidate)) return candidate;
    if (!candidate.includes("/")) return candidate;
  }
  throw new Error("set CHROME to a Chrome or Chromium binary");
}

async function waitFor(check, label, timeout = 8000) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    try {
      const value = await check();
      if (value) return value;
    } catch (error) {
      last = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`timed out waiting for ${label}${last ? `: ${last.message}` : ""}`);
}

async function startServer(relative, port) {
  const child = spawn(join(root, relative), [], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  servers.push(child);
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stderr.on("data", (chunk) => (output += chunk));
  await waitFor(
    async () => {
      if (child.exitCode !== null) throw new Error(`${relative} exited with ${child.exitCode}: ${output}`);
      const response = await fetch(`http://127.0.0.1:${port}/`);
      return response.ok;
    },
    `${relative} on ${port}`,
  );
  return child;
}

async function withPage(url, run) {
  const port = debugPort++;
  const profile = mkdtempSync(join(tmpdir(), "gothic-chrome-"));
  const chrome = spawn(
    chromePath(),
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      url,
    ],
    { stdio: ["ignore", "ignore", "ignore"] },
  );
  let ws;
  try {
    const target = await waitFor(async () => {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      return targets.find((item) => item.type === "page" && item.url.startsWith("http://127.0.0.1"));
    }, "a Chrome page target");

    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", reject, { once: true });
    });

    let nextId = 1;
    const pending = new Map();
    ws.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id && pending.has(message.id)) {
        const { resolve, reject } = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      }
    });

    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });

    const evaluate = async (expression) => {
      const result = await send("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      }
      return result.result.value;
    };

    await waitFor(
      async () => (await evaluate("document.getElementById('app')?.getAttribute('data-gothic-hydrated') ?? null")) !== null,
      `hydration at ${url}`,
    );
    await run(evaluate);
  } finally {
    try {
      ws?.close();
    } catch (_) {}
    chrome.kill("SIGKILL");
    await new Promise((resolve) => setTimeout(resolve, 80));
    try {
      rmSync(profile, { recursive: true, force: true });
    } catch (_) {}
  }
}

const tests = [];
function test(name, fn) {
  tests.push([name, fn]);
}

test("counter hydrates and handles clicks", async () => {
  await withPage("http://127.0.0.1:8080/", async (evaluate) => {
    const result = await evaluate(`(() => {
      const before = document.querySelector('p').textContent;
      const hydrated = document.getElementById('app').getAttribute('data-gothic-hydrated');
      document.querySelector('[aria-label="increment"]').click();
      document.querySelector('[aria-label="increment"]').click();
      document.querySelector('[aria-label="decrement"]').click();
      return { before, after: document.querySelector('p').textContent, hydrated };
    })()`);
    assert.deepEqual(result, { before: "0", after: "1", hydrated: "true" });
  });
});

test("todo hydrates, adds, toggles and updates its list", async () => {
  await withPage("http://127.0.0.1:8081/", async (evaluate) => {
    const result = await evaluate(`(() => {
      const input = document.querySelector('input');
      input.value = 'write compiler';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('.composer button').click();
      document.querySelector('.items button').click();
      return {
        hydrated: document.getElementById('app').getAttribute('data-gothic-hydrated'),
        text: document.querySelector('.items li').textContent,
        empty: !!document.querySelector('.empty'),
        draft: input.value,
      };
    })()`);
    assert.equal(result.hydrated, "true");
    assert.match(result.text, /write compiler/);
    assert.match(result.text, /done/);
    assert.equal(result.empty, false);
    assert.equal(result.draft, "");
  });
});

test("greet calls a typed blood procedure", async () => {
  await withPage("http://127.0.0.1:8082/", async (evaluate) => {
    const result = await evaluate(`(async () => {
      const input = document.querySelector('input');
      input.value = 'Ada';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('button').click();
      const deadline = Date.now() + 3000;
      while (Date.now() < deadline && !document.querySelector('.reply').textContent.startsWith('Hello')) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      return {
        hydrated: document.getElementById('app').getAttribute('data-gothic-hydrated'),
        reply: document.querySelector('.reply').textContent,
      };
    })()`);
    assert.deepEqual(result, { hydrated: "true", reply: "Hello, Ada!" });
  });
});

test("each route loads only its own client entry", async () => {
  await withPage("http://127.0.0.1:8083/", async (evaluate) => {
    const result = await evaluate(`(() => {
      const buttons = document.querySelectorAll('main.counter button');
      buttons[1].click();
      buttons[1].click();
      return {
        hydrated: document.getElementById('app').getAttribute('data-gothic-hydrated'),
        count: document.querySelector('p').textContent,
        resources: performance.getEntriesByType('resource')
          .map((entry) => entry.name)
          .filter((name) => name.includes('/assets/'))
          .map((name) => name.split('/').pop())
          .sort(),
        wasm: performance.getEntriesByType('resource').filter((entry) => entry.name.endsWith('.wasm')).length,
      };
    })()`);
    assert.deepEqual(result, {
      hydrated: "true",
      count: "2",
      resources: ["counter.js", "runtime.js"],
      wasm: 0,
    });
  });

  await withPage("http://127.0.0.1:8083/tasks", async (evaluate) => {
    const result = await evaluate(`(() => {
      const input = document.querySelector('input');
      input.value = 'split the bundle';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('.composer button').click();
      return {
        hydrated: document.getElementById('app').getAttribute('data-gothic-hydrated'),
        task: document.querySelector('.items li span').textContent,
        resources: performance.getEntriesByType('resource')
          .map((entry) => entry.name)
          .filter((name) => name.includes('/assets/'))
          .map((name) => name.split('/').pop())
          .sort(),
      };
    })()`);
    assert.deepEqual(result, {
      hydrated: "true",
      task: "split the bundle",
      resources: ["runtime.js", "todo.js"],
    });
  });
});

try {
  await Promise.all([
    startServer("bin/counter-server", 8080),
    startServer("bin/todo-server", 8081),
    startServer("bin/greet-server", 8082),
    startServer("bin/site-server", 8083),
  ]);
  for (const [name, fn] of tests) {
    await fn();
    console.log(`ok ${name}`);
  }
} finally {
  for (const server of servers) server.kill("SIGKILL");
}
