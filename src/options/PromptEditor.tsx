import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Braces, FileText, GitBranch, Plus, Save, SlidersHorizontal, Trash2 } from "lucide-react";
import type { Prompt, PromptVariant, PromptVariableDefinition } from "../shared/models/prompt";
import { compilePrompt, ensureVariableDefinitions } from "../shared/promptCompiler/compiler";
import { COMMAND_SLUG_PATTERN, limitPromptTitle, MAX_PROMPT_TITLE_LENGTH, nowIso } from "../shared/utils/id";
import { authoringSnapshot } from "../shared/storage/promptRepository";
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
  browserTrigger,
  missing = false,
  newPrompt = false,
  focusTitleOnMount = false,
  creationUnconfirmed = false,
  railProposal,
  onDraftStateChange,
  onDiscardDeleted,
  onDiscardNew,
  onCheckCreation,
  onReadLatest,
  onSave,
  onDelete
}: {
  prompt: Prompt;
  status: string;
  persistedPrompt?: Prompt;
  browserTrigger?: string;
  missing?: boolean;
  newPrompt?: boolean;
  focusTitleOnMount?: boolean;
  creationUnconfirmed?: boolean;
  railProposal?: { prompt: Prompt; replaceContent: boolean };
  onDraftStateChange?(baseline: Prompt, dirty: boolean, snapshotDraft: () => string): void;
  onDiscardDeleted?(canDiscard: () => boolean): Promise<Prompt | undefined>;
  onDiscardNew?(): void;
  onCheckCreation?(): Promise<void>;
  onReadLatest?(id: string): Promise<Prompt | undefined>;
  onSave(prompt: Prompt, content: string, minorEdit: boolean, changelog: string, expectedPrompt: Prompt | null): Promise<Prompt | void>;
  onDelete(id: string): Promise<void>;
}) {
  const titleInput = useRef<HTMLInputElement>(null);
  const titleFocusRequested = useRef(focusTitleOnMount);
  const [draft, setDraft] = useState(prompt);
  const [content, setContent] = useState(currentContent(prompt));
  const [aliasesText, setAliasesText] = useState(prompt.aliases.join(", "));
  const [minorEdit, setMinorEdit] = useState(false);
  const [changelog, setChangelog] = useState("Saved edit");
  const draftBaseline = useRef(persistedPrompt);
  const [conflict, setConflict] = useState(false);
  const conflictNotice = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const [readingDeleted, setReadingDeleted] = useState(false);
  const [checkingCreation, setCheckingCreation] = useState(false);
  const deletedReadPending = useRef(false);
  const pending = useRef(false);
  const local = useRef({ draft, content, aliasesText, minorEdit, changelog });
  local.current = { draft, content, aliasesText, minorEdit, changelog };
  const snapshotDraft = useCallback(() => JSON.stringify(local.current), []);

  const differs = (candidate: Prompt, text: string, baseline: Prompt) =>
    candidate.title !== baseline.title || candidate.command !== baseline.command ||
    candidate.description !== baseline.description ||
    JSON.stringify(candidate.aliases) !== JSON.stringify(baseline.aliases) ||
    JSON.stringify(candidate.tags) !== JSON.stringify(baseline.tags) ||
    text !== currentContent(baseline) ||
    editableVariants(candidate.variants) !== editableVariants(baseline.variants) ||
    editableVariables(candidate.variables) !== editableVariables(baseline.variables) ||
    JSON.stringify(candidate.versions) !== JSON.stringify(baseline.versions) ||
    candidate.defaultVersionId !== baseline.defaultVersionId;
  const dirty = differs(draft, content, draftBaseline.current) || minorEdit || changelog !== "Saved edit";

  useLayoutEffect(() => {
    onDraftStateChange?.(draftBaseline.current, dirty, snapshotDraft);
  });

  useLayoutEffect(() => {
    if (!dirty || draft.id !== prompt.id) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [dirty, draft.id, prompt.id]);

  useLayoutEffect(() => {
    if (!titleFocusRequested.current) return;
    titleFocusRequested.current = false;
    titleInput.current?.focus();
    titleInput.current?.select();
  }, []);

  const adopt = (saved: Prompt) => {
    draftBaseline.current = saved;
    setDraft(saved);
    setContent(currentContent(saved));
    setAliasesText(saved.aliases.join(", "));
    setMinorEdit(false);
    setChangelog("Saved edit");
    setConflict(false);
  };

  useEffect(() => {
    if (local.current.draft.id !== prompt.id) {
      adopt(persistedPrompt);
      return;
    }
    if (pending.current || missing || newPrompt) return;
    if (authoringSnapshot(persistedPrompt) === authoringSnapshot(draftBaseline.current)) return;
    const current = local.current;
    if (differs(current.draft, current.content, draftBaseline.current) || current.minorEdit || current.changelog !== "Saved edit") {
      setConflict(true);
    } else {
      adopt(persistedPrompt);
    }
  }, [prompt.id, persistedPrompt, saving, missing, newPrompt]);

  useLayoutEffect(() => {
    const notice = conflictNotice.current;
    if ((!conflict && !missing && !creationUnconfirmed) || !notice) return;
    let scroller = notice.parentElement;
    while (scroller && !(/auto|scroll/.test(getComputedStyle(scroller).overflowY) && scroller.scrollHeight > scroller.clientHeight)) {
      scroller = scroller.parentElement;
    }
    if (!scroller) return;
    const previousPadding = scroller.style.scrollPaddingTop;
    const noticeBox = notice.getBoundingClientRect();
    scroller.style.scrollPaddingTop = `${noticeBox.height + 8}px`;
    const active = document.activeElement;
    if (active instanceof HTMLElement && notice.parentElement?.contains(active) && !notice.contains(active)) {
      const fieldBox = active.getBoundingClientRect();
      if (fieldBox.bottom > noticeBox.top - 8 && fieldBox.top < noticeBox.bottom + 8) {
        scroller.scrollBy({ top: fieldBox.top - noticeBox.bottom - 8 });
      }
    }
    return () => { scroller.style.scrollPaddingTop = previousPadding; };
  }, [conflict, missing, creationUnconfirmed]);

  useLayoutEffect(() => {
    if (!railProposal || railProposal.prompt.id !== local.current.draft.id) return;
    const proposed = railProposal.prompt;
    setDraft((current) => ({ ...current, versions: proposed.versions, defaultVersionId: proposed.defaultVersionId }));
    if (railProposal.replaceContent) setContent(currentContent(proposed));
  }, [railProposal]);

  const compiled = useMemo(() => compilePrompt({ content, definitions: draft.variables }), [content, draft.variables]);
  const commandInvalid = draft.command.replace(/^\//, "").length === 0;
  const savedBrowserCommand = browserTrigger !== undefined && !newPrompt && !missing && !creationUnconfirmed &&
    persistedPrompt && draft.command === persistedPrompt.command &&
    persistedPrompt.command.startsWith("/") && COMMAND_SLUG_PATTERN.test(persistedPrompt.command.slice(1))
    ? browserTrigger + persistedPrompt.command.slice(1)
    : undefined;
  const invalidAlias = draft.aliases.find((alias) => !COMMAND_SLUG_PATTERN.test(alias.replace(/^\//, "")));
  const aliasesInvalid = invalidAlias !== undefined;

  const save = async () => {
    if (pending.current || conflict || missing || creationUnconfirmed) return;
    const submitted = local.current;
    const expected = newPrompt ? null : draftBaseline.current;
    pending.current = true;
    setSaving(true);
    const next = {
      ...submitted.draft,
      usageCount: prompt.usageCount,
      useCount: prompt.useCount,
      lastUsedAt: prompt.lastUsedAt,
      hostUseStats: prompt.hostUseStats,
      body: submitted.content,
      variables: ensureVariableDefinitions(submitted.content, submitted.draft.variables),
      updatedAt: nowIso()
    };
    try {
      const acknowledged = await onSave(next, submitted.content, submitted.minorEdit, submitted.changelog, expected);
      if (!acknowledged || local.current.draft.id !== submitted.draft.id) return;
      const current = local.current;
      if (JSON.stringify(current) === JSON.stringify(submitted)) {
        adopt(acknowledged);
      } else {
        // Later input is still a draft, but its next Save must extend the acknowledged history.
        draftBaseline.current = acknowledged;
        setDraft({ ...current.draft, versions: acknowledged.versions, defaultVersionId: acknowledged.defaultVersionId });
        if (current.minorEdit === submitted.minorEdit) setMinorEdit(false);
        if (current.changelog === submitted.changelog) setChangelog("Saved edit");
        setConflict(false);
      }
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  const discardAndReadLatest = async () => {
    const id = local.current.draft.id;
    const latest = onReadLatest ? await onReadLatest(id) : persistedPrompt;
    if (latest && local.current.draft.id === id) adopt(latest);
  };

  const discardDeleted = async () => {
    if (deletedReadPending.current) return;
    const id = local.current.draft.id;
    const submitted = JSON.stringify(local.current);
    const canDiscard = () => local.current.draft.id === id && JSON.stringify(local.current) === submitted;
    deletedReadPending.current = true;
    setReadingDeleted(true);
    try {
      const latest = await onDiscardDeleted?.(canDiscard);
      if (latest && canDiscard()) adopt(latest);
    } finally {
      deletedReadPending.current = false;
      setReadingDeleted(false);
    }
  };

  const checkCreation = async () => {
    if (checkingCreation) return;
    setCheckingCreation(true);
    try {
      await onCheckCreation?.();
    } finally {
      setCheckingCreation(false);
    }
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
      <header className="mb-7 flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0 flex-[1_1_16rem]">
          <div className="mb-3 flex items-center gap-2">
            <Badge tone="green">Local-first</Badge>
            {!newPrompt ? <Badge>{draft.versions.length} {draft.versions.length === 1 ? "version" : "versions"}</Badge> : null}
            {!newPrompt ? <Badge>{prompt.usageCount || 0} {prompt.usageCount === 1 ? "use" : "uses"}</Badge> : null}
          </div>
          <input
            ref={titleInput}
            className="w-full border-0 bg-transparent p-0 text-3xl font-semibold tracking-[-0.04em] text-[var(--pd-text)] outline-none placeholder:text-[var(--pd-text-subtle)] focus:ring-0"
            value={draft.title}
            maxLength={MAX_PROMPT_TITLE_LENGTH}
            onChange={(event) => setDraft({ ...draft, title: limitPromptTitle(event.target.value) })}
            aria-label="Prompt title"
          />
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--pd-text-muted)]">{newPrompt
            ? creationUnconfirmed ? "Check the saved library before deciding how to continue." : "Save this draft to add it to your local library."
            : "Edit the reusable prompt that appears in the browser autocomplete. Saves create a new immutable version unless you mark the change as minor."}</p>
        </div>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3">
          <SaveState status={status} dirty={dirty || missing || newPrompt} />
          <div className="flex max-w-full flex-wrap items-center gap-3">
            {newPrompt ? (
              <Button variant="ghost" onClick={onDiscardNew}>Discard unsaved draft</Button>
            ) : (
              <Button variant="ghost" className="text-[var(--pd-danger)] hover:bg-[color-mix(in_srgb,var(--pd-danger)_12%,transparent)]" onClick={() => onDelete(draft.id)} disabled={missing}>
                <Trash2 size={15} /> Delete
              </Button>
            )}
            <Button
              variant="primary"
              onClick={save}
              disabled={commandInvalid || aliasesInvalid || conflict || saving || missing || creationUnconfirmed}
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
        </div>
      </header>

      {newPrompt ? (
        <div
          ref={creationUnconfirmed ? conflictNotice : undefined}
          data-pd-editor-new=""
          data-pd-editor-conflict={creationUnconfirmed ? "" : undefined}
          role={creationUnconfirmed ? "alert" : undefined}
          className={creationUnconfirmed
            ? "sticky top-0 z-10 mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100"
            : "mb-5 rounded-xl border border-[var(--pd-border)] bg-[var(--pd-surface-muted)] p-4 text-sm"}
        >
          <p>{creationUnconfirmed
            ? "Your draft is still in this tab. Copy what you want to keep before reloading or closing this tab."
            : "This new prompt is not saved yet. Your draft is only in this tab until you Save. Copy what you want to keep before reloading or closing this tab."}</p>
          {creationUnconfirmed ? (
            <div className="mt-3">
              <p>The Save outcome could not be confirmed. Check the saved library before deciding whether to save again.</p>
              <Button className="mt-3" onClick={checkCreation} disabled={checkingCreation}>Check saved library</Button>
            </div>
          ) : null}
        </div>
      ) : missing ? (
        <div ref={conflictNotice} role="alert" data-pd-editor-conflict="" data-pd-editor-deleted="" className="sticky top-0 z-10 mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          <p>This prompt was deleted from the saved library. Your draft is still in this tab. Copy any fields you want to reuse before discarding it or closing this tab. Reloading will lose this draft.</p>
          <Button className="mt-3" onClick={discardDeleted} disabled={readingDeleted}>Discard draft and continue</Button>
        </div>
      ) : conflict ? (
        <div ref={conflictNotice} role="alert" data-pd-editor-conflict="" className="sticky top-0 z-10 mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          <p>This prompt was saved elsewhere. Your draft is kept here. Discard it and load the saved prompt before saving again.</p>
          <Button className="mt-3" onClick={discardAndReadLatest}>Discard draft and load saved</Button>
        </div>
      ) : null}

      <div className="space-y-5">
        <Card className="p-5">
          <SectionHeader icon={<SlidersHorizontal size={16} />} title="Prompt details" description="Keep commands short and memorable. Aliases and tags improve autocomplete ranking." />
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <Field
              label="Command"
              hint={<>
                The leading / is fixed. Use letters, numbers, hyphens, or underscores. Other characters are removed as you type.
                {savedBrowserCommand ? <span className="mt-1 block">Type <code className="whitespace-pre-wrap font-mono text-[var(--pd-text)] [overflow-wrap:anywhere]">{savedBrowserCommand}</code> in an editor to reuse the saved prompt.</span> : null}
              </>}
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
            {!newPrompt ? <label className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--pd-border)] bg-[var(--pd-surface-elevated)] px-3 text-sm text-[var(--pd-text)] shadow-[var(--pd-shadow-xs)]">
              <input className="h-4 w-4 rounded border-[var(--pd-border)] bg-[var(--pd-surface)] text-[var(--pd-accent)] focus:ring-[var(--pd-accent)]" type="checkbox" checked={minorEdit} onChange={(event) => setMinorEdit(event.target.checked)} />
              Minor edit without version
            </label> : null}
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
