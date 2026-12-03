import type { Prompt } from "../models/prompt";
import type { FirstSaveResult } from "../models/messages";
import { IMPORT_COMMITTED_ERROR, IMPORT_STALE_ERROR } from "../backup/types";
import { ensureVariableDefinitions } from "../promptCompiler/compiler";
import { seedPrompts } from "../seedPrompts";
import { notifyPromptDeckStateChanged } from "../state/stateInvalidation";
import { createVersion } from "../versioning/versionService";
import { db, type StoredPrompt } from "./db";
import { limitPromptTitle, nowIso, titleFromCommand } from "../utils/id";

export interface PromptRepository {
  list(): Promise<Prompt[]>;
  get(id: string): Promise<Prompt | undefined>;
  save(prompt: Prompt, options?: { minorEdit?: boolean; changelog?: string; content?: string; expectedPrompt?: Prompt }): Promise<Prompt>;
  save(prompt: Prompt, options: { minorEdit?: boolean; changelog?: string; content?: string; expectedPrompt: null }): Promise<FirstSaveResult>;
  delete(id: string): Promise<void>;
  duplicate(id: string): Promise<Prompt>;
  recordUsage(id: string, host?: string): Promise<void>;
  replaceAll(prompts: Prompt[], expectedPrompts?: Prompt[]): Promise<void>;
  ensureSeeded(): Promise<void>;
}

function normalizePrompt(prompt: Prompt, options: { preserveTitle?: boolean } = {}): Prompt {
  const defaultVersion = prompt.versions.find((version) => version.id === prompt.defaultVersionId) || prompt.versions[0];
  return {
    ...prompt,
    title: options.preserveTitle ? prompt.title : limitPromptTitle(prompt.title),
    command: prompt.command.startsWith("/") ? prompt.command : `/${prompt.command}`,
    aliases: (prompt.aliases || []).map((alias) => (alias.startsWith("/") ? alias : `/${alias}`)),
    tags: prompt.tags || [],
    variants: prompt.variants || [],
    versions: prompt.versions || [],
    defaultVersionId: defaultVersion?.id || prompt.defaultVersionId || "v1",
    body: prompt.body || defaultVersion?.content || "",
    variables: ensureVariableDefinitions(defaultVersion?.content || "", prompt.variables || {}),
    updatedAt: prompt.updatedAt || nowIso(),
    createdAt: prompt.createdAt || nowIso(),
    usageCount: prompt.usageCount || 0
  };
}

function normalizedCommandSet(prompt: Prompt): Set<string> {
  return new Set([prompt.command, ...prompt.aliases].map((value) => value.toLowerCase()));
}

function toStoredPrompt(prompt: Prompt): StoredPrompt {
  return {
    ...prompt,
    commandTokens: [...normalizedCommandSet(prompt)]
  };
}

function fromStoredPrompt(prompt: StoredPrompt): Prompt {
  const { commandTokens: _commandTokens, ...publicPrompt } = prompt;
  return publicPrompt;
}

function promptSnapshot(prompts: Pick<Prompt, "id">[]): string {
  return JSON.stringify([...prompts].sort((first, second) => first.id < second.id ? -1 : first.id > second.id ? 1 : 0), (_key, value: unknown) => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const record = value as Record<string, unknown>;
      return Object.fromEntries(Object.keys(record).sort().map((key) => [key, record[key]]));
    }
    return value;
  });
}

// Authoring timestamps are not revision tokens; structural edits can share a timestamp.
export function authoringSnapshot(prompt: Prompt): string {
  const { usageCount, useCount, lastUsedAt, hostUseStats, updatedAt, ...authored } = prompt;
  return promptSnapshot([authored]);
}

export class DexiePromptRepository implements PromptRepository {
  async list(): Promise<Prompt[]> {
    await this.ensureSeeded();
    const prompts = await db.prompts.orderBy("updatedAt").reverse().toArray();
    return prompts.map(fromStoredPrompt);
  }

  async get(id: string): Promise<Prompt | undefined> {
    await this.ensureSeeded();
    const prompt = await db.prompts.get(id);
    return prompt ? fromStoredPrompt(prompt) : undefined;
  }

