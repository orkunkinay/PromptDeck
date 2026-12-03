import { isDeepStrictEqual } from "node:util";
import type { Prompt, PromptDeckSettings, PromptVersion } from "../shared/models/prompt";
import { searchPrompts, type SearchResult } from "../shared/search/fuzzySearch";
import {
  applyImportPlanToState,
  isSettingsOnlyBackup,
  createBackup,
  createImportPlan,
  stringifyBackup,
  validateBackup,
  validateImportSettings,
  type ImportMode,
  type ImportPlan,
  type ImportResult,
  type PromptDeckBackup
} from "../shared/backup";
import { ensureVariableDefinitions } from "../shared/promptCompiler/compiler";
import { createVersion } from "../shared/versioning/versionService";
import { commandToId, limitPromptTitle, nowIso, titleFromCommand } from "../shared/utils/id";
import { FileStore, LibraryBusyError, LIBRARY_SCHEMA_VERSION, normalizePrompt, type FileStoreOptions } from "./fileStore";
import { findPromptForEdit, findPromptForRemoval, resolveToken, type TokenResolution } from "./resolve";

export interface ImportSummary extends ImportResult {
  warnings: string[];
}

export interface ImportPlanResult {
  plan: ImportPlan;
  warnings: string[];
}

export interface AddPromptInput {
  command: string;
  title?: string;
  aliases?: string[];
  tags?: string[];
  description?: string;
  content?: string;
}

export interface UpdatePromptInput {
  title?: string;
  aliases?: string[];
  tags?: string[];
  description?: string;
  content?: string;
  /** Edit the default version in place instead of creating a new version. */
  minor?: boolean;
  changelog?: string;
}

export interface SavePromptOptions {
  /** Edit the default version in place instead of creating a new version. */
  minorEdit?: boolean;
  /** Prompt body to persist as the default content or a new version. */
  content?: string;
  /** Changelog note when creating or updating a version. */
  changelog?: string;
}

export interface UpdatePromptOptions {
  expectedPrompt?: Prompt;
}

export interface RemovePromptOptions {
  expectedPrompt?: Prompt;
}

function promptAuthoringState(prompt: Prompt): unknown {
  const { usageCount, useCount, lastUsedAt, hostUseStats, createdAt, updatedAt, ...authored } = prompt;
  return authored;
}

function matchesExpectedPrompt(existing: Prompt | undefined, expected: Prompt): boolean {
  return Boolean(existing && existing.id === expected.id &&
    isDeepStrictEqual(promptAuthoringState(existing), promptAuthoringState(expected)));
}

function missingEditTarget(token: string): Error {
  return new Error(`No prompt found for "${token}". Use the whole prompt's exact command, alias or ID.`);
}

function withSlash(value: string): string {
  return value.startsWith("/") ? value : `/${value}`;
}

function commandTokens(prompt: Pick<Prompt, "command" | "aliases">): Set<string> {
  return new Set([prompt.command, ...prompt.aliases].map((value) => value.toLowerCase()));
}

/** Throw if the candidate's command or any alias collides with another prompt. */
function assertNoCollision(others: Prompt[], candidate: Prompt): void {
  const candidateTokens = commandTokens(candidate);
  for (const other of others) {
    for (const token of commandTokens(other)) {
      if (candidateTokens.has(token)) {
        throw new Error(`Command collision with "${other.title}" on "${token}". Choose a different command or alias.`);
      }
    }
  }
}

export interface DoctorReport {
  libraryPath: string;
  libraryExists: boolean;
  promptCount: number;
  versionCount: number;
  variantCount: number;
  schemaVersion: number;
  settingsTrigger: string;
}

/**
 * High-level façade over the local file store. Shared by the CLI and the VS
 * Code extension so both surfaces behave identically. All ranking, resolution,
 * and backup logic is reused from the platform-neutral `shared` core.
 */
export class PromptLibrary {
  readonly store: FileStore;

  constructor(options: FileStoreOptions = {}) {
    this.store = new FileStore(options);
  }

  get path(): string {
    return this.store.path;
  }

  list(): Prompt[] {
    return this.store.load().prompts;
  }

  search(query: string, host?: string): SearchResult[] {
    return searchPrompts(this.list(), query, host);
  }

  resolve(token: string): TokenResolution | undefined {
    return resolveToken(this.list(), token);
  }

  /** Inspect a complete edit target without initializing a first-use library. */
  readPromptForEdit(token: string): Prompt {
    const prompt = findPromptForEdit(this.store.readSnapshot().prompts, token);
    if (!prompt) throw missingEditTarget(token);
    return prompt;
  }

