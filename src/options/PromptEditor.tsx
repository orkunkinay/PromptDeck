import { useEffect, useMemo, useRef, useState } from "react";
import { Braces, FileText, GitBranch, Plus, Save, SlidersHorizontal, Trash2 } from "lucide-react";
import type { Prompt, PromptVariant, PromptVariableDefinition } from "../shared/models/prompt";
import { compilePrompt, ensureVariableDefinitions } from "../shared/promptCompiler/compiler";
import { COMMAND_SLUG_PATTERN, limitPromptTitle, MAX_PROMPT_TITLE_LENGTH, nowIso } from "../shared/utils/id";
import { removeVariant, upsertVariant } from "../shared/versioning/variantService";
import { Badge, Button, Card, CommandInput, Field, SaveState, SectionHeader, Select, TextArea, TextInput } from "./ui";
import { currentContent } from "./promptUtils";

function editableVariants(variants: PromptVariant[]): string {
  return JSON.stringify(variants.map(({ id, name, suffix, content, description }) => ({
    id, name, suffix, content, description: description || ""
  })));
}

function editableVariables(variables: Prompt["variables"]): string {
  return JSON.stringify(Object.entries(variables).sort(([left], [right]) => left.localeCompare(right)).map(([name, definition]) => ({
    name,
    required: definition.required !== false,
    inputKind: definition.inputKind || "text",
    defaultValue: definition.defaultValue || "",
    options: definition.options || [],
    recentValues: definition.recentValues || []
  })));
}

