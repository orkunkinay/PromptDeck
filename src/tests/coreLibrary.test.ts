import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PromptLibrary } from "../core/library";
import { defaultSettings } from "../shared/settings/defaultSettings";
import { createBackup } from "../shared/backup";
import { seedPrompts } from "../shared/seedPrompts";
import type { Prompt } from "../shared/models/prompt";

let tmpDir: string;
let libPath: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "promptdeck-lib-"));
  libPath = path.join(tmpDir, "library.json");
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function newPrompt(id: string, command: string): Prompt {
  const now = "2026-01-01T00:00:00.000Z";
  return {
    id,
    title: id,
    command,
    aliases: [],
    tags: [],
    description: "",
    defaultVersionId: "v1",
    versions: [{ id: "v1", promptId: id, label: "Original", content: `body ${id}`, changelog: "", createdAt: now, createdBy: "local user", isDefault: true }],
    variants: [],
    variables: {},
    createdAt: now,
    updatedAt: now,
    usageCount: 0
  };
}

describe("PromptLibrary", () => {
  it("lists seeded prompts on first use", () => {
    const library = new PromptLibrary({ path: libPath });
    expect(library.list().length).toBe(seedPrompts.length);
  });

  it("imports a backup and exposes the new prompt", () => {
    const library = new PromptLibrary({ path: libPath });
    const backup = createBackup([newPrompt("commit-message", "/commit-message")]);
    const result = library.importBackup(backup, "merge-safe");
    expect(result.importedPromptCount).toBe(1);
    expect(library.resolve("/commit-message")?.resolved.content).toBe("body commit-message");
  });

  it("round-trips through export and import into a fresh library", () => {
    const source = new PromptLibrary({ path: libPath });
    source.importBackup(createBackup([newPrompt("a", "/a")]), "merge-safe");
    const exported = JSON.parse(source.exportBackupString());

    const targetPath = path.join(tmpDir, "target.json");
    const target = new PromptLibrary({ path: targetPath, seed: false });
    target.importBackup(exported, "replace");
    expect(target.list().some((prompt) => prompt.command === "/a")).toBe(true);
  });

  it("records usage by incrementing usageCount", () => {
    const library = new PromptLibrary({ path: libPath });
    const id = library.list()[0].id;
    library.recordUsage(id);
    expect(library.list().find((prompt) => prompt.id === id)?.usageCount).toBe(1);
  });

  it("derives both usage increments from the same saved state", () => {
    const library = new PromptLibrary({ path: libPath, seed: false });
    const prompt = library.addPrompt({ command: "/counted-once", content: "One reuse" });
    for (const expected of [1, 2]) {
      library.recordUsage(prompt.id);
      expect(library.list()[0]).toMatchObject({ usageCount: expected, useCount: expected });
    }
  });

  it("keeps a missing usage update byte-preserving and skips only contention", () => {
    const library = new PromptLibrary({ path: libPath });
    const prompt = library.list()[0];
    const before = fs.readFileSync(libPath, "utf8");
    library.recordUsage("missing-prompt");
    expect(fs.readFileSync(libPath, "utf8")).toBe(before);

    library.store.transaction(() => {
      expect(() => library.recordUsage(prompt.id)).not.toThrow();
      expect(fs.readFileSync(libPath, "utf8")).toBe(before);
    });

    fs.writeFileSync(libPath, "{invalid", "utf8");
    expect(() => library.recordUsage(prompt.id)).toThrow(/not valid JSON/);
  });

  it("rejects an expected edit without initializing a removed library", () => {
    const library = new PromptLibrary({ path: libPath });
    const expected = library.addPrompt({ command: "/expected-editor", content: "Saved before editing" });
    fs.unlinkSync(libPath);
    expect(() => library.updatePrompt(expected.command, { content: "Later draft" }, { expectedPrompt: expected })).toThrow(/changed since the editor opened/);
    expect(fs.existsSync(libPath)).toBe(false);
  });

  it("rejects confirmed removal from a missing library without initializing it", () => {
    const library = new PromptLibrary({ path: libPath });
    const expected = library.addPrompt({ command: "/confirmed-remove", content: "Saved body" });
    fs.unlinkSync(libPath);
    expect(() => library.removePrompt(expected.command, { expectedPrompt: expected })).toThrow(/confirm deletion again/);
    expect(fs.existsSync(libPath)).toBe(false);
  });

  it("reports a missing library without initializing it", () => {
    const directory = path.join(tmpDir, "diagnostic-preview");
    const library = new PromptLibrary({ path: path.join(directory, "library.json") });
    const report = library.doctor();
    expect(report.libraryExists).toBe(false);
    expect(report.promptCount).toBe(seedPrompts.length);
    expect(fs.existsSync(directory)).toBe(false);
    expect(library.list()).toHaveLength(seedPrompts.length);
    expect(fs.existsSync(library.path)).toBe(true);
  });

  it("reports doctor info", () => {
    const library = new PromptLibrary({ path: libPath });
    const report = library.doctor();
    expect(report.libraryPath).toBe(libPath);
    expect(report.promptCount).toBe(seedPrompts.length);
    expect(report.schemaVersion).toBe(1);
  });

  it("previews first-use imports without creating either seeded or seedless libraries", () => {
    const backup = createBackup([newPrompt("preview", "/preview")]);
    for (const seed of [true, false]) {
      const directory = path.join(tmpDir, seed ? "seeded-preview" : "empty-preview");
      const library = new PromptLibrary({ path: path.join(directory, "library.json"), seed });
      const preview = library.planImport(backup);
      expect(preview.plan.summary.newPromptCount).toBe(1);
      expect(fs.existsSync(directory)).toBe(false);
      expect(library.store.readSnapshot().prompts).toHaveLength(seed ? seedPrompts.length : 0);
      expect(fs.existsSync(directory)).toBe(false);
    }
  });

  it("rejects an invalid backup", () => {
    const library = new PromptLibrary({ path: libPath });
    expect(() => library.importBackup({ kind: "nope" }, "merge-safe")).toThrow();
  });

  it("adds, edits, and removes a prompt with collision enforcement", () => {
    const library = new PromptLibrary({ path: libPath, seed: false });
    const added = library.addPrompt({ command: "standup", content: "Standup for {{day}}", aliases: ["su"] });
    expect(added.command).toBe("/standup");
    expect(Object.keys(added.variables)).toContain("day");

    // Collision on the alias is rejected.
    expect(() => library.addPrompt({ command: "other", aliases: ["su"] })).toThrow(/collision/i);

    const edited = library.updatePrompt("standup", { content: "New body", description: "Daily" });
    expect(edited.versions.length).toBe(2);
    expect(edited.description).toBe("Daily");

    const inPlace = library.updatePrompt("standup", { content: "Patched", minor: true });
    expect(inPlace.versions.length).toBe(2);
    expect(library.resolve("standup")?.resolved.content).toBe("Patched");

    const removed = library.removePrompt("su");
    expect(removed.id).toBe("standup");
    expect(library.list()).toHaveLength(0);
  });

  it("plans an import without writing", () => {
    const library = new PromptLibrary({ path: libPath, seed: false });
    const backup = createBackup([newPrompt("x", "/x")]);
    const { plan } = library.planImport(backup);
    expect(plan.summary.newPromptCount).toBe(1);
    expect(library.list()).toHaveLength(0); // unchanged
  });
});