  /** Give an external editor a real saved baseline, including an eligible first-use seed. */
  preparePromptForEdit(token: string): Prompt {
    const existed = this.store.exists();
    const prompt = this.readPromptForEdit(token);
    if (existed && this.store.exists()) return prompt;
    return this.store.transaction((transaction) => {
      const saved = transaction.readExisting();
      const library = saved ?? this.store.readSnapshot();
      const target = findPromptForEdit(library.prompts, token);
      if (!target) throw missingEditTarget(token);
      if (!saved) transaction.write(library);
      return target;
    });
  }

  /** Create a new prompt from a command, enforcing command/alias uniqueness. */
  addPrompt(input: AddPromptInput): Prompt {
    return this.store.transaction((transaction) => {
      const library = transaction.load();
      const command = withSlash(input.command);
      const id = commandToId(command);
      if (!id) throw new Error("A command is required.");
      if (library.prompts.some((prompt) => prompt.id === id)) {
        throw new Error(`A prompt with id "${id}" already exists. Use "edit" to change it.`);
      }
      const now = nowIso();
      const content = input.content ?? "";
      const version: PromptVersion = {
        id: "v1",
        promptId: id,
        label: "Original",
        content,
        changelog: "Created prompt",
        createdAt: now,
        createdBy: "local user",
        isDefault: true
      };
      const prompt: Prompt = normalizePrompt({
        id,
        title: input.title ? limitPromptTitle(input.title) : titleFromCommand(command),
        command,
        aliases: (input.aliases || []).map(withSlash),
        tags: input.tags || [],
        description: input.description || "",
        defaultVersionId: "v1",
        versions: [version],
        variants: [],
        variables: ensureVariableDefinitions(content),
        createdAt: now,
        updatedAt: now,
        usageCount: 0
      });
      assertNoCollision(library.prompts, prompt);
      library.prompts.push(prompt);
      transaction.write(library);
      return prompt;
    });
  }

  /**
   * Persist a full prompt object. This is used by richer manager UIs that edit
   * variants, version metadata, and settings that are not covered by the CLI's
   * narrow add/edit commands.
   */
  savePrompt(prompt: Prompt, options: SavePromptOptions = {}): Prompt {
    return this.store.transaction((transaction) => {
      const library = transaction.load();
      const existing = library.prompts.find((candidate) => candidate.id === prompt.id);
      let next = normalizePrompt({ ...prompt, updatedAt: nowIso() });

      if (options.content !== undefined) {
        if (existing && !options.minorEdit) {
          next = createVersion(next, options.content, options.changelog || "Saved edit");
        } else {
          next.versions = next.versions.map((version) =>
            version.id === next.defaultVersionId
              ? { ...version, content: options.content as string, changelog: options.changelog || version.changelog }
              : version
          );
        }
        next.variables = ensureVariableDefinitions(options.content, next.variables);
        next.body = options.content;
      }

      assertNoCollision(
        library.prompts.filter((candidate) => candidate.id !== next.id),
        next
      );

      if (existing) {
        library.prompts = library.prompts.map((candidate) => (candidate.id === next.id ? next : candidate));
      } else {
        library.prompts.push(next);
      }
      transaction.write(library);
      return next;
    });
  }

  /** Update a prompt's metadata and/or content, addressed by command/id/alias. */
  updatePrompt(token: string, changes: UpdatePromptInput, options: UpdatePromptOptions = {}): Prompt {
    if (!options.expectedPrompt) this.readPromptForEdit(token);
    return this.store.transaction((transaction) => {
      const library = transaction.readExisting() ?? (options.expectedPrompt ? undefined : this.store.readSnapshot());
      const existing = library && findPromptForEdit(library.prompts, token);
      if (options.expectedPrompt && !matchesExpectedPrompt(existing, options.expectedPrompt)) {
        throw new Error("This prompt changed since the editor opened. The saved prompt was not changed. Review the current prompt before retrying.");
      }
      if (!library || !existing) throw missingEditTarget(token);

      let next: Prompt = { ...existing };
      if (changes.title !== undefined) next.title = limitPromptTitle(changes.title);
      if (changes.description !== undefined) next.description = changes.description;
      if (changes.tags !== undefined) next.tags = changes.tags;
      if (changes.aliases !== undefined) next.aliases = changes.aliases.map(withSlash);

      if (changes.content !== undefined) {
        if (changes.minor) {
          next.versions = next.versions.map((version) =>
            version.id === next.defaultVersionId ? { ...version, content: changes.content as string } : version
          );
        } else {
          next = createVersion(next, changes.content, changes.changelog || "Saved edit");
        }
        next.variables = ensureVariableDefinitions(changes.content, next.variables);
        next.body = changes.content;
      }
      next.updatedAt = nowIso();

      const normalized = normalizePrompt(next);
      assertNoCollision(
        library.prompts.filter((prompt) => prompt.id !== existing.id),
        normalized
      );
      library.prompts = library.prompts.map((prompt) => (prompt.id === existing.id ? normalized : prompt));
      transaction.write(library);
      return normalized;
    });
  }

