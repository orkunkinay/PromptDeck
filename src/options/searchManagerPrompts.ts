import type { Prompt } from "../shared/models/prompt";
import { searchPrompts, type SearchResult } from "../shared/search/fuzzySearch";
import { getDefaultVersion } from "../shared/versioning/versionService";

export function searchManagerPrompts(prompts: Prompt[], query: string): SearchResult[] {
  const metadataResults = searchPrompts(prompts, query);
  const trimmed = query.trim();
  const words = trimmed.toLowerCase().split(/\s+/);
  if (trimmed.startsWith("/") || words.length < 2) return metadataResults;

  const phrase = new RegExp(words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+"));
  const metadataIds = new Set(metadataResults.map(({ prompt }) => prompt.id));
  const contentResults = prompts
    .filter((prompt) => !metadataIds.has(prompt.id) && phrase.test((getDefaultVersion(prompt)?.content || "").toLowerCase()))
    .sort((first, second) => first.title.localeCompare(second.title))
    .map((prompt) => ({ prompt, score: 0, reason: "content" }));

  return [...metadataResults, ...contentResults];
}