describe("settings-only restore", () => {
  it("previews without initialization and refuses other modes before first use", () => {
    const library = new PromptLibrary({ path: libPath, seed: false });
    const backup = createBackup([], { ...defaultSettings, theme: "dark", trigger: "::" });
    expect(library.planImport(backup, "merge-update").plan.summary.promptCount).toBe(0);
    expect(fs.existsSync(libPath)).toBe(false);
    for (const mode of ["merge-safe", "replace"] as const) {
      expect(() => library.planImport(backup, mode)).toThrow(/merge-update/);
      expect(() => library.importBackup(backup, mode)).toThrow(/merge-update/);
      expect(fs.existsSync(libPath)).toBe(false);
    }
  });

  it("keeps raw supported legacy prompt records and unknown library fields exact", () => {
    const rawPrompt = {
      id: "legacy", title: "Legacy", command: "/legacy", defaultVersionId: "v1",
      versions: [{ id: "v1", content: "saved ${value}" }],
      body: "independent legacy body", variables: {}, legacyField: { keep: true }
    };
    const raw = { kind: "promptdeck.library", schemaVersion: 1, updatedAt: "2026-01-01T00:00:00.000Z",
      prompts: [rawPrompt], settings: defaultSettings, futureLibraryField: ["preserved"] };
    fs.writeFileSync(libPath, JSON.stringify(raw));
    const library = new PromptLibrary({ path: libPath, seed: false });
    const settings = { ...defaultSettings, trigger: "::" };
    library.importBackup(createBackup([], settings), "merge-update");
    const after = JSON.parse(fs.readFileSync(libPath, "utf8"));
    expect(after.prompts).toEqual(raw.prompts);
    expect(after.futureLibraryField).toEqual(raw.futureLibraryField);
    expect(after.settings).toEqual(settings);
  });

  it("restores settings while preserving every stored prompt and historical version", () => {
    const library = new PromptLibrary({ path: libPath, seed: false });
    library.addPrompt({ command: "/kept", content: "original" });
    library.updatePrompt("/kept", { content: "current" });
    const before = JSON.parse(fs.readFileSync(libPath, "utf8"));
    const settings = { ...defaultSettings, theme: "dark" as const, trigger: "::", insertionMode: "ask" as const };
    const result = library.importBackup(createBackup([], settings), "merge-update");
    const after = JSON.parse(fs.readFileSync(libPath, "utf8"));
    expect(result.settingsOnly).toBe(true);
    expect(after.prompts).toEqual(before.prompts);
    expect(after.settings).toEqual(settings);
  });
});