  async save(prompt: Prompt, options: { minorEdit?: boolean; changelog?: string; content?: string; expectedPrompt: null }): Promise<FirstSaveResult>;
  async save(prompt: Prompt, options?: { minorEdit?: boolean; changelog?: string; content?: string; expectedPrompt?: Prompt }): Promise<Prompt>;
  async save(prompt: Prompt, options: { minorEdit?: boolean; changelog?: string; content?: string; expectedPrompt?: Prompt | null } = {}): Promise<Prompt | FirstSaveResult> {
    let saved: Prompt | undefined;

    await db.transaction("rw", db.prompts, async () => {
      const existing = await db.prompts.get(prompt.id);
      if (options.expectedPrompt === null && existing) {
        throw new Error("Save failed: this prompt identity is already saved. Check the saved library before creating it again.");
      }
      if (options.expectedPrompt && (options.expectedPrompt.id !== prompt.id || !existing || authoringSnapshot(fromStoredPrompt(existing)) !== authoringSnapshot(options.expectedPrompt))) {
        throw new Error("Save failed: this prompt changed since editing began. Reload it before saving again.");
      }
      const usage = options.expectedPrompt && existing ? {
        usageCount: existing.usageCount,
        useCount: existing.useCount,
        lastUsedAt: existing.lastUsedAt,
        hostUseStats: existing.hostUseStats
      } : {};
      let next = normalizePrompt({ ...prompt, ...usage, updatedAt: nowIso() }, {
        preserveTitle: existing !== undefined && prompt.title === existing.title
      });

      const content = options.content;
      if (existing && !options.minorEdit && content !== undefined) {
        next = createVersion(next, content, options.changelog || "Saved edit");
        next.variables = ensureVariableDefinitions(content, prompt.variables);
      } else if (content !== undefined) {
        next.versions = next.versions.map((version) =>
          version.id === next.defaultVersionId ? { ...version, content, changelog: options.changelog || version.changelog } : version
        );
        next.variables = ensureVariableDefinitions(content, prompt.variables);
      }

      const nextCommands = [...normalizedCommandSet(next)];
      const conflicts = await db.prompts.where("commandTokens").anyOf(nextCommands).toArray();
      const conflict = conflicts.find((candidate) => candidate.id !== next.id);
      if (conflict) {
        throw new Error(`Command collision with "${conflict.title}". Choose a different command or alias.`);
      }

      await db.prompts.put(toStoredPrompt(next));
      saved = next;
    });

    if (options.expectedPrompt === null) {
      try {
        await notifyPromptDeckStateChanged("prompts");
        return { prompt: saved!, refreshNeeded: false };
      } catch {
        return { prompt: saved!, refreshNeeded: true };
      }
    }
    await notifyPromptDeckStateChanged("prompts");
    return saved!;
  }

  async delete(id: string): Promise<void> {
    await db.prompts.delete(id);
    await notifyPromptDeckStateChanged("prompts");
  }

  async duplicate(id: string): Promise<Prompt> {
    const storedPrompt = await db.prompts.get(id);
    const prompt = storedPrompt ? fromStoredPrompt(storedPrompt) : undefined;
    if (!prompt) throw new Error("Prompt was not found.");
    const now = nowIso();
    const copyId = `${prompt.id}-copy-${Date.now().toString(36)}`;
    const copy: Prompt = {
      ...prompt,
      id: copyId,
      title: limitPromptTitle(`${prompt.title} Copy`),
      command: `/${prompt.command.replace(/^\//, "")}-copy`,
      aliases: [],
      createdAt: now,
      updatedAt: now,
      lastUsedAt: undefined,
      usageCount: 0,
      versions: prompt.versions.map((version) => ({ ...version, promptId: copyId })),
      variants: prompt.variants.map((variant) => ({ ...variant, promptId: copyId }))
    };
    return this.save(copy, { minorEdit: true });
  }

  async recordUsage(id: string, host?: string): Promise<void> {
    let recorded = false;
    await db.transaction("rw", db.prompts, async () => {
      const prompt = await db.prompts.get(id);
      if (!prompt) return;
      const now = nowIso();
      const hostUseStats = { ...(prompt.hostUseStats || {}) };
      if (host) {
        const current = hostUseStats[host] || { useCount: 0 };
        hostUseStats[host] = {
          useCount: current.useCount + 1,
          lastUsedAt: now
        };
      }
      await db.prompts.put({
        ...prompt,
        usageCount: (prompt.usageCount || 0) + 1,
        useCount: (prompt.useCount || prompt.usageCount || 0) + 1,
        lastUsedAt: now,
        hostUseStats
      });
      recorded = true;
    });
    if (recorded) await notifyPromptDeckStateChanged("usage");
  }

  async replaceAll(prompts: Prompt[], expectedPrompts?: Prompt[]): Promise<void> {
    await db.transaction("rw", db.prompts, async () => {
      if (expectedPrompts) {
        const current = (await db.prompts.toArray()).map(fromStoredPrompt);
        if (promptSnapshot(current) !== promptSnapshot(expectedPrompts)) throw new Error(IMPORT_STALE_ERROR);
      }
      await db.prompts.clear();
      await db.prompts.bulkPut(prompts.map((prompt) => toStoredPrompt(normalizePrompt(prompt, { preserveTitle: true }))));
    });
    try {
      await notifyPromptDeckStateChanged("import");
    } catch {
      throw new Error(IMPORT_COMMITTED_ERROR);
    }
  }

  async ensureSeeded(): Promise<void> {
    let seededNow = false;
    await db.transaction("rw", db.prompts, db.meta, async () => {
      const seeded = await db.meta.get("seeded");
      if (seeded?.value) return;
      const count = await db.prompts.count();
      if (count === 0) {
        await db.prompts.bulkPut(seedPrompts.map((prompt) => toStoredPrompt(normalizePrompt(prompt))));
        seededNow = true;
      }
      await db.meta.put({ key: "seeded", value: true });
    });
    if (seededNow) await notifyPromptDeckStateChanged("seed");
  }
}

export function createPromptFromCommand(command: string): Prompt {
  const now = nowIso();
  const normalizedCommand = command.startsWith("/") ? command : `/${command}`;
  const id = normalizedCommand.replace(/^\//, "").toLowerCase();
  return {
    id,
    title: titleFromCommand(normalizedCommand),
    command: normalizedCommand,
    aliases: [],
    tags: [],
    description: "",
    defaultVersionId: "v1",
    versions: [
      {
        id: "v1",
        promptId: id,
        label: "Original",
        content: "",
        changelog: "Created prompt",
        createdAt: now,
        createdBy: "local user",
        isDefault: true
      }
    ],
    variants: [],
    variables: {},
    createdAt: now,
    updatedAt: now,
    usageCount: 0
  };
}

export const promptRepository = new DexiePromptRepository();
