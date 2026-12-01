import type { Prompt } from "../models/prompt";

export function backupCommandKey(command: string): string {
  return typeof command === "string" ? command.toLowerCase().replace(/^\//, "") : "";
}

export function backupCommandTokens(prompt: Prompt): Set<string> {
  return new Set([prompt.command, ...(prompt.aliases || [])].map(backupCommandKey).filter(Boolean));
}
