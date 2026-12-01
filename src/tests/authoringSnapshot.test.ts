import { describe, expect, it } from "vitest";
import { authoringSnapshot, createPromptFromCommand } from "../shared/storage/promptRepository";

describe("guarded editor authoring identity", () => {
  it("ignores usage, key order and updatedAt without hiding same-timestamp authoring", () => {
    const base = createPromptFromCommand("/guard");
    base.variables = { subject: { name: "subject", required: true, inputKind: "text" } };
    const reordered = { ...base, updatedAt: "later", usageCount: 9, useCount: 9, lastUsedAt: "now", hostUseStats: { host: { useCount: 9 } }, variables: { subject: { inputKind: "text" as const, required: true, name: "subject" } } };
    expect(authoringSnapshot(reordered)).toBe(authoringSnapshot(base));
    expect(authoringSnapshot({ ...base, title: "Changed", updatedAt: base.updatedAt })).not.toBe(authoringSnapshot(base));
    expect(authoringSnapshot({ ...base, versions: base.versions.map((v) => ({ ...v, content: "Changed" })) })).not.toBe(authoringSnapshot(base));
  });
});
