import type { Prompt, PromptDeckSettings } from "../shared/models/prompt";
import { createBackup, stringifyBackup, validateBackup } from "../shared/backup";
import { commandToId } from "../shared/utils/id";
import { getDefaultVersion } from "../shared/versioning/versionService";

export const PRE_IMPORT_BACKUP_KEY = "promptdeck:last-pre-import-backup";

export function currentContent(prompt: Prompt): string {
  return getDefaultVersion(prompt)?.content || "";
}

export function download(filename: string, text: string): void {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function savePreImportSnapshot(prompts: Prompt[], settings: PromptDeckSettings): Promise<void> {
  const snapshot = stringifyBackup(createBackup(prompts, settings));
  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    await chrome.storage.local.set({ [PRE_IMPORT_BACKUP_KEY]: snapshot });
    return;
  }
  localStorage.setItem(PRE_IMPORT_BACKUP_KEY, snapshot);
}

export async function hasPreImportSnapshot(): Promise<boolean> {
  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    return typeof chrome.storage.local.getBytesInUse === "function" &&
      (await chrome.storage.local.getBytesInUse(PRE_IMPORT_BACKUP_KEY)) > 0;
  }
  return localStorage.getItem(PRE_IMPORT_BACKUP_KEY) !== null;
}

export async function readPreImportSnapshot(): Promise<unknown> {
  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    const stored = await chrome.storage.local.get(PRE_IMPORT_BACKUP_KEY);
    return stored[PRE_IMPORT_BACKUP_KEY];
  }
  return localStorage.getItem(PRE_IMPORT_BACKUP_KEY) ?? undefined;
}

export function isValidPreImportSnapshot(snapshot: unknown): snapshot is string {
  if (typeof snapshot !== "string") return false;
  try {
    return validateBackup(JSON.parse(snapshot)).ok;
  } catch {
    return false;
  }
}

function commandExists(prompts: Prompt[], command: string): boolean {
  const normalized = command.toLowerCase();
  return prompts.some((prompt) => {
    const values = [prompt.command, ...prompt.aliases].map((value) => value.toLowerCase());
    return values.includes(normalized);
  });
}

function promptIdExists(prompts: Prompt[], command: string): boolean {
  const id = commandToId(command);
  return prompts.some((prompt) => prompt.id === id);
}

function blankPromptCommandAvailable(prompts: Prompt[], command: string): boolean {
  return !commandExists(prompts, command) && !promptIdExists(prompts, command);
}

export function nextBlankPromptCommand(prompts: Prompt[]): string {
  if (blankPromptCommandAvailable(prompts, "/new-prompt")) return "/new-prompt";
  let index = 2;
  while (!blankPromptCommandAvailable(prompts, `/new-prompt-${index}`)) {
    index += 1;
  }
  return `/new-prompt-${index}`;
}
