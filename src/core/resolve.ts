import type { Prompt, ResolvedPromptContent } from "../shared/models/prompt";
import { searchPrompts } from "../shared/search/fuzzySearch";
import { resolvePromptContent } from "../shared/versioning/versionService";

export interface ParsedToken {
  /** Bare command/id portion without a leading slash, e.g. `paper-reading`. */
  name: string;
  /** Optional variant or version suffix, e.g. `short` or `v2`. */
  suffix?: string;
}

/**
 * Parse a CLI/editor token of the form `name`, `name:suffix`, `/name`, or
 * `/name:suffix`. The same `:suffix` convention the browser trigger uses.
 */
export function parseToken(token: string): ParsedToken {
  const trimmed = token.trim().replace(/^\//, "");
  const colon = trimmed.indexOf(":");
  if (colon === -1) return { name: trimmed };
  const name = trimmed.slice(0, colon);
  const suffix = trimmed.slice(colon + 1);
  return { name, suffix: suffix || undefined };
}

function normalizeCommand(value: string): string {
  return value.toLowerCase().replace(/^\//, "");
}

function matchesExactAddress(prompt: Prompt, needle: string): boolean {
  return normalizeCommand(prompt.command) === needle || prompt.id.toLowerCase() === needle ||
    prompt.aliases.some((alias) => normalizeCommand(alias) === needle);
}

/**
 * Find the first prompt by exact command, alias, or id (case-insensitive). Used for
 * destructive/addressing operations where fuzzy matching would be unsafe.
 */
export function findPromptExact(prompts: Prompt[], name: string): Prompt | undefined {
  const needle = normalizeCommand(name);
  if (!needle) return undefined;
  return prompts.find((prompt) => matchesExactAddress(prompt, needle));
}

function findWholePromptOwner(prompts: Prompt[], token: string, action: "remove" | "edit"): Prompt | undefined {
  const needle = normalizeCommand(token.trim());
  if (!needle) return undefined;
  let owner: Prompt | undefined;
  for (const prompt of prompts) {
    if (!matchesExactAddress(prompt, needle)) continue;
    if (owner) throw new Error(`Ambiguous prompt target "${token}". Use a unique command, alias or ID for the prompt you want to ${action}.`);
    owner = prompt;
  }
  return owner;
}

/** Resolve a whole removal address only when exactly one record owns it. */
export function findPromptForRemoval(prompts: Prompt[], token: string): Prompt | undefined {
  return findWholePromptOwner(prompts, token, "remove");
}

/** Resolve a whole edit address without interpreting reuse suffixes. */
export function findPromptForEdit(prompts: Prompt[], token: string): Prompt | undefined {
  return findWholePromptOwner(prompts, token, "edit");
}

/**
 * Find a single prompt by exact command, alias, or id, falling back to the best
 * fuzzy search match. Returns undefined when nothing matches at all.
 */
export function findPrompt(prompts: Prompt[], name: string): Prompt | undefined {
  const exact = findPromptExact(prompts, name);
  if (exact) return exact;

  const [best] = searchPrompts(prompts, name);
  return best && best.score > 0 ? best.prompt : undefined;
}

export interface TokenResolution {
  prompt: Prompt;
  resolved: ResolvedPromptContent;
}

/**
 * Resolve a `name[:suffix]` token to concrete prompt content, applying the same
 * variant/version suffix rules used by the browser extension.
 */
export function resolveToken(prompts: Prompt[], token: string): TokenResolution | undefined {
  const { name, suffix } = parseToken(token);
  const prompt = findPrompt(prompts, name);
  if (!prompt) return undefined;
  return { prompt, resolved: resolvePromptContent(prompt, suffix) };
}
