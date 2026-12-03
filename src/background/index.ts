import { isPrompt } from "../shared/models/validatePrompt";
import { isSettings } from "../shared/settings/validateSettings";
import type { RuntimeMessage, RuntimeResponse } from "../shared/models/messages";
import type { Prompt, PromptDeckSettings } from "../shared/models/prompt";
import { promptRepository } from "../shared/storage/promptRepository";
import { settingsService } from "../shared/settings/settingsService";

type ValidationResult = { ok: true; message: RuntimeMessage } | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || isString(value);
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function isOptionalBoolean(value: unknown): boolean {
  return value === undefined || isBoolean(value);
}

function validateRuntimeMessage(message: unknown): ValidationResult {
  if (!isRecord(message) || !isString(message.type)) return { ok: false, error: "Invalid runtime message." };

  switch (message.type) {
    case "PROMPTS_LIST":
    case "SETTINGS_GET":
    case "OPEN_OPTIONS":
      return { ok: true, message: { type: message.type } };
    case "PROMPTS_SAVE":
      if (!isPrompt(message.prompt)) return { ok: false, error: "Invalid PROMPTS_SAVE message: prompt must be a valid prompt." };
      if (message.expectedPrompt !== undefined && message.expectedPrompt !== null && (!isPrompt(message.expectedPrompt) || message.expectedPrompt.id !== message.prompt.id)) return { ok: false, error: "Invalid PROMPTS_SAVE message: expectedPrompt must match the prompt." };
      if (!isOptionalBoolean(message.minorEdit)) return { ok: false, error: "Invalid PROMPTS_SAVE message: minorEdit must be a boolean." };
      if (!isOptionalString(message.changelog)) return { ok: false, error: "Invalid PROMPTS_SAVE message: changelog must be a string." };
      if (!isOptionalString(message.content)) return { ok: false, error: "Invalid PROMPTS_SAVE message: content must be a string." };
      return {
        ok: true,
        message: {
          type: "PROMPTS_SAVE",
          prompt: message.prompt,
          minorEdit: message.minorEdit as boolean | undefined,
          changelog: message.changelog as string | undefined,
          content: message.content as string | undefined,
          expectedPrompt: message.expectedPrompt as Prompt | null | undefined
        }
      };
    case "PROMPTS_DELETE":
    case "PROMPTS_DUPLICATE":
      if (!isString(message.id)) return { ok: false, error: `Invalid ${message.type} message: id must be a string.` };
      return { ok: true, message: { type: message.type, id: message.id } };
    case "PROMPTS_RECORD_USAGE":
      if (!isString(message.id)) return { ok: false, error: "Invalid PROMPTS_RECORD_USAGE message: id must be a string." };
      if (!isOptionalString(message.host)) return { ok: false, error: "Invalid PROMPTS_RECORD_USAGE message: host must be a string." };
      return { ok: true, message: { type: "PROMPTS_RECORD_USAGE", id: message.id, host: message.host as string | undefined } };
    case "PROMPTS_REPLACE_ALL":
      if (!Array.isArray(message.prompts) || !message.prompts.every(isPrompt)) {
        return { ok: false, error: "Invalid PROMPTS_REPLACE_ALL message: prompts must be valid prompts." };
      }
      if (message.expectedPrompts !== undefined && (!Array.isArray(message.expectedPrompts) || !message.expectedPrompts.every(isPrompt))) {
        return { ok: false, error: "Invalid PROMPTS_REPLACE_ALL message: expectedPrompts must be valid prompts." };
      }
      return { ok: true, message: { type: "PROMPTS_REPLACE_ALL", prompts: message.prompts, expectedPrompts: message.expectedPrompts } };
    case "SETTINGS_SAVE":
      if (!isSettings(message.settings)) return { ok: false, error: "Invalid SETTINGS_SAVE message: settings must be valid settings." };
      return { ok: true, message: { type: "SETTINGS_SAVE", settings: message.settings } };
    default:
      return { ok: false, error: "Unknown message type." };
  }
}

export async function handleMessage(rawMessage: unknown): Promise<RuntimeResponse<unknown>> {
  const validation = validateRuntimeMessage(rawMessage);
  if (!validation.ok) return { ok: false, error: validation.error };

  const message = validation.message;
  try {
    switch (message.type) {
      case "PROMPTS_LIST":
        return { ok: true, data: await promptRepository.list() };
      case "PROMPTS_SAVE":
        if (message.expectedPrompt === null) {
          return {
            ok: true,
            data: await promptRepository.save(message.prompt, {
              minorEdit: message.minorEdit,
              changelog: message.changelog,
              content: message.content,
              expectedPrompt: null
            })
          };
        }
        return {
          ok: true,
          data: await promptRepository.save(message.prompt, {
            minorEdit: message.minorEdit,
            changelog: message.changelog,
            content: message.content,
            expectedPrompt: message.expectedPrompt
          })
        };
      case "PROMPTS_DELETE":
        await promptRepository.delete(message.id);
        return { ok: true };
      case "PROMPTS_DUPLICATE":
        return { ok: true, data: await promptRepository.duplicate(message.id) };
      case "PROMPTS_RECORD_USAGE":
        await promptRepository.recordUsage(message.id, message.host);
        return { ok: true };
      case "PROMPTS_REPLACE_ALL":
        if (message.expectedPrompts) await promptRepository.replaceAll(message.prompts, message.expectedPrompts);
        else await promptRepository.replaceAll(message.prompts);
        return { ok: true };
      case "SETTINGS_GET":
        return { ok: true, data: await settingsService.get() };
      case "SETTINGS_SAVE":
        return { ok: true, data: await settingsService.save(message.settings) };
      case "OPEN_OPTIONS":
        await chrome.runtime.openOptionsPage();
        return { ok: true };
      default:
        return { ok: false, error: "Unknown message type." };
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void promptRepository.ensureSeeded();
});

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  void handleMessage(message).then(sendResponse);
  return true;
});

chrome.commands?.onCommand.addListener((command) => {
  if (command === "open-promptdeck") void chrome.runtime.openOptionsPage();
});

export type BackgroundPrompt = Prompt;
export type BackgroundSettings = PromptDeckSettings;
