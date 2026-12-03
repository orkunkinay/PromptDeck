import { isSettings } from "../settings/validateSettings";
import type { Prompt, PromptDeckSettings, PromptVariableDefinition, PromptVersion } from "../models/prompt";
import { ensureVariableDefinitions } from "../promptCompiler/compiler";
import { defaultSettings } from "../settings/defaultSettings";
import { getDefaultVersion } from "../versioning/versionService";
import { backupCommandKey, backupCommandTokens } from "./commandTokens";
import type { ImportConflict, ImportMerge, ImportMode, ImportPlan, ImportResult, PromptDeckBackup } from "./types";

function conflictDetails(imported: Prompt, local: Prompt, reason: ImportConflict["reason"]): ImportConflict {
  return {
    importedPromptId: imported.id,
    localPromptId: local.id,
    reason,
    localUpdatedAt: local.updatedAt,
    importedUpdatedAt: imported.updatedAt,
    localVersionCount: local.versions.length,
    importedVersionCount: imported.versions.length,
    localIsNewer: isNewer(local.updatedAt, imported.updatedAt)
  };
}

function findTokenConflict(imported: Prompt, match: Prompt | undefined, owners: Map<string, Prompt[]>): ImportConflict | undefined {
  for (const token of backupCommandTokens(imported)) {
    const other = owners.get(token)?.find((owner) => owner.id !== match?.id);
    if (other) return { ...conflictDetails(imported, other, "token"), token: `/${token}` };
  }
}

function isNewer(local?: string, imported?: string): boolean {
  if (!local || !imported) return false;
  return new Date(local).getTime() > new Date(imported).getTime();
}

function settingsChangeCount(current: PromptDeckSettings, imported?: PromptDeckSettings): number {
  if (!imported) return 0;
  const keys: Array<keyof PromptDeckSettings> = ["theme", "trigger", "insertionMode", "rememberVariableValues"];
  return keys.filter((key) => JSON.stringify(current[key]) !== JSON.stringify(imported[key])).length;
}

function sortedStrings(values: string[] = []): string[] {
  return [...values].sort((a, b) => a.localeCompare(b));
}

function canonicalPromptMetadata(prompt: Prompt): unknown {
  return {
    title: prompt.title,
    command: prompt.command,
    aliases: sortedStrings(prompt.aliases),
    tags: sortedStrings(prompt.tags),
    description: prompt.description || "",
    variants: [...(prompt.variants || [])]
      .map((variant) => ({
        id: variant.id,
        name: variant.name,
        suffix: variant.suffix,
        content: variant.content,
        description: variant.description || ""
      }))
      .sort((a, b) => a.id.localeCompare(b.id))
  };
}

function versionContentMap(versions: PromptVersion[]): Map<string, string> {
  return new Map(versions.map((version) => [version.id, version.content]));
}

function promptMetadataMatches(local: Prompt, imported: Prompt): boolean {
  return JSON.stringify(canonicalPromptMetadata(local)) === JSON.stringify(canonicalPromptMetadata(imported));
}

function compatibleVersions(local: Prompt, imported: Prompt): boolean {
  const localVersions = versionContentMap(local.versions);
  const importedVersions = versionContentMap(imported.versions);
  const commonVersionIds = [...importedVersions.keys()].filter((id) => localVersions.has(id));
  if (commonVersionIds.length === 0) return false;
  return commonVersionIds.every((id) => localVersions.get(id) === importedVersions.get(id));
}

function versionIdSet(prompt: Prompt): Set<string> {
  return new Set(prompt.versions.map((version) => version.id));
}

function sameVersionIds(local: Prompt, imported: Prompt): boolean {
  const localIds = versionIdSet(local);
  const importedIds = versionIdSet(imported);
  return localIds.size === importedIds.size && [...localIds].every((id) => importedIds.has(id));
}

function authoredDefinitionMatches(local: PromptVariableDefinition, imported: PromptVariableDefinition): boolean {
  const kind = local.inputKind ?? "text";
  return kind === (imported.inputKind ?? "text") &&
    (local.required !== false) === (imported.required !== false) &&
    (local.defaultValue ?? "") === (imported.defaultValue ?? "") &&
    (kind !== "select" || JSON.stringify(local.options ?? []) === JSON.stringify(imported.options ?? []));
}

