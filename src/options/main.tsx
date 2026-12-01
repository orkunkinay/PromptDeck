import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "../shared/styles.css";
import type { Prompt, PromptDeckSettings } from "../shared/models/prompt";
import {
  applyImportPlanToState,
  backupFilename,
  createBackup,
  createImportPlan,
  parseBackupFile,
  stringifyBackup,
  type ImportMode,
  type ImportPlan,
  validateBackup
} from "../shared/backup";
import { promptToMarkdown } from "../shared/importExport/markdown";
import { IMPORT_COMMITTED_ERROR, IMPORT_STALE_ERROR } from "../shared/backup/types";
import { sendRuntimeMessage } from "../shared/runtime/sendMessage";
import { searchPrompts } from "../shared/search/fuzzySearch";
import { defaultSettings } from "../shared/settings/defaultSettings";
import { SETTINGS_KEY } from "../shared/settings/settingsService";
import { createPromptFromCommand } from "../shared/storage/promptRepository";
import { PROMPTDECK_STATE_KEY } from "../shared/state/stateInvalidation";
import { AppShell } from "./AppShell";
import { EmptyState } from "./EmptyState";
import { ImportPreviewModal } from "./ImportPreviewModal";
import { PromptEditor } from "./PromptEditor";
import { Sidebar } from "./Sidebar";
import { VersionRail } from "./VersionRail";
import { download, nextBlankPromptCommand, savePreImportSnapshot } from "./promptUtils";
import { Button, cx } from "./ui";

const OPTIONS_STORAGE_RELOAD_DELAY_MS = 100;

