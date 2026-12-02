import type { InsertionMode, PromptDeckSettings } from "../models/prompt";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isString);
}

function isStringArrayRecord(value: unknown): value is Record<string, string[]> {
  return isRecord(value) && Object.values(value).every(isStringArray);
}

export function isInsertionMode(value: unknown): value is InsertionMode {
  return value === "prefer-direct" || value === "clipboard" || value === "ask";
}

export function isSettings(value: unknown): value is PromptDeckSettings {
  return (
    isRecord(value) &&
    isFiniteNumber(value.schemaVersion) &&
    (value.theme === "system" || value.theme === "light" || value.theme === "dark") &&
    isString(value.trigger) &&
    isInsertionMode(value.insertionMode) &&
    isStringArray(value.disabledHosts) &&
    isStringArrayRecord(value.favoritePromptIdsByHost) &&
    isBoolean(value.rememberVariableValues) &&
    value.telemetryEnabled === false
  );
}
