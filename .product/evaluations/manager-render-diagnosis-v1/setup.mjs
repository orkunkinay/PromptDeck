import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { createServer } from "node:http";

export const hash = bytes => createHash("sha256").update(bytes).digest("hex");

export async function readPackage(directory, expectedHashes) {
  const files = new Map();
  async function visit(relative) {
    for (const entry of await fs.readdir(path.join(directory, relative), { withFileTypes: true })) {
      const name = path.posix.join(relative, entry.name);
      if (entry.isSymbolicLink()) throw new Error(`Package symlink is outside this diagnostic contract: ${name}`);
      if (entry.isDirectory()) await visit(name);
      else if (entry.isFile()) {
        const bytes = await fs.readFile(path.join(directory, name));
        files.set(name, { bytes, sha256: hash(bytes) });
      }
    }
  }
  await visit("");
  for (const [name, digest] of Object.entries(expectedHashes)) {
    if (files.get(name)?.sha256 !== digest) throw new Error(`Accepted package digest mismatch: ${name}`);
  }
  const manifest = [...files.entries()].sort(([left], [right]) => left.localeCompare(right))
    .map(([name, file]) => ({ name, size: file.bytes.length, sha256: file.sha256 }));
  return { files, manifest, manifestSha256: hash(JSON.stringify(manifest)) };
}

export async function servePackage(files) {
  const mime = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8", ".json": "application/json", ".woff2": "font/woff2",
    ".png": "image/png", ".svg": "image/svg+xml"
  };
  const requests = [];
  const errors = [];
  const server = createServer((request, response) => {
    let name;
    try { name = decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname).replace(/^\//, ""); }
    catch { response.writeHead(400).end(); return; }
    const file = files.get(name);
    requests.push({ method: request.method, name, status: file ? 200 : 404 });
    response.setHeader("Cache-Control", "no-store");
    if (!file) { response.writeHead(404).end(); return; }
    response.setHeader("Content-Type", mime[path.extname(name)] || "application/octet-stream");
    response.end(file.bytes);
  });
  server.on("error", error => errors.push(String(error)));
  await new Promise((resolve, reject) => {
    const bindError = error => reject(error);
    server.once("error", bindError);
    server.listen(0, "127.0.0.1", () => { server.off("error", bindError); resolve(); });
  });
  return { server, requests, errors, origin: `http://127.0.0.1:${server.address().port}` };
}

export async function installRuntime(context, prompts) {
  await context.addInitScript(data => {
    const calls = [];
    const faults = [];
    const settings = {
      schemaVersion: 1, theme: "light", trigger: ";;", insertionMode: "prefer-direct",
      disabledHosts: [], favoritePromptIdsByHost: {}, rememberVariableValues: true, telemetryEnabled: false
    };
    const fail = method => {
      faults.push(method);
      throw new Error(`Unexpected mutation in owned read-only runtime: ${method}`);
    };
    window.__pd062Runtime = { calls, faults };
    window.chrome = {
      runtime: {
        lastError: undefined,
        onMessage: { addListener() {}, removeListener() {} },
        sendMessage(message, callback) {
          calls.push({ type: message.type });
          if (message.type === "PROMPTS_LIST") callback({ ok: true, data: structuredClone(data) });
          else if (message.type === "SETTINGS_GET") callback({ ok: true, data: structuredClone(settings) });
          else {
            faults.push(message.type);
            callback({ ok: false, error: "Unexpected message in owned read-only runtime" });
          }
        }
      },
      storage: {
        onChanged: { addListener() {}, removeListener() {} },
        local: {
          async get(key, callback) { calls.push({ type: "storage.get", key }); const value = {}; callback?.(value); return value; },
          async getBytesInUse(key) { calls.push({ type: "storage.getBytesInUse", key }); return 0; },
          set() { fail("storage.set"); }, remove() { fail("storage.remove"); }, clear() { fail("storage.clear"); }
        }
      }
    };
  }, prompts);
}

export async function setMissingQuery(page, query) {
  await page.evaluate(value => {
    const input = document.querySelector('[aria-label="Search prompts"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }));
  }, query);
  await page.waitForFunction(value => {
    const input = document.querySelector('[aria-label="Search prompts"]');
    const owner = document.querySelector(".pd-sidebar-prompts > .space-y-1");
    return input?.value === value && owner && owner.querySelectorAll("button").length === 0;
  }, query);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}
