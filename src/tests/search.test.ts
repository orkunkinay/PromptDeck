import { describe, expect, it } from "vitest";
import { searchPrompts } from "../shared/search/fuzzySearch";
import { seedPrompts } from "../shared/seedPrompts";

describe("fuzzy search", () => {
  it("ranks exact command matches first", () => {
    const results = searchPrompts(seedPrompts, "/paper-reading");
    expect(results[0].prompt.command).toBe("/paper-reading");
  });

  it("finds aliases, titles, tags, and descriptions", () => {
    expect(searchPrompts(seedPrompts, "/paper")[0].prompt.id).toBe("paper-reading");
    expect(searchPrompts(seedPrompts, "chapter")[0].prompt.id).toBe("summarize-chapter");
    expect(searchPrompts(seedPrompts, "engineering")[0].prompt.id).toBe("coding-agent-prod");
  });

  it("uses preference boosts only for matches or empty queries", () => {
    const target = seedPrompts.find((prompt) => prompt.id === "paper-reading")!;
    const boosted = {
      ...seedPrompts.find((prompt) => prompt.id === "coding-agent-prod")!,
      favorite: true,
      useCount: 20,
      lastUsedAt: new Date().toISOString(),
      hostUseStats: { "example.com": { useCount: 12 } }
    };
    const prompts = [target, boosted];

    expect(searchPrompts(prompts, "qqzx-rsi-404", "example.com")).toEqual([]);
    expect(searchPrompts(prompts, "paper", "example.com").map(({ prompt }) => prompt.id)).toEqual([target.id]);
    expect(searchPrompts(prompts, "", "example.com")[0].prompt.id).toBe(boosted.id);
    expect(searchPrompts(prompts, "/", "example.com")[0].prompt.id).toBe(boosted.id);
  });
});