export function App() {
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [persistedPrompts, setPersistedPrompts] = useState<Prompt[]>([]);
  const [editorSaving, setEditorSaving] = useState(false);
  const railDrafts = useRef(new Map<string, Prompt>());
  const [railProposal, setRailProposal] = useState<{ prompt: Prompt; replaceContent: boolean }>();
  const [settings, setSettings] = useState<PromptDeckSettings>(defaultSettings);
  const [selectedId, setSelectedId] = useState<string>("");
  const [editorSelection, setEditorSelection] = useState<{ prompt: Prompt; dirty: boolean; detached?: boolean }>();
  const editorSelectionRef = useRef(editorSelection);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [exportFeedback, setExportFeedback] = useState<{ message: string; error: boolean }>();
  const [pendingImport, setPendingImport] = useState<{ fileName: string; plan: ImportPlan; notice?: string } | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>("merge-safe");
  const [replaceConfirmation, setReplaceConfirmation] = useState("");
  const [creatingPrompt, setCreatingPrompt] = useState(false);
  const [applyingImport, setApplyingImport] = useState(false);
  const creatingPromptRef = useRef(false);
  const applyingImportRef = useRef(false);

  const selected = prompts.find((prompt) => prompt.id === selectedId) ||
    ((editorSelection?.dirty || editorSelection?.detached) && editorSelection.prompt.id === selectedId ? editorSelection.prompt : prompts[0]);
  const selectedMissing = Boolean(selected && !persistedPrompts.some((prompt) => prompt.id === selected.id));
  const results = useMemo(() => searchPrompts(prompts, query), [prompts, query]);

  const updateEditorSelection = useCallback((prompt: Prompt, dirty: boolean) => {
    const previous = editorSelectionRef.current;
    if (previous?.prompt === prompt && previous.dirty === dirty) return;
    const next = { prompt, dirty, detached: previous?.prompt.id === prompt.id && previous.detached };
    editorSelectionRef.current = next;
    if (previous?.detached) setEditorSelection(next);
  }, []);

  const forgetEditorSelection = (id: string) => {
    railDrafts.current.delete(id);
    if (editorSelectionRef.current?.prompt.id !== id) return;
    editorSelectionRef.current = undefined;
    setEditorSelection(undefined);
  };

  const load = useCallback(async () => {
    const [nextPrompts, nextSettings] = await Promise.all([
      sendRuntimeMessage<Prompt[]>({ type: "PROMPTS_LIST" }),
      sendRuntimeMessage<PromptDeckSettings>({ type: "SETTINGS_GET" })
    ]);
    const editing = editorSelectionRef.current;
    if (editing) {
      const missing = !nextPrompts.some((prompt) => prompt.id === editing.prompt.id);
      const detached = missing && (editing.dirty || Boolean(editing.detached));
      if (Boolean(editing.detached) !== detached) {
        const next = { ...editing, detached };
        editorSelectionRef.current = next;
        setEditorSelection(next);
      }
    }
    setPersistedPrompts(nextPrompts);
    setPrompts(nextPrompts.map((item) => {
      const local = railDrafts.current.get(item.id);
      return local ? { ...item, versions: local.versions, defaultVersionId: local.defaultVersionId } : item;
    }));
    setSettings(nextSettings);
    setSelectedId((current) => {
      const editing = editorSelectionRef.current;
      const retainDraft = (editing?.dirty || editing?.detached) && editing.prompt.id === current;
      return current && (nextPrompts.some((prompt) => prompt.id === current) || retainDraft) ? current : nextPrompts[0]?.id || "";
    });
    return nextPrompts;
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.storage?.onChanged) return;

    let reloadTimer: number | undefined;
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => {
      if (areaName !== "local") return;
      if (!(PROMPTDECK_STATE_KEY in changes) && !(SETTINGS_KEY in changes)) return;
      if (reloadTimer !== undefined) window.clearTimeout(reloadTimer);
      reloadTimer = window.setTimeout(() => {
        reloadTimer = undefined;
        void load();
      }, OPTIONS_STORAGE_RELOAD_DELAY_MS);
    };

    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      if (reloadTimer !== undefined) window.clearTimeout(reloadTimer);
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, [load]);

  const savePrompt = async (prompt: Prompt, content: string, minorEdit: boolean, changelog: string, expectedPrompt: Prompt) => {
    setStatus("Saving...");
    setEditorSaving(true);
    try {
      const saved = await sendRuntimeMessage<Prompt>({ type: "PROMPTS_SAVE", prompt, content, minorEdit, changelog, expectedPrompt });
      railDrafts.current.delete(saved.id);
      await load();
      setStatus("Saved locally");
      window.setTimeout(() => setStatus((current) => current === "Saved locally" ? "" : current), 1800);
      return saved;
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Save failed");
    } finally {
      setEditorSaving(false);
    }
  };

  const createPrompt = async () => {
    if (creatingPromptRef.current) return;
    if (!leaveMissingDraft()) return;

    creatingPromptRef.current = true;
    setCreatingPrompt(true);
    setStatus("Creating...");

    try {
      const latestPrompts = await sendRuntimeMessage<Prompt[]>({ type: "PROMPTS_LIST" });
      const prompt = createPromptFromCommand(nextBlankPromptCommand(latestPrompts));
      const saved = await sendRuntimeMessage<Prompt>({ type: "PROMPTS_SAVE", prompt, minorEdit: true });
      await load();
      setSelectedId(saved.id);
      setQuery("");
      setStatus("Created locally");
      window.setTimeout(() => setStatus(""), 1200);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Create failed");
    } finally {
      creatingPromptRef.current = false;
      setCreatingPrompt(false);
    }
  };

  const deletePrompt = async (id: string) => {
    if (!confirm("Delete this prompt and all versions locally?")) return;
    await sendRuntimeMessage<void>({ type: "PROMPTS_DELETE", id });
    const latest = await load();
    forgetEditorSelection(id);
    setSelectedId((current) => current === id ? latest[0]?.id || "" : current);
  };

  const leaveMissingDraft = () => {
    if (!selectedMissing || !selected) return true;
    if (!confirm("Discard this deleted prompt's draft and continue? Copy any text you want to reuse first.")) return false;
    forgetEditorSelection(selected.id);
    setStatus("");
    return true;
  };

  const selectPrompt = (id: string) => {
    if (!leaveMissingDraft()) return;
    setSelectedId(id);
  };

  const discardDeletedDraft = async (canDiscard: () => boolean) => {
    if (!selectedMissing || !selected) return;
    const id = selected.id;
    try {
      const latest = await load();
      if (editorSelectionRef.current?.prompt.id !== id || !canDiscard()) return;
      forgetEditorSelection(id);
      setSelectedId((current) => current === id ? latest[0]?.id || "" : current);
      setStatus("");
      return latest[0];
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The saved library could not be loaded. Your draft is still in this tab.");
    }
  };

  const exportBackup = async () => {
    setExportFeedback(undefined);
    try {
      const [savedPrompts, savedSettings] = await Promise.all([
        sendRuntimeMessage<Prompt[]>({ type: "PROMPTS_LIST" }),
        sendRuntimeMessage<PromptDeckSettings>({ type: "SETTINGS_GET" })
      ]);
      download(backupFilename(), stringifyBackup(createBackup(savedPrompts, savedSettings)));
      const feedback = { message: "Backup exported", error: false };
      setExportFeedback(feedback);
      window.setTimeout(() => setExportFeedback((current) => current === feedback ? undefined : current), 1800);
    } catch {
      setExportFeedback({ message: "Backup export failed. Try again.", error: true });
    }
  };

  const exportMarkdown = async (id: string) => {
    setExportFeedback(undefined);
    try {
      const savedPrompts = await sendRuntimeMessage<Prompt[]>({ type: "PROMPTS_LIST" });
      const saved = savedPrompts.find((prompt) => prompt.id === id);
      if (!saved) {
        setExportFeedback({ message: "Markdown export failed. Select a saved prompt.", error: true });
        return;
      }
      download(saved.id + ".md", promptToMarkdown(saved));
    } catch {
      setExportFeedback({ message: "Markdown export failed. Try again.", error: true });
    }
  };

  const previewBackupImport = async (file: File) => {
    if (applyingImportRef.current) return;
    try {
      const raw = await parseBackupFile(file);
      const validation = validateBackup(raw);
      if (!validation.ok) {
        setStatus(validation.errors.join(" "));
        return;
      }
      const [currentPrompts, currentSettings] = await Promise.all([
        sendRuntimeMessage<Prompt[]>({ type: "PROMPTS_LIST" }),
        sendRuntimeMessage<PromptDeckSettings>({ type: "SETTINGS_GET" })
      ]);
      setPendingImport({ fileName: file.name, plan: createImportPlan(currentPrompts, currentSettings, validation.backup) });
      setImportMode("merge-safe");
      setReplaceConfirmation("");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Import failed");
    }
  };

  const applyBackupImport = async () => {
    if (!pendingImport || applyingImportRef.current) return;
    if (importMode === "replace" && replaceConfirmation !== "REPLACE") return;

    applyingImportRef.current = true;
    setApplyingImport(true);
    let promptsReplaced = false;
    let replacementRequested = false;
    try {
      const [currentPrompts, currentSettings] = await Promise.all([
        sendRuntimeMessage<Prompt[]>({ type: "PROMPTS_LIST" }),
        sendRuntimeMessage<PromptDeckSettings>({ type: "SETTINGS_GET" })
      ]);
      await savePreImportSnapshot(currentPrompts, currentSettings);
      const result = applyImportPlanToState(pendingImport.plan, importMode);
      replacementRequested = true;
      await sendRuntimeMessage<void>({
        type: "PROMPTS_REPLACE_ALL",
        prompts: result.prompts,
        expectedPrompts: pendingImport.plan.currentPrompts
      });
      promptsReplaced = true;
      if (importMode !== "merge-safe") {
        await sendRuntimeMessage<PromptDeckSettings>({ type: "SETTINGS_SAVE", settings: result.settings });
      }
      await load();
      setPendingImport(null);
      setStatus(
        importMode === "merge-safe"
          ? "Import complete: " + result.importedPromptCount + " added, " + result.skippedConflictCount + " skipped"
          : "Import complete: " + result.importedPromptCount + " imported" +
            (result.skippedConflictCount ? ", " + result.skippedConflictCount + " skipped" : "")
      );
    } catch (error) {
      if (error instanceof Error && error.message === IMPORT_STALE_ERROR) {
        setReplaceConfirmation("");
        try {
          const [currentPrompts, currentSettings] = await Promise.all([
            sendRuntimeMessage<Prompt[]>({ type: "PROMPTS_LIST" }),
            sendRuntimeMessage<PromptDeckSettings>({ type: "SETTINGS_GET" })
          ]);
          setPendingImport({
            fileName: pendingImport.fileName,
            plan: createImportPlan(currentPrompts, currentSettings, pendingImport.plan.backup),
            notice: IMPORT_STALE_ERROR
          });
          setStatus(IMPORT_STALE_ERROR);
        } catch {
          setPendingImport({ ...pendingImport, notice: "The library changed and the preview could not be refreshed. Cancel and reopen the backup to review it." });
          setStatus("Import failed while refreshing the changed library.");
        }
      } else if (promptsReplaced || (error instanceof Error && error.message === IMPORT_COMMITTED_ERROR)) {
        setPendingImport(null);
        setStatus(`Prompts were imported, but settings or the manager could not be refreshed. ${error instanceof Error ? error.message : "Try reloading the manager."}`);
      } else if (replacementRequested) {
        setPendingImport(null);
        setStatus(`The import outcome could not be confirmed. Reload the manager and review the library before importing again. ${error instanceof Error ? error.message : ""}`);
      } else {
        setStatus(error instanceof Error ? error.message : "Import failed before changes could be saved.");
      }
    } finally {
      applyingImportRef.current = false;
      setApplyingImport(false);
    }
  };

  const updateSettings = async (patch: Partial<PromptDeckSettings>) => {
    const next = await sendRuntimeMessage<PromptDeckSettings>({ type: "SETTINGS_SAVE", settings: { ...settings, ...patch } });
    setSettings(next);
  };

  const updateSelectedDraftFromRail = (prompt: Prompt, replaceContent = false) => {
    railDrafts.current.set(prompt.id, prompt);
    setRailProposal({ prompt, replaceContent });
    setPrompts((items) => items.map((item) => (item.id === prompt.id ? prompt : item)));
  };

  const readLatestPrompt = async (id: string) => {
    try {
      const latest = (await load()).find((item) => item.id === id);
      if (latest) {
        railDrafts.current.delete(id);
        setPrompts((items) => items.map((item) => item.id === id ? latest : item));
      }
      if (!latest) setStatus("Prompt missing. It may have been deleted elsewhere.");
      return latest;
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Reload failed");
      return undefined;
    }
  };

  return (
    <AppShell
      sidebar={
        <Sidebar
          prompts={prompts}
          results={results}
          selected={selectedMissing ? undefined : selected}
          query={query}
          settings={settings}
          status={status}
          onQuery={setQuery}
          onSelect={selectPrompt}
          onCreate={createPrompt}
          creatingPrompt={creatingPrompt}
          onSettings={(patch) => void updateSettings(patch)}
          onExportBackup={() => void exportBackup()}
          onExportMarkdown={selectedMissing ? undefined : () => { if (selected) void exportMarkdown(selected.id); }}
          onImport={(file) => void previewBackupImport(file)}
          onDeleteAll={async () => {
            if (confirm("Delete all PromptDeck data from this browser?")) {
              await sendRuntimeMessage<void>({ type: "PROMPTS_REPLACE_ALL", prompts: [] });
              await load();
              if (selected) forgetEditorSelection(selected.id);
              setSelectedId("");
            }
          }}
        />
      }
      rail={selected && !selectedMissing ? <VersionRail prompt={selected} saving={editorSaving} onDraftChange={updateSelectedDraftFromRail} /> : undefined}
      theme={settings.theme}
    >
      {selected ? <PromptEditor prompt={selected} persistedPrompt={persistedPrompts.find((item) => item.id === selected.id)} missing={selectedMissing} status={status} railProposal={railProposal} onDraftStateChange={updateEditorSelection} onDiscardDeleted={discardDeletedDraft} onReadLatest={readLatestPrompt} onSave={savePrompt} onDelete={deletePrompt} /> : <EmptyState onCreate={createPrompt} />}
      {exportFeedback ? (
        <div className={cx(
          "fixed left-4 right-4 top-4 z-30 flex items-center justify-between gap-3 rounded-xl border p-3 text-sm shadow-lg sm:bottom-4 sm:left-auto sm:top-auto sm:max-w-sm",
          exportFeedback.error
            ? "border-red-300 bg-red-50 text-red-950 dark:bg-red-950 dark:text-red-100"
            : "border-[var(--pd-border)] bg-[var(--pd-surface)] text-[var(--pd-text)]"
        )}>
          <p role={exportFeedback.error ? "alert" : "status"}>{exportFeedback.message}</p>
          {exportFeedback.error ? <Button variant="ghost" onClick={() => setExportFeedback(undefined)}>Dismiss</Button> : null}
        </div>
      ) : null}
      {pendingImport ? (
        <ImportPreviewModal
          fileName={pendingImport.fileName}
          plan={pendingImport.plan}
          mode={importMode}
          confirmation={replaceConfirmation}
          notice={pendingImport.notice}
          busy={applyingImport}
          onMode={setImportMode}
          onConfirmation={setReplaceConfirmation}
          onCancel={() => { if (!applyingImportRef.current) setPendingImport(null); }}
          onApply={() => void applyBackupImport()}
        />
      ) : null}
    </AppShell>
  );
}

if (!import.meta.env.VITEST) {
  createRoot(document.getElementById("root")!).render(<App />);
}
