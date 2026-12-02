import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FileStore, LibraryBusyError, LIBRARY_KIND, createLibraryFile, normalizePrompt, type FileTransaction } from "../core/fileStore";
import { resolveDataDir, resolveLibraryPath } from "../core/paths";
import { clipboardCommand } from "../core/clipboard";
import type { Prompt } from "../shared/models/prompt";

let tmpDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "promptdeck-store-"));
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("path resolution", () => {
  it("prefers PROMPTDECK_LIBRARY over everything", () => {
    expect(resolveLibraryPath({ PROMPTDECK_LIBRARY: "/a/b.json" }, "linux")).toBe("/a/b.json");
  });

  it("uses PROMPTDECK_HOME directory", () => {
    expect(resolveLibraryPath({ PROMPTDECK_HOME: "/home/x/pd" }, "linux")).toBe("/home/x/pd/library.json");
  });

  it("uses XDG_DATA_HOME when set", () => {
    expect(resolveDataDir({ XDG_DATA_HOME: "/data" }, "linux")).toBe("/data/promptdeck");
  });

  it("uses APPDATA on Windows", () => {
    expect(resolveDataDir({ APPDATA: "C:\\Users\\x\\AppData\\Roaming" }, "win32")).toContain("PromptDeck");
  });
});

describe("FileStore", () => {
  it("seeds a new library on first load", () => {
    const store = new FileStore({ path: path.join(tmpDir, "library.json") });
    expect(store.exists()).toBe(false);
    const library = store.load();
    expect(library.kind).toBe(LIBRARY_KIND);
    expect(library.prompts.length).toBeGreaterThan(0);
    expect(store.exists()).toBe(true);
  });

  it("does not seed when seeding is disabled", () => {
    const store = new FileStore({ path: path.join(tmpDir, "library.json"), seed: false });
    expect(store.load().prompts).toHaveLength(0);
  });

  it("round-trips writes", () => {
    const store = new FileStore({ path: path.join(tmpDir, "library.json"), seed: false });
    const library = createLibraryFile([]);
    store.write(library);
    const reloaded = store.load();
    expect(reloaded.kind).toBe(LIBRARY_KIND);
  });

  it("leaves no temp files behind after writing", () => {
    const store = new FileStore({ path: path.join(tmpDir, "library.json") });
    store.load();
    store.write(createLibraryFile([]));
    const leftovers = fs.readdirSync(tmpDir).filter((name) => name.endsWith(".tmp"));
    expect(leftovers).toHaveLength(0);
  });

  it.skipIf(process.platform === "win32")("writes the library with private (0600) permissions", () => {
    const file = path.join(tmpDir, "library.json");
    const store = new FileStore({ path: file });
    store.load();
    const mode = fs.statSync(file).mode & 0o777;
    expect(mode).toBe(0o600);
  });

  it("keeps existing reads available and rejects nested writers until ownership ends", () => {
    const file = path.join(tmpDir, "library.json");
    const store = new FileStore({ path: file, seed: false });
    store.load();
    const peer = new FileStore({ path: file });
    const before = fs.readFileSync(file, "utf8");
    let captured: FileTransaction | undefined;

    store.transaction((transaction) => {
      captured = transaction;
      expect(peer.load().prompts).toEqual([]);
      expect(fs.readFileSync(file, "utf8")).toBe(before);
      expect(() => store.write(createLibraryFile([]))).toThrow(LibraryBusyError);
      expect(() => peer.write(createLibraryFile([]))).toThrow(LibraryBusyError);
    });

    expect(() => captured!.write(createLibraryFile([]))).toThrow(/already ended/);
    peer.write(createLibraryFile([]));
  });

  it("releases ownership after a callback error and rejects asynchronous callbacks", () => {
    const store = new FileStore({ path: path.join(tmpDir, "library.json"), seed: false });
    store.load();
    expect(() => store.transaction(() => { throw new Error("Failed mutation"); })).toThrow("Failed mutation");
    expect(() => store.transaction(() => Promise.resolve())).toThrow(/synchronous/);
    expect(() => store.write(createLibraryFile([]))).not.toThrow();
  });

  it("throws on invalid JSON", () => {
    const file = path.join(tmpDir, "library.json");
    fs.writeFileSync(file, "{not json", "utf8");
    const store = new FileStore({ path: file });
    expect(() => store.load()).toThrow(/not valid JSON/);
  });
});

describe("Darwin clipboard capability", () => {
  it.skipIf(process.platform === "win32")("inspects executable regular files without running the candidate", () => {
    const candidate = path.join(tmpDir, "pbcopy");
    const marker = path.join(tmpDir, "must-not-run");
    fs.writeFileSync(candidate, `#!/bin/sh\ntouch '${marker}'\n`, { mode: 0o600 });
    expect(clipboardCommand("darwin", { PATH: tmpDir })).toBeNull();
    fs.chmodSync(candidate, 0o700);
    expect(clipboardCommand("darwin", { PATH: tmpDir })).toEqual({ command: "pbcopy", args: [] });
    expect(fs.existsSync(marker)).toBe(false);
    fs.unlinkSync(candidate);
    fs.mkdirSync(candidate);
    expect(clipboardCommand("darwin", { PATH: tmpDir })).toBeNull();
  });
});

describe("normalizePrompt", () => {
  it("adds a leading slash to command and aliases and fills body/variables", () => {
    const prompt = {
      id: "p",
      title: "P",
      command: "p",
      aliases: ["alt"],
      tags: [],
      description: "",
      defaultVersionId: "v1",
      versions: [
        { id: "v1", promptId: "p", label: "L", content: "Hello {{name}}", changelog: "", createdAt: "", createdBy: "local user", isDefault: true }
      ],
      variants: [],
      variables: {},
      createdAt: "",
      updatedAt: "",
      usageCount: 0
    } as unknown as Prompt;
    const normalized = normalizePrompt(prompt);
    expect(normalized.command).toBe("/p");
    expect(normalized.aliases).toEqual(["/alt"]);
    expect(normalized.body).toBe("Hello {{name}}");
    expect(Object.keys(normalized.variables)).toContain("name");
  });
});
