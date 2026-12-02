import type { Prompt } from "../models/prompt";
import { getDefaultVersion } from "../versioning/versionService";

function yamlString(value: string): string {
  // Keep common words and path-shaped commands plain; quote numeric/type-like or unusual tokens.
  const plain = /^[A-Za-z_/][A-Za-z0-9_./ -]*$/.test(value) && value.trim() === value &&
    !/^(?:y|yes|n|no|true|false|on|off|null)$/i.test(value);
  if (plain) return value;
  return JSON.stringify(value).replace(/[\u007f-\u009f\u2028\u2029\ufffe\uffff]/g, (character) =>
    "\\u" + character.charCodeAt(0).toString(16).padStart(4, "0")
  );
}

function yamlList(name: string, values: string[]): string {
  return values.length ? `${name}:\n${values.map((value) => `  - ${yamlString(value)}`).join("\n")}` : `${name}: []`;
}

export function promptToMarkdown(prompt: Prompt): string {
  const version = getDefaultVersion(prompt);
  return [
    "---",
    `id: ${yamlString(prompt.id)}`,
    `command: ${yamlString(prompt.command)}`,
    yamlList("aliases", prompt.aliases),
    yamlList("tags", prompt.tags),
    `defaultVersionId: ${yamlString(prompt.defaultVersionId)}`,
    "---",
    "",
    `# ${prompt.title}`,
    "",
    version.content
  ].join("\n");
}
