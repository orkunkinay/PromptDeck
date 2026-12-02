import { describe, expect, it } from "vitest";
import {
  buildPromptPicks,
  buildPromptTree,
  duplicatePromptDocument,
  exactAliasCommand,
  promptCommandFromResourceName,
  promptResourceName
} from "../../extensions/vscode/src/adapter";
import { parsePromptDocument } from "../core/promptDocument";
import { seedPrompts } from "../shared/seedPrompts";

describe("vscode adapter buildPromptPicks", () => {
  const picks = buildPromptPicks(seedPrompts);

  it("includes a default pick for every prompt", () => {
    for (const prompt of seedPrompts) {
      expect(picks.some((pick) => pick.token === prompt.command)).toBe(true);
    }
  });

  it("adds an addressable pick for each variant", () => {
    const paper = seedPrompts.find((prompt) => prompt.id === "paper-reading")!;
    const variant = paper.variants[0];
    const pick = picks.find((candidate) => candidate.token === `${paper.command}:${variant.suffix}`);
    expect(pick).toBeTruthy();
    expect(pick?.label).toBe(`${paper.command}:${variant.suffix}`);
    expect(pick?.description).toContain(paper.title);
  });

  it("keeps aliases on the canonical parent with its description", () => {
    const paper = seedPrompts.find((prompt) => prompt.id === "paper-reading")!;
    const prompt = { ...paper, aliases: ["/review-paper", "/inspect-paper"], description: "Read a paper carefully" };
    const rows = buildPromptPicks([prompt]);
    const parent = rows.find((pick) => pick.token === prompt.command)!;

    expect(parent.label).toBe(prompt.command);
    expect(parent.description).toBe(prompt.title);
    expect(parent.detail).toBe("Read a paper carefully · Aliases /review-paper, /inspect-paper");
    expect(rows.filter((pick) => pick.detail?.includes("/inspect-paper"))).toEqual([parent]);
    expect(rows).toHaveLength(1 + prompt.variants.length + prompt.versions.filter((version) => version.id !== prompt.defaultVersionId).length);
  });

  it("does not add a pick for the default version", () => {
    const paper = seedPrompts.find((prompt) => prompt.id === "paper-reading")!;
    expect(picks.some((pick) => pick.token === `${paper.command}:${paper.defaultVersionId}`)).toBe(false);
  });
});

describe("vscode exact alias ownership", () => {
  const paper = seedPrompts.find((prompt) => prompt.id === "paper-reading")!;
  const owner = { ...paper, command: "/paper", aliases: ["/inspect"] };

  it("finds only a complete slash-prefixed alias", () => {
    expect(exactAliasCommand([owner], "/INSPECT")).toBe("/paper");
    expect(exactAliasCommand([owner], "inspect")).toBeUndefined();
    expect(exactAliasCommand([owner], "/inspec")).toBeUndefined();
    expect(exactAliasCommand([owner], "/inspect:short")).toBeUndefined();
  });

  it("leaves canonical commands and ambiguous legacy ownership to native filtering", () => {
    const sibling = { ...owner, id: "sibling", command: "/sibling" };
    expect(exactAliasCommand([owner, sibling], "/inspect")).toBeUndefined();
    expect(exactAliasCommand([owner, { ...sibling, command: "/inspect", aliases: [] }], "/inspect")).toBeUndefined();
    expect(exactAliasCommand([owner], "/paper")).toBeUndefined();
  });
});

describe("vscode adapter tree helpers", () => {
  it("builds prompt roots with variant and non-default version children", () => {
    const paper = seedPrompts.find((prompt) => prompt.id === "paper-reading")!;
    const prompts = [
      {
        ...paper,
        versions: [
          ...paper.versions,
          {
            ...paper.versions[0],
            id: "v2",
            label: "Second",
            isDefault: false
          }
        ]
      }
    ];
    const tree = buildPromptTree(prompts);
    const paperNode = tree.find((node) => node.promptCommand === paper.command)!;
    expect(paperNode.kind).toBe("prompt");
    expect(paperNode.children.some((child) => child.kind === "variant")).toBe(true);
    expect(paperNode.children.some((child) => child.kind === "version" && child.token === `${paper.command}:v2`)).toBe(true);
    expect(paperNode.children.some((child) => child.token === `${paper.command}:${paper.defaultVersionId}`)).toBe(false);
  });

  it("round-trips prompt resource names", () => {
    const name = promptResourceName("/paper-reading");
    expect(name).toBe("paper-reading.prompt.md");
    expect(promptCommandFromResourceName(name)).toBe("/paper-reading");
  });

  it("creates a duplicate document with a copy command and no aliases", () => {
    const paper = seedPrompts.find((prompt) => prompt.id === "paper-reading")!;
    const parsed = parsePromptDocument(duplicatePromptDocument(paper, "variant body"));
    expect(parsed.command).toBe("/copy-of-paper-reading");
    expect(parsed.title).toContain("Copy");
    expect(parsed.aliases).toEqual([]);
    expect(parsed.content).toBe("variant body");
  });
});
