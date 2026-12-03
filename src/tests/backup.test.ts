import { describe, expect, it } from "vitest";
import {
  BACKUP_KIND,
  BACKUP_SCHEMA_VERSION,
  applyImportPlanToState,
  createBackup,
  createImportPlan,
  migrateBackupToCurrent,
  stringifyBackup,
  validateBackup
} from "../shared/backup";
import type { Prompt, PromptDeckSettings } from "../shared/models/prompt";
import { seedPrompts } from "../shared/seedPrompts";
import { defaultSettings } from "../shared/settings/defaultSettings";

function clonePrompt(prompt: Prompt, patch: Partial<Prompt> = {}): Prompt {
  return JSON.parse(JSON.stringify({ ...prompt, ...patch })) as Prompt;
}

function withVersions(prompt: Prompt, versions: Array<{ id: string; content: string }>, defaultVersionId = versions[versions.length - 1].id): Prompt {
  return clonePrompt(prompt, {
    defaultVersionId,
    body: versions.find((version) => version.id === defaultVersionId)?.content,
    versions: versions.map((version) => ({
      id: version.id,
      promptId: prompt.id,
      label: version.id,
      content: version.content,
      changelog: `Version ${version.id}`,
      createdAt: `2026-05-06T00:00:00.000Z`,
      createdBy: "local user",
      isDefault: version.id === defaultVersionId
    }))
  });
}

const settings: PromptDeckSettings = { ...defaultSettings, trigger: ";;", theme: "dark" };

