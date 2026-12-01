import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Prompt } from "../shared/models/prompt";
import { seedPrompts } from "../shared/seedPrompts";
import { db } from "../shared/storage/db";
import { createPromptFromCommand, promptRepository } from "../shared/storage/promptRepository";

const describeWithIndexedDb = "indexedDB" in globalThis ? describe : describe.skip;

function testPrompt(id: string, command: string, aliases: string[] = []): Prompt {
  return {
    ...createPromptFromCommand(command),
    id,
    title: id,
    aliases,
    versions: [
      {
        id: "v1",
        promptId: id,
        label: "Original",
        content: `Body for ${id}`,
        changelog: "Created prompt",
        createdAt: "2026-01-01T00:00:00.000Z",
        createdBy: "local user",
        isDefault: true
      }
    ],
    variants: [],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    usageCount: 0
  };
}

describeWithIndexedDb("prompt repository storage hardening", () => {
  beforeEach(async () => {
    vi.mocked(chrome.storage.local.set).mockClear();
    db.close();
    await db.delete();
    await db.open();
  });

  it("does not duplicate seed prompts under concurrent ensureSeeded calls", async () => {
    await Promise.all(Array.from({ length: 8 }, () => promptRepository.ensureSeeded()));

    expect(await db.prompts.count()).toBe(seedPrompts.length);
    expect(await db.meta.get("seeded")).toMatchObject({ key: "seeded", value: true });
  });

  it("rejects concurrent command collisions atomically", async () => {
    const first = testPrompt("first", "/same");
    const second = testPrompt("second", "/same");

    const results = await Promise.allSettled([
      promptRepository.save(first, { minorEdit: true }),
      promptRepository.save(second, { minorEdit: true })
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    expect(await db.prompts.where("commandTokens").equals("/same").count()).toBe(1);
  });

  it("checks alias and command collisions through the command token index", async () => {
    await promptRepository.save(testPrompt("first", "/first", ["/shared"]), { minorEdit: true });

    await expect(promptRepository.save(testPrompt("second", "/shared"), { minorEdit: true })).rejects.toThrow(
      /Command collision/
    );
  });

  it("sums concurrent recordUsage calls", async () => {
    const prompt = await promptRepository.save(testPrompt("usage", "/usage"), { minorEdit: true });

    await Promise.all(Array.from({ length: 25 }, () => promptRepository.recordUsage(prompt.id, "example.com")));

    const saved = await promptRepository.get(prompt.id);
    expect(saved?.usageCount).toBe(25);
    expect(saved?.useCount).toBe(25);
    expect(saved?.hostUseStats?.["example.com"].useCount).toBe(25);
  });
  it("rejects stale and deleted guarded saves without mutating the remote record", async () => {
    const original = await promptRepository.save(testPrompt("guard", "/guard"), { minorEdit: true });
    await promptRepository.save({ ...original, title: "Remote" }, { content: "Remote v2" });
    const remote = await promptRepository.get(original.id);
    vi.mocked(chrome.storage.local.set).mockClear();
    await expect(promptRepository.save({ ...original, title: "Local" }, { expectedPrompt: original, content: "Local v2" })).rejects.toThrow("changed since editing began");
    expect(await promptRepository.get(original.id)).toEqual(remote);
    expect(chrome.storage.local.set).not.toHaveBeenCalled();
    await promptRepository.delete(original.id);
    await expect(promptRepository.save(original, { expectedPrompt: original })).rejects.toThrow("changed since editing began");
    expect(await promptRepository.get(original.id)).toBeUndefined();
  });

  it("allows guarded authoring after usage and preserves live usage", async () => {
    const original = await promptRepository.save(testPrompt("guard-usage", "/guard-usage"), { minorEdit: true });
    await promptRepository.recordUsage(original.id, "example.com");
    const before = await promptRepository.get(original.id);
    const saved = await promptRepository.save({ ...original, title: "Edited" }, { expectedPrompt: original, content: "Edited body" });
    expect(saved).toMatchObject({ title: "Edited", usageCount: before!.usageCount, useCount: before!.useCount, lastUsedAt: before!.lastUsedAt, hostUseStats: before!.hostUseStats });
  });

  it("creates exactly once under expected absence and keeps committed acknowledgements after notification failure", async () => {
    const prompt = testPrompt("first-create", "/first-create");
    const created = await promptRepository.save(prompt, { expectedPrompt: null, content: "" });
    expect(created).toMatchObject({ refreshNeeded: false, prompt: { id: prompt.id, versions: [{ id: "v1", content: "" }] } });
    const before = await promptRepository.get(prompt.id);
    vi.mocked(chrome.storage.local.set).mockClear();
    await expect(promptRepository.save({ ...prompt, title: "Overwrite" }, { expectedPrompt: null, content: "Changed" })).rejects.toThrow("identity is already saved");
    expect(await promptRepository.get(prompt.id)).toEqual(before);
    expect(chrome.storage.local.set).not.toHaveBeenCalled();

    vi.mocked(chrome.storage.local.set).mockRejectedValueOnce(new Error("Notification failed"));
    const second = await promptRepository.save(testPrompt("second-create", "/second-create"), { expectedPrompt: null, content: "Committed" });
    expect(second).toMatchObject({ refreshNeeded: true, prompt: { id: "second-create", versions: [{ id: "v1", content: "Committed" }] } });
    expect(await promptRepository.get("second-create")).toEqual(second.prompt);
  });

  it("checks command and alias ownership in the first-save transaction", async () => {
    const first = testPrompt("one", "/competing", ["/shared-create"]);
    const second = testPrompt("two", "/competing");
    const results = await Promise.allSettled([
      promptRepository.save(first, { expectedPrompt: null, content: "One" }),
      promptRepository.save(second, { expectedPrompt: null, content: "Two" })
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    const winner = await db.prompts.toArray();
    const occupied = winner[0].command;
    await expect(promptRepository.save(testPrompt("three", "/other", [occupied.toUpperCase()]), { expectedPrompt: null })).rejects.toThrow("Command collision");
    expect(await db.prompts.count()).toBe(1);
  });

});
