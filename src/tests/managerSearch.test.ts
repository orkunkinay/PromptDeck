import { describe, expect, it } from "vitest";
import { searchManagerPrompts } from "../options/searchManagerPrompts";
import type { Prompt } from "../shared/models/prompt";
import { searchPrompts } from "../shared/search/fuzzySearch";
import { seedPrompts } from "../shared/seedPrompts";

function fixture(id: string, title: string, content: string): Prompt {
  const base = seedPrompts[0];
  return {
    ...base,
    id,
    title,
    command: `/${id}`,
    aliases: [],
    tags: [],
    description: "",
    favorite: false,
    useCount: 0,
    usageCount: 0,
    lastUsedAt: undefined,
    defaultVersionId: "v1",
    body: "stale coral instruction",
    versions: [{ ...base.versions[0], id: "v1", promptId: id, content }],
    variants: [{ ...base.variants[0], id: "brief", promptId: id, name: "Brief", suffix: "brief", content: "variant amber instruction" }]
  };
}

describe("manager phrase search", () => {
  it("appends literal effective-default matches without changing metadata ranking", () => {
    const titleMatch = fixture("title", "Risk review", "Metadata control");
    const contentMatch = fixture("content", "Plan", "Perform a RISK\n\treview of [a+b] options.");
    const secondMatch = fixture("second", "Zebra", "Perform a risk review of other options.");
    const prompts = [secondMatch, contentMatch, titleMatch];
    const metadata = searchPrompts(prompts, "risk review");
    const results = searchManagerPrompts(prompts, "risk review");

    expect(results.slice(0, metadata.length)).toEqual(metadata);
    expect(results.slice(metadata.length).map(({ prompt, reason }) => ({ id: prompt.id, reason }))).toEqual([
      { id: "content", reason: "content" },
      { id: "second", reason: "content" }
    ]);
    expect(searchManagerPrompts(prompts, "review of [a+b]").map(({ prompt }) => prompt.id)).toEqual(["content"]);
    expect(searchManagerPrompts(prompts, "review of aaab")).toEqual([]);
  });

  it("excludes stale bodies, variants and historical versions, and repairs a missing default", () => {
    const prompt = fixture("versioned", "Version control", "archived cobalt instruction");
    prompt.versions.push({ ...prompt.versions[0], id: "v2", content: "current silver instruction" });
    prompt.defaultVersionId = "v2";
    for (const query of ["archived cobalt", "variant amber", "stale coral"]) {
      expect(searchManagerPrompts([prompt], query)).toEqual([]);
    }
    expect(searchManagerPrompts([prompt], "current silver")[0].prompt.id).toBe(prompt.id);
    prompt.defaultVersionId = "missing";
    expect(searchManagerPrompts([prompt], "archived cobalt")[0].prompt.id).toBe(prompt.id);
  });

  it("retains shared-search behavior for commands, single tokens, empty input and misses", () => {
    const prompt = fixture("review", "Control", "Hidden dependencies and assumptions.");
    for (const query of ["", " ", "/", "/review", "dependencies", "/hidden dependencies", "no matching phrase"]) {
      expect(searchManagerPrompts([prompt], query)).toEqual(searchPrompts([prompt], query));
    }
    expect(searchPrompts([prompt], "hidden dependencies")).toEqual([]);
    expect(searchManagerPrompts([prompt], "hidden dependencies")).toHaveLength(1);
  });
});