describe("backup import/export", () => {
  it("exports prompts and settings in a backup envelope", () => {
    const backup = createBackup(seedPrompts, settings);
    expect(backup.kind).toBe(BACKUP_KIND);
    expect(backup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(backup.data.prompts).toHaveLength(seedPrompts.length);
    expect(backup.data.settings?.trigger).toBe(";;");
  });

  it("validates an exported backup", () => {
    const raw = JSON.parse(stringifyBackup(createBackup(seedPrompts, settings))) as unknown;
    const result = validateBackup(raw);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.backup.data.prompts[0].versions[0].content).toBe(seedPrompts[0].versions[0].content);
  });

  it("rejects duplicate record IDs without choosing a record to retain", () => {
    const first = clonePrompt(seedPrompts[0], { id: "repeated-id" });
    const second = clonePrompt(seedPrompts[1], { id: "repeated-id" });
    const result = validateBackup(createBackup([first, second], settings));

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0]).toContain("Keep the original backup");
      expect(result.errors).toContain('Prompt records 1 and 2 share ID "repeated-id".');
    }
  });

  it("quotes control characters in ambiguous backup identifiers", () => {
    const id = "synthetic" + String.fromCharCode(27, 155, 10);
    const first = clonePrompt(seedPrompts[0], { id });
    const second = clonePrompt(seedPrompts[1], { id });
    const result = validateBackup(createBackup([first, second], settings));

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[1]).toContain('"synthetic\\u001b\\u009b\\n"');
  });

  it("detects cross-record aliases after migration and allows repeated aliases within a record", () => {
    const first = clonePrompt(seedPrompts[0], { aliases: ["/reserved", "RESERVED"] });
    const second = clonePrompt(seedPrompts[1], { command: "/Reserved" });
    const backup = { ...createBackup([first, second], settings), schemaVersion: 0 };
    const result = validateBackup(backup);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toContain('Prompt records 1 and 2 both use "/reserved".');

    const valid = validateBackup({ ...backup, data: { ...backup.data, prompts: [first] } });
    expect(valid.ok).toBe(true);
    if (valid.ok) expect(valid.backup.data.prompts[0].aliases).toEqual(first.aliases);
  });

  it("fails invalid, wrong-kind, future, and corrupted backups clearly", () => {
    expect(validateBackup({}).ok).toBe(false);
    expect(validateBackup({ kind: "other", schemaVersion: 1, data: { prompts: [] } }).ok).toBe(false);
    expect(validateBackup({ kind: BACKUP_KIND, schemaVersion: 999, data: { prompts: [] } }).ok).toBe(false);
    const corrupted = validateBackup({ kind: BACKUP_KIND, schemaVersion: 1, appVersion: "x", exportedAt: "now", data: { prompts: [{}] } });
    expect(corrupted.ok).toBe(false);
    if (!corrupted.ok) expect(corrupted.errors.join(" ")).toContain("damaged");
  });

  it("migrates older backup envelopes", () => {
    const migrated = migrateBackupToCurrent({
      kind: BACKUP_KIND,
      schemaVersion: 0,
      exportedAt: "2026-01-01T00:00:00.000Z",
      data: { prompts: seedPrompts, settings: { trigger: ";;" } }
    });
    expect(migrated.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(migrated.data.settings?.trigger).toBe(";;");
  });

  it("merge safely imports only new prompts and skips conflicts", () => {
    const current = [clonePrompt(seedPrompts[0])];
    const importedNew = clonePrompt(seedPrompts[1]);
    const backup = createBackup([clonePrompt(seedPrompts[0]), importedNew], settings);
    const plan = createImportPlan(current, defaultSettings, backup);
    const result = applyImportPlanToState(plan, "merge-safe");
    expect(plan.summary.conflictCount).toBe(0);
    expect(plan.summary.unchangedPromptCount).toBe(1);
    expect(result.prompts.map((prompt) => prompt.id).sort()).toEqual([current[0].id, importedNew.id].sort());
    expect(result.skippedConflictCount).toBe(0);
  });

  it("does not flag identical prompts with identical versions as conflicts", () => {
    const local = clonePrompt(seedPrompts[0], {
      updatedAt: "2026-05-06T10:00:00.000Z",
      lastUsedAt: "2026-05-06T10:05:00.000Z",
      usageCount: 8
    });
    const imported = clonePrompt(seedPrompts[0], {
      updatedAt: "2026-05-01T10:00:00.000Z",
      lastUsedAt: undefined,
      usageCount: 0
    });
    const plan = createImportPlan([local], defaultSettings, createBackup([imported], settings));

    expect(plan.conflicts).toHaveLength(0);
    expect(plan.unchangedPrompts).toHaveLength(1);
    expect(plan.summary.unchangedPromptCount).toBe(1);
  });

  it("merges compatible prompts when the imported backup has more versions", () => {
    const local = withVersions(seedPrompts[0], [{ id: "v1", content: "one" }], "v1");
    const imported = withVersions(
      seedPrompts[0],
      [
        { id: "v1", content: "one" },
        { id: "v2", content: "two" }
      ],
      "v2"
    );
    const plan = createImportPlan([local], defaultSettings, createBackup([imported], settings));
    const result = applyImportPlanToState(plan, "merge-safe");

    expect(plan.summary.conflictCount).toBe(0);
    expect(plan.summary.mergedPromptCount).toBe(1);
    expect(result.mergedPromptCount).toBe(1);
    expect(result.prompts[0].versions.map((version) => version.id)).toEqual(["v1", "v2"]);
    expect(result.prompts[0].defaultVersionId).toBe("v2");
  });

  it("keeps the local prompt when the backup version history is only a subset", () => {
    const local = withVersions(
      seedPrompts[0],
      [
        { id: "v1", content: "one" },
        { id: "v2", content: "two" }
      ],
      "v2"
    );
    const imported = withVersions(seedPrompts[0], [{ id: "v1", content: "one" }], "v1");
    const plan = createImportPlan([local], defaultSettings, createBackup([imported], settings));
    const result = applyImportPlanToState(plan, "merge-safe");

    expect(plan.summary.conflictCount).toBe(0);
    expect(plan.summary.unchangedPromptCount).toBe(1);
    expect(result.prompts[0].versions.map((version) => version.id)).toEqual(["v1", "v2"]);
    expect(result.prompts[0].defaultVersionId).toBe("v2");
  });

  it("merges deleted-version histories when shared versions still match", () => {
    const local = withVersions(
      seedPrompts[0],
      [
        { id: "v1", content: "one" },
        { id: "v3", content: "three" }
      ],
      "v3"
    );
    const imported = withVersions(
      seedPrompts[0],
      [
        { id: "v1", content: "one" },
        { id: "v2", content: "two" }
      ],
      "v2"
    );
    const plan = createImportPlan([local], defaultSettings, createBackup([imported], settings));
    const result = applyImportPlanToState(plan, "merge-safe");

    expect(plan.summary.conflictCount).toBe(0);
    expect(plan.summary.mergedPromptCount).toBe(1);
    expect(result.prompts[0].versions.map((version) => version.id)).toEqual(["v1", "v3", "v2"]);
    expect(result.prompts[0].defaultVersionId).toBe("v3");
  });

  it("still reports a conflict when the same version id has different content", () => {
    const local = withVersions(seedPrompts[0], [{ id: "v1", content: "local" }], "v1");
    const imported = withVersions(seedPrompts[0], [{ id: "v1", content: "imported" }], "v1");
    const plan = createImportPlan([local], defaultSettings, createBackup([imported], settings));

    expect(plan.summary.conflictCount).toBe(1);
  });

  it("merge and update replaces conflicts", () => {
    const local = clonePrompt(seedPrompts[0], { title: "Local title" });
    const imported = clonePrompt(seedPrompts[0], { title: "Imported title" });
    const result = applyImportPlanToState(createImportPlan([local], defaultSettings, createBackup([imported], settings)), "merge-update");
    expect(result.prompts).toHaveLength(1);
    expect(result.prompts[0].title).toBe("Imported title");
    expect(result.settings.theme).toBe("dark");
  });

  it("replace clears existing data and restores backup", () => {
    const result = applyImportPlanToState(createImportPlan([seedPrompts[0]], defaultSettings, createBackup([seedPrompts[1]], settings)), "replace");
    expect(result.prompts).toHaveLength(1);
    expect(result.prompts[0].id).toBe(seedPrompts[1].id);
    expect(result.replacedPromptCount).toBe(1);
  });

  it("detects command conflicts even when ids differ", () => {
    const local = clonePrompt(seedPrompts[0], { id: "local-paper", command: "/paper-reading" });
    const imported = clonePrompt(seedPrompts[0], { id: "imported-paper", command: "/paper-reading", title: "Different imported prompt" });
    const plan = createImportPlan([local], defaultSettings, createBackup([imported], settings));
    expect(plan.conflicts[0].reason).toBe("command");
  });

  it.each(["merge-safe", "merge-update"] as const)("keeps an unrelated local alias owner in %s", (mode) => {
    const owner = clonePrompt(seedPrompts[0], { aliases: ["/reserved"] });
    const incoming = clonePrompt(seedPrompts[1], { command: "RESERVED" });
    const peer = clonePrompt(seedPrompts[2]);
    const plan = createImportPlan([owner], defaultSettings, createBackup([incoming, peer], settings));

    expect(plan.conflicts).toMatchObject([
      { reason: "token", token: "/reserved", importedPromptId: incoming.id, localPromptId: owner.id }
    ]);
    const result = applyImportPlanToState(plan, mode);
    expect(result.prompts).toEqual([owner, peer]);
    expect(result.skippedConflictCount).toBe(1);
    expect(result.replacedPromptCount).toBe(0);
  });

  it("does not let a same-id update claim a second local primary command", () => {
    const [first, second] = seedPrompts;
    const incoming = clonePrompt(first, { command: second.command });
    const plan = createImportPlan([first, second], defaultSettings, createBackup([incoming], settings));

    expect(plan.conflicts).toMatchObject([{ reason: "token", localPromptId: second.id }]);
    expect(applyImportPlanToState(plan, "merge-update").prompts).toEqual([first, second]);
  });

  it("treats effective placeholder changes as conflicts even when history is identical", () => {
    const base = withVersions(seedPrompts[0], [{ id: "v1", content: "Hello {{audience}}" }]);
    const local = clonePrompt(base, {
      variables: { audience: { name: "audience", required: true, defaultValue: "local" } }
    });
    const imported = clonePrompt(base, {
      variables: { audience: { name: "audience", required: true, defaultValue: "imported" } }
    });
    const plan = createImportPlan([local], defaultSettings, createBackup([imported], settings));

    expect(plan.summary).toMatchObject({ conflictCount: 1, unchangedPromptCount: 0 });
    expect(applyImportPlanToState(plan, "merge-safe").prompts[0].variables).toEqual(local.variables);
    expect(applyImportPlanToState(plan, "merge-update").prompts[0].variables).toEqual(imported.variables);
  });

  it.each([true, false])("keeps absent and empty defaults equivalent for required=%s fields", (required) => {
    const base = withVersions(seedPrompts[0], [{ id: "v1", content: "Hello {{audience}}" }]);
    const audience = { name: "audience", required };
    const local = clonePrompt(base, { variables: { audience } });
    const planForDefault = (defaultValue: string) => {
      const imported = clonePrompt(base, { variables: { audience: { ...audience, defaultValue } } });
      return createImportPlan([local], defaultSettings, createBackup([imported], settings));
    };

    expect(planForDefault("").summary).toMatchObject({ conflictCount: 0, unchangedPromptCount: 1 });
    expect(planForDefault(" ").summary).toMatchObject({ conflictCount: 1, unchangedPromptCount: 0 });
  });

  it("adds new placeholder definitions with compatible history and preserves local recent values", () => {
    const first = { id: "v1", content: "Hello {{audience}}" };
    const local = clonePrompt(withVersions(seedPrompts[0], [first]), {
      variables: { audience: { name: "audience", required: true, recentValues: ["local"] } }
    });
    const place = { name: "place", required: false, defaultValue: "home", inputKind: "select", options: ["home", "office"] } as const;
    const imported = clonePrompt(withVersions(seedPrompts[0], [first, { id: "v2", content: "Hello {{audience}} at {{place}}" }]), {
      variables: {
        audience: { name: "audience", required: true, inputKind: "text", recentValues: ["remote"] },
        place: { ...place, options: [...place.options] }
      }
    });
    const plan = createImportPlan([local], defaultSettings, createBackup([imported], settings));

    expect(plan.summary).toMatchObject({ conflictCount: 0, mergedPromptCount: 1 });
    expect(applyImportPlanToState(plan, "merge-safe").prompts[0].variables).toEqual({
      audience: local.variables.audience, place
    });
  });
});


