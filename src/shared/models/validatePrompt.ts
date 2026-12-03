import type { Prompt } from "./prompt";
import { isInsertionMode } from "../settings/validateSettings";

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

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isString);
}

function isVariableInputKind(value: unknown): boolean {
  return value === undefined || value === "text" || value === "textarea" || value === "select";
}

function isPromptVersion(value: unknown): boolean {
  return (
    isRecord(value) &&
    isString(value.id) &&
    isString(value.promptId) &&
    isString(value.label) &&
    isString(value.content) &&
    isOptionalString(value.changelog) &&
    isString(value.createdAt) &&
    (value.createdBy === undefined || value.createdBy === "local user") &&
    isOptionalBoolean(value.isDefault)
  );
}

function isPromptVariant(value: unknown): boolean {
  return (
    isRecord(value) &&
    isString(value.id) &&
    isString(value.promptId) &&
    isString(value.name) &&
    isString(value.suffix) &&
    isString(value.content) &&
    isOptionalString(value.description) &&
    isString(value.createdAt) &&
    isString(value.updatedAt)
  );
}

function isPromptVariableDefinition(value: unknown): boolean {
  return (
    isRecord(value) &&
    isString(value.name) &&
    isOptionalString(value.defaultValue) &&
    isBoolean(value.required) &&
    isVariableInputKind(value.inputKind) &&
    (value.options === undefined || isStringArray(value.options)) &&
    (value.recentValues === undefined || isStringArray(value.recentValues))
  );
}

function isPromptVariables(value: unknown): value is Prompt["variables"] {
  return isRecord(value) && Object.values(value).every(isPromptVariableDefinition);
}

function isVariablePresets(value: unknown): boolean {
  return value === undefined || (isRecord(value) && Object.values(value).every((preset) => isRecord(preset) && Object.values(preset).every(isString)));
}

function isHostUseStats(value: unknown): boolean {
  return isRecord(value) && isFiniteNumber(value.useCount) && isOptionalString(value.lastUsedAt);
}

function isHostUseStatsRecord(value: unknown): boolean {
  return value === undefined || (isRecord(value) && Object.values(value).every(isHostUseStats));
}

function isSitePreference(value: unknown): boolean {
  return (
    isRecord(value) &&
    isString(value.host) &&
    (value.favoritePromptIds === undefined || isStringArray(value.favoritePromptIds)) &&
    isOptionalBoolean(value.disabled) &&
    (value.insertionMode === undefined || isInsertionMode(value.insertionMode))
  );
}

export function isPrompt(value: unknown): value is Prompt {
  return (
    isRecord(value) &&
    isString(value.id) &&
    isString(value.title) &&
    isString(value.command) &&
    isStringArray(value.aliases) &&
    isStringArray(value.tags) &&
    isString(value.description) &&
    isOptionalString(value.body) &&
    isOptionalBoolean(value.favorite) &&
    (value.useCount === undefined || isFiniteNumber(value.useCount)) &&
    isHostUseStatsRecord(value.hostUseStats) &&
    isString(value.defaultVersionId) &&
    Array.isArray(value.variants) &&
    value.variants.every(isPromptVariant) &&
    Array.isArray(value.versions) &&
    value.versions.length > 0 &&
    value.versions.every(isPromptVersion) &&
    isPromptVariables(value.variables) &&
    isVariablePresets(value.variablePresets) &&
    (value.sitePreferences === undefined || (Array.isArray(value.sitePreferences) && value.sitePreferences.every(isSitePreference))) &&
    isString(value.createdAt) &&
    isString(value.updatedAt) &&
    isOptionalString(value.lastUsedAt) &&
    isFiniteNumber(value.usageCount)
  );
}