function compatibleVariableDefinitions(local: Prompt, imported: Prompt): boolean {
  const localDefinitions = ensureVariableDefinitions(getDefaultVersion(local).content, local.variables);
  const importedDefinitions = ensureVariableDefinitions(getDefaultVersion(imported).content, imported.variables);
  return Object.entries(localDefinitions).every(([name, definition]) => {
    const incoming = importedDefinitions[name];
    return !incoming || authoredDefinitionMatches(definition, incoming);
  });
}

function newestVersionId(prompt: Prompt): string {
  return prompt.versions[prompt.versions.length - 1]?.id || prompt.defaultVersionId;
}

function mergeCompatiblePrompt(local: Prompt, imported: Prompt): ImportMerge {
  const localIds = versionIdSet(local);
  const importedOnlyVersions = imported.versions
    .filter((version) => !localIds.has(version.id))
    .map((version) => ({ ...version, promptId: local.id, isDefault: false }));
  const versions = [...local.versions.map((version) => ({ ...version, isDefault: false })), ...importedOnlyVersions];
  const defaultSource = imported.versions.length > local.versions.length ? imported : local;
  const defaultVersionId = versions.some((version) => version.id === defaultSource.defaultVersionId) ? defaultSource.defaultVersionId : newestVersionId({ ...local, versions });
  const defaultContent = versions.find((version) => version.id === defaultVersionId)?.content;

  return {
    importedPromptId: imported.id,
    localPromptId: local.id,
    addedVersionCount: importedOnlyVersions.length,
    prompt: {
      ...local,
      versions: versions.map((version) => ({ ...version, isDefault: version.id === defaultVersionId })),
      defaultVersionId,
      body: defaultContent || local.body,
      variables: ensureVariableDefinitions(defaultContent ?? "", { ...imported.variables, ...local.variables }),
      updatedAt: isNewer(imported.updatedAt, local.updatedAt) ? imported.updatedAt : local.updatedAt
    }
  };
}

export function createImportPlan(currentPrompts: Prompt[], currentSettings: PromptDeckSettings, backup: PromptDeckBackup): ImportPlan {
  const conflicts: ImportConflict[] = [];
  const newPrompts: Prompt[] = [];
  const unchangedPrompts: Prompt[] = [];
  const mergedPrompts: ImportMerge[] = [];
  const localsById = new Map<string, Prompt>();
  const localsByCommand = new Map<string, Prompt>();
  const owners = new Map<string, Prompt[]>();

  for (const local of currentPrompts) {
    if (!localsById.has(local.id)) localsById.set(local.id, local);
    const primary = backupCommandKey(local.command);
    if (!localsByCommand.has(primary)) localsByCommand.set(primary, local);
    for (const token of backupCommandTokens(local)) {
      const matches = owners.get(token);
      if (matches) matches.push(local);
      else owners.set(token, [local]);
    }
  }

  for (const imported of backup.data.prompts) {
    const idMatch = localsById.get(imported.id);
    const local = idMatch ?? localsByCommand.get(backupCommandKey(imported.command));
    const tokenConflict = findTokenConflict(imported, local, owners);

    if (tokenConflict) {
      conflicts.push(tokenConflict);
      continue;
    }

    if (!local) {
      newPrompts.push(imported);
      continue;
    }

    if (promptMetadataMatches(local, imported) && compatibleVersions(local, imported) && compatibleVariableDefinitions(local, imported)) {
      if (sameVersionIds(local, imported)) {
        unchangedPrompts.push(imported);
        continue;
      }
      const merge = mergeCompatiblePrompt(local, imported);
      if (merge.addedVersionCount > 0) {
        mergedPrompts.push(merge);
      } else {
        unchangedPrompts.push(imported);
      }
      continue;
    }

    conflicts.push(conflictDetails(imported, local, idMatch ? "id" : "command"));
  }

  return {
    backup,
    currentPrompts,
    currentSettings,
    newPrompts,
    unchangedPrompts,
    mergedPrompts,
    conflicts,
    summary: {
      promptCount: backup.data.prompts.length,
      versionCount: backup.data.prompts.reduce((count, prompt) => count + prompt.versions.length, 0),
      settingsIncluded: Boolean(backup.data.settings),
      newPromptCount: newPrompts.length,
      unchangedPromptCount: unchangedPrompts.length,
      mergedPromptCount: mergedPrompts.length,
      conflictCount: conflicts.length,
      newerLocalCount: conflicts.filter((conflict) => conflict.localIsNewer).length,
      settingsChangeCount: settingsChangeCount(currentSettings, backup.data.settings)
    }
  };
}