export function PromptEditor({
  prompt,
  status,
  persistedPrompt = prompt,
  onSave,
  onDelete
}: {
  prompt: Prompt;
  status: string;
  persistedPrompt?: Prompt;
  onSave(prompt: Prompt, content: string, minorEdit: boolean, changelog: string, expectedPrompt: Prompt): Promise<void>;
  onDelete(id: string): Promise<void>;
}) {
  const [draft, setDraft] = useState(prompt);
  const [content, setContent] = useState(currentContent(prompt));
  const [aliasesText, setAliasesText] = useState(prompt.aliases.join(", "));
  const [minorEdit, setMinorEdit] = useState(false);
  const [changelog, setChangelog] = useState("Saved edit");
  const authoringSnapshot = useMemo(() => JSON.stringify({
    ...prompt,
    usageCount: undefined,
    useCount: undefined,
    lastUsedAt: undefined,
    hostUseStats: undefined
  }), [prompt]);
  const previousAuthoringSnapshot = useRef(authoringSnapshot);
  const draftBaseline = useRef(persistedPrompt);

  // Runtime reloads return new objects even when the saved authoring data is identical.
  useEffect(() => {
    if (previousAuthoringSnapshot.current === authoringSnapshot) return;
    previousAuthoringSnapshot.current = authoringSnapshot;
    draftBaseline.current = persistedPrompt;
    setDraft(prompt);
    setContent(currentContent(prompt));
    setAliasesText(prompt.aliases.join(", "));
    setMinorEdit(false);
    setChangelog("Saved edit");
  }, [prompt, authoringSnapshot, persistedPrompt]);

  const compiled = useMemo(() => compilePrompt({ content, definitions: draft.variables }), [content, draft.variables]);
  const commandInvalid = draft.command.replace(/^\//, "").length === 0;
  const invalidAlias = draft.aliases.find((alias) => !COMMAND_SLUG_PATTERN.test(alias.replace(/^\//, "")));
  const aliasesInvalid = invalidAlias !== undefined;
  const dirty =
    draft.title !== prompt.title ||
    draft.command !== prompt.command ||
    draft.description !== prompt.description ||
    draft.aliases.join(",") !== prompt.aliases.join(",") ||
    draft.tags.join(",") !== prompt.tags.join(",") ||
    content !== currentContent(prompt) ||
    editableVariants(draft.variants) !== editableVariants(prompt.variants) ||
    editableVariables(draft.variables) !== editableVariables(prompt.variables);

  const save = async () => {
    const next = {
      ...draft,
      usageCount: prompt.usageCount,
      useCount: prompt.useCount,
      lastUsedAt: prompt.lastUsedAt,
      hostUseStats: prompt.hostUseStats,
      body: content,
      variables: ensureVariableDefinitions(content, draft.variables),
      updatedAt: nowIso()
    };
    await onSave(next, content, minorEdit, changelog, draftBaseline.current);
  };

  const addVariant = () => {
    setDraft(
      upsertVariant(draft, {
        name: "Short",
        suffix: "short",
        content,
        description: "Alternative prompt"
      })
    );
  };

  const updateVariant = (variant: PromptVariant, patch: Partial<PromptVariant>) => {
    setDraft(upsertVariant(draft, { ...variant, ...patch }));
  };

  const setVariable = (name: string, patch: Partial<PromptVariableDefinition>) => {
    setDraft({
      ...draft,
      variables: {
        ...draft.variables,
        [name]: { ...draft.variables[name], name, required: true, ...patch }
      }
    });
  };

  return (
    <div className="mx-auto max-w-5xl px-5 py-6 lg:px-8 lg:py-7">
      <header className="mb-7 flex items-start justify-between gap-6">
        <div className="min-w-0 flex-1">
          <div className="mb-3 flex items-center gap-2">
            <Badge tone="green">Local-first</Badge>
            <Badge>{draft.versions.length} {draft.versions.length === 1 ? "version" : "versions"}</Badge>
            <Badge>{prompt.usageCount || 0} {prompt.usageCount === 1 ? "use" : "uses"}</Badge>
          </div>
          <input
            className="w-full border-0 bg-transparent p-0 text-3xl font-semibold tracking-[-0.04em] text-[var(--pd-text)] outline-none placeholder:text-[var(--pd-text-subtle)] focus:ring-0"
            value={draft.title}
            maxLength={MAX_PROMPT_TITLE_LENGTH}
            onChange={(event) => setDraft({ ...draft, title: limitPromptTitle(event.target.value) })}
            aria-label="Prompt title"
          />
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--pd-text-muted)]">Edit the reusable prompt that appears in the browser autocomplete. Saves create a new immutable version unless you mark the change as minor.</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <SaveState status={status} dirty={dirty} />
          <Button variant="ghost" className="text-[var(--pd-danger)] hover:bg-[color-mix(in_srgb,var(--pd-danger)_12%,transparent)]" onClick={() => onDelete(draft.id)}>
            <Trash2 size={15} /> Delete
          </Button>
          <Button
            variant="primary"
            onClick={save}
            disabled={commandInvalid || aliasesInvalid}
            title={
              commandInvalid
                ? "Enter a command name after the / before saving."
                : aliasesInvalid
                  ? `Fix the alias "${invalidAlias}" before saving.`
                  : undefined
            }
          >
            <Save size={15} /> Save
          </Button>
        </div>
      </header>

      <div className="space-y-5">
        <Card className="p-5">
          <SectionHeader icon={<SlidersHorizontal size={16} />} title="Prompt details" description="Keep commands short and memorable. Aliases and tags improve autocomplete ranking." />
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <Field
              label="Command"
              hint="The leading / is fixed and can't be edited or removed. Only letters, numbers, hyphens, and underscores are allowed — spaces and other symbols are stripped as you type. The browser trigger remains configurable, default ;;."
              error={commandInvalid ? "Enter a command name after the /." : undefined}
            >
              <CommandInput
                value={draft.command}
                onChange={(command) => setDraft({ ...draft, command })}
                invalid={commandInvalid}
                aria-label="Command"
              />
            </Field>
            <Field
              label="Aliases"
              hint="Comma-separated shortcuts, for example /paper,/read-paper. Each one follows the same grammar as Command: letters, numbers, hyphens, and underscores after an optional leading /."
              error={aliasesInvalid ? `"${invalidAlias}" isn't a valid alias — use letters, numbers, hyphens, and underscores after the /.` : undefined}
            >
              <TextInput
                value={aliasesText}
                onChange={(event) => {
                  const value = event.target.value;
                  setAliasesText(value);
                  setDraft({ ...draft, aliases: value.split(",").map((alias) => alias.trim()).filter(Boolean) });
                }}
                aria-label="Aliases"
                aria-invalid={aliasesInvalid}
              />
            </Field>
            <Field label="Tags">
              <TextInput value={draft.tags.join(", ")} onChange={(event) => setDraft({ ...draft, tags: event.target.value.split(",").map((tag) => tag.trim()).filter(Boolean) })} />
            </Field>
            <Field label="Description">
              <TextInput value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
            </Field>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b border-[var(--pd-border)] p-5">
            <SectionHeader icon={<FileText size={16} />} title="Prompt content" description="This text is inserted exactly as saved. Placeholder tokens like {{paper_text}} are preserved." />
          </div>
          <TextArea aria-label="Prompt content" value={content} onChange={(event) => setContent(event.target.value)} className="h-[360px] rounded-none border-0 bg-[var(--pd-surface)] p-5 font-mono text-[13px] text-[var(--pd-text)] shadow-none focus:bg-[var(--pd-surface)] focus:border-transparent focus:ring-0" />
          <div className="flex flex-wrap items-end gap-3 border-t border-[var(--pd-border)] bg-[var(--pd-surface-muted)] p-4">
            <Field label="Version note" className="min-w-[260px] flex-1">
              <TextInput value={changelog} onChange={(event) => setChangelog(event.target.value)} aria-label="Changelog" />
            </Field>
            <label className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--pd-border)] bg-[var(--pd-surface-elevated)] px-3 text-sm text-[var(--pd-text)] shadow-[var(--pd-shadow-xs)]">
              <input className="h-4 w-4 rounded border-[var(--pd-border)] bg-[var(--pd-surface)] text-[var(--pd-accent)] focus:ring-[var(--pd-accent)]" type="checkbox" checked={minorEdit} onChange={(event) => setMinorEdit(event.target.checked)} />
              Minor edit without version
            </label>
          </div>
        </Card>

        <Card className="p-5">
          <SectionHeader
            icon={<Braces size={16} />}
            title="Placeholders"
            description="Detected from double-brace tokens. They are not prompted for during insertion; they remain in the prompt text."
            action={<Badge tone="blue">{compiled.variables.length} detected</Badge>}
          />
          <div className="mt-5 overflow-hidden rounded-xl border border-[var(--pd-border)]">
            {compiled.variables.length === 0 ? (
              <div className="p-4 text-sm text-[var(--pd-text-muted)]">No placeholders detected in this prompt.</div>
            ) : (
              compiled.variables.map((name) => {
                const variable = draft.variables[name] || { name, required: true };
                return (
                  <div className="grid gap-3 border-b border-[var(--pd-border-subtle)] p-3 last:border-b-0 md:grid-cols-[1fr_150px_1.4fr]" key={name}>
                    <div className="flex items-center">
                      <code className="rounded-lg bg-[var(--pd-bg-subtle)] px-2 py-1 text-xs font-semibold text-[var(--pd-text)]">{`{{${name}}}`}</code>
                    </div>
                    <Select
                      aria-label={`Input type for ${name}`}
                      value={variable.inputKind || "text"}
                      onChange={(event) => setVariable(name, { inputKind: event.target.value as PromptVariableDefinition["inputKind"] })}
                    >
                      <option value="text">Text</option>
                      <option value="textarea">Textarea</option>
                      <option value="select">Select</option>
                    </Select>
                    <TextInput
                      aria-label={`Default value for ${name}`}
                      value={variable.defaultValue || ""}
                      onChange={(event) => setVariable(name, { defaultValue: event.target.value })}
                      placeholder="Default value metadata"
                    />
                  </div>
                );
              })
            )}
          </div>
        </Card>

        <Card className="p-5">
          <SectionHeader
            icon={<GitBranch size={16} />}
            title="Variants"
            description="Intentional alternatives such as short, latex, academic, or prod."
            action={
              <Button onClick={addVariant}>
                <Plus size={15} /> Add variant
              </Button>
            }
          />
          <div className="mt-5 space-y-3">
            {draft.variants.length === 0 ? <div className="rounded-xl border border-dashed border-[var(--pd-border)] p-4 text-sm text-[var(--pd-text-muted)]">No variants yet.</div> : null}
            {draft.variants.map((variant) => (
              <div className="rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface-muted)] p-4" key={variant.id}>
                <div className="grid gap-3 md:grid-cols-[1fr_160px_auto]">
                  <TextInput value={variant.name} onChange={(event) => updateVariant(variant, { name: event.target.value })} aria-label="Variant name" />
                  <TextInput value={variant.suffix} onChange={(event) => updateVariant(variant, { suffix: event.target.value })} aria-label="Variant suffix" />
                  <Button variant="ghost" onClick={() => setDraft(removeVariant(draft, variant.id))}>
                    Remove
                  </Button>
                </div>
                <TextArea
                  aria-label={`Variant content for ${variant.name} (${variant.suffix})`}
                  className="mt-3 h-28 font-mono text-[13px]"
                  value={variant.content}
                  onChange={(event) => updateVariant(variant, { content: event.target.value })}
                />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