  /** Remove a prompt addressed by command/id/alias. Returns the removed prompt. */
  removePrompt(token: string, options: RemovePromptOptions = {}): Prompt {
    const missing = `No prompt found for "${token}". Use the whole prompt's exact command, alias or ID.`;
    if (!options.expectedPrompt && !findPromptForRemoval(this.store.readSnapshot().prompts, token)) throw new Error(missing);
    return this.store.transaction((transaction) => {
      const library = options.expectedPrompt ? transaction.readExisting() : transaction.load();
      const existing = library && findPromptForRemoval(library.prompts, token);
      if (options.expectedPrompt && !matchesExpectedPrompt(existing, options.expectedPrompt)) {
        throw new Error("This prompt changed since confirmation began. Review the current prompt and confirm deletion again.");
      }
      if (!library || !existing) throw new Error(missing);
      library.prompts = library.prompts.filter((prompt) => prompt.id !== existing.id);
      transaction.write(library);
      return existing;
    });
  }

  /** Increment usage stats for a prompt and persist. Best-effort. */
  recordUsage(promptId: string): void {
    try {
      this.store.transaction((transaction) => {
        const library = transaction.load();
        const prompt = library.prompts.find((candidate) => candidate.id === promptId);
        if (!prompt) return;
        const now = nowIso();
        const usageCount = prompt.usageCount || 0;
        const useCount = prompt.useCount || usageCount;
        prompt.usageCount = usageCount + 1;
        prompt.useCount = useCount + 1;
        prompt.lastUsedAt = now;
        transaction.write(library);
      });
    } catch (error) {
      if (!(error instanceof LibraryBusyError)) throw error;
    }
  }

  /** Export the current library as a PromptDeck-compatible backup. */
  exportBackup(): PromptDeckBackup {
    const library = this.store.load();
    return createBackup(library.prompts, library.settings);
  }

  exportBackupString(): string {
    return stringifyBackup(this.exportBackup());
  }

  /**
   * Validate a backup and compute the import plan against the current library
   * without writing anything. Used for `--dry-run` previews.
   */
  planImport(raw: unknown, mode: ImportMode = "merge-safe"): ImportPlanResult {
    const validation = validateBackup(raw);
    if (!validation.ok) {
      throw new Error(validation.errors.join("\n"));
    }
    validateImportSettings(validation.backup, mode);
    const library = this.store.readSnapshot();
    const plan = createImportPlan(library.prompts, library.settings, validation.backup);
    return { plan, warnings: validation.warnings };
  }

  /**
   * Import a parsed PromptDeck backup into the local store. Validates and
   * migrates the backup, then applies the same merge/replace logic the browser
   * manager uses.
   */
  importBackup(raw: unknown, mode: ImportMode = "merge-safe"): ImportSummary {
    const validation = validateBackup(raw);
    if (!validation.ok) throw new Error(validation.errors.join("\n"));
    validateImportSettings(validation.backup, mode);
    return this.store.transaction((transaction) => {
      if (isSettingsOnlyBackup(validation.backup)) {
        const library = transaction.restoreSettings(validation.backup.data.settings!);
        return {
          prompts: library.prompts, settings: library.settings, settingsOnly: true,
          importedPromptCount: 0, mergedPromptCount: 0, skippedConflictCount: 0, replacedPromptCount: 0,
          mode, warnings: validation.warnings
        };
      }
      const library = transaction.load();
      const plan = createImportPlan(library.prompts, library.settings, validation.backup);
      const result = applyImportPlanToState(plan, mode);
      transaction.write({
        kind: library.kind,
        schemaVersion: library.schemaVersion,
        updatedAt: nowIso(),
        prompts: result.prompts.map(normalizePrompt),
        settings: result.settings
      });
      return { ...result, warnings: validation.warnings };
    });
  }

  updateSettings(changes: Partial<PromptDeckSettings>): PromptDeckSettings {
    return this.store.transaction((transaction) => {
      const library = transaction.load();
      const settings: PromptDeckSettings = { ...library.settings, ...changes, telemetryEnabled: false };
      transaction.write({ ...library, settings });
      return settings;
    });
  }

  doctor(): DoctorReport {
    const exists = this.store.exists();
    const library = this.store.readSnapshot();
    return {
      libraryPath: this.path,
      libraryExists: exists,
      promptCount: library.prompts.length,
      versionCount: library.prompts.reduce((count, prompt) => count + prompt.versions.length, 0),
      variantCount: library.prompts.reduce((count, prompt) => count + prompt.variants.length, 0),
      schemaVersion: library.schemaVersion || LIBRARY_SCHEMA_VERSION,
      settingsTrigger: library.settings.trigger
    };
  }
}