describe("complete settings-only backups", () => {
  it("accepts explicit current-schema settings and requires merge-update without prompt changes", () => {
    const validation = validateBackup(createBackup([], settings));
    expect(validation.ok).toBe(true);
    if (!validation.ok) return;
    const current = [clonePrompt(seedPrompts[0])];
    const plan = createImportPlan(current, defaultSettings, validation.backup);
    expect(() => applyImportPlanToState(plan, "merge-safe")).toThrow(/settings only.*merge-update/i);
    expect(() => applyImportPlanToState(plan, "replace")).toThrow(/settings only.*merge-update/i);
    const result = applyImportPlanToState(plan, "merge-update");
    expect(result.settingsOnly).toBe(true);
    expect(result.prompts).toBe(current);
    expect(result.settings).toEqual(settings);
    expect(result.replacedPromptCount).toBe(0);
  });

  it("rejects inferred emptiness, legacy and incomplete or malformed raw settings", () => {
    const valid = createBackup([], settings);
    const invalid = [
      { ...valid, schemaVersion: 0 },
      { ...valid, schemaVersion: 0, data: { settings } },
      { ...valid, data: { settings } },
      { ...valid, data: { prompts: {}, settings } },
      { ...valid, data: { prompts: [] } },
      { ...valid, data: { prompts: [], settings: null } },
      { ...valid, data: { prompts: [], settings: { trigger: "::" } } },
      { ...valid, data: { prompts: [], settings: { ...settings, rememberVariableValues: "yes" } } },
      { ...valid, data: { prompts: [], settings: { ...settings, telemetryEnabled: true } } },
      { ...valid, data: { prompts: [], settings: { ...settings, schemaVersion: 2 } } }
    ];
    for (const backup of invalid) expect(validateBackup(backup).ok).toBe(false);
  });
});