export const IMPORT_SETTINGS_ERROR = "Backup settings are invalid. Choose Merge safely to import prompts while keeping current settings.";

export const SETTINGS_ONLY_MODE_ERROR = "This backup contains settings only. Use Merge and update (CLI: --mode merge-update) to restore settings without changing prompts.";

export function isSettingsOnlyBackup(backup: PromptDeckBackup): boolean {
  return backup.data.prompts.length === 0;
}

export function validateImportSettings(backup: PromptDeckBackup, mode: ImportMode): void {
  if (isSettingsOnlyBackup(backup)) {
    if (mode !== "merge-update") throw new Error(SETTINGS_ONLY_MODE_ERROR);
    if (!isSettings(backup.data.settings)) throw new Error(IMPORT_SETTINGS_ERROR);
  }
  if (mode !== "merge-safe" && backup.data.settings !== undefined && !isSettings(backup.data.settings)) {
    throw new Error(IMPORT_SETTINGS_ERROR);
  }
}

export function applyImportPlanToState(plan: ImportPlan, mode: ImportMode): ImportResult {
  validateImportSettings(plan.backup, mode);
  if (isSettingsOnlyBackup(plan.backup)) {
    return {
      prompts: plan.currentPrompts,
      settings: plan.backup.data.settings!,
      importedPromptCount: 0,
      mergedPromptCount: 0,
      skippedConflictCount: 0,
      replacedPromptCount: 0,
      settingsOnly: true,
      mode
    };
  }
  if (mode === "replace") {
    return {
      prompts: plan.backup.data.prompts,
      settings: plan.backup.data.settings || defaultSettings,
      importedPromptCount: plan.backup.data.prompts.length,
      mergedPromptCount: 0,
      skippedConflictCount: 0,
      replacedPromptCount: plan.currentPrompts.length,
      mode
    };
  }

  const conflicts = new Map(plan.conflicts.map((conflict) => [conflict.importedPromptId, conflict]));
  const unchangedIds = new Set(plan.unchangedPrompts.map((prompt) => prompt.id));
  const merges = new Map(plan.mergedPrompts.map((merge) => [merge.importedPromptId, merge]));
  const resultById = new Map(plan.currentPrompts.map((prompt) => [prompt.id, prompt]));
  let replacedPromptCount = 0;
  let importedPromptCount = 0;
  let mergedPromptCount = 0;
  let skippedConflictCount = 0;

  for (const imported of plan.backup.data.prompts) {
    if (unchangedIds.has(imported.id)) continue;
    const merge = merges.get(imported.id);
    if (merge) {
      resultById.delete(merge.localPromptId);
      resultById.set(merge.prompt.id, merge.prompt);
      mergedPromptCount += 1;
      continue;
    }
    const conflict = conflicts.get(imported.id) || plan.conflicts.find((candidate) => candidate.importedPromptId === imported.id);
    if (!conflict) {
      resultById.set(imported.id, imported);
      importedPromptCount += 1;
      continue;
    }

    if (mode === "merge-safe" || conflict.reason === "token") {
      skippedConflictCount += 1;
      continue;
    }

    resultById.delete(conflict.localPromptId);
    resultById.set(imported.id, imported);
    replacedPromptCount += 1;
    importedPromptCount += 1;
  }

  return {
    prompts: [...resultById.values()],
    settings: mode === "merge-update" && plan.backup.data.settings ? plan.backup.data.settings : plan.currentSettings,
    importedPromptCount,
    mergedPromptCount,
    skippedConflictCount,
    replacedPromptCount,
    mode
  };
}
