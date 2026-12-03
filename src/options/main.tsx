import { isPrompt } from "../shared/models/validatePrompt";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "../shared/styles.css";
import type { Prompt, PromptDeckSettings } from "../shared/models/prompt";
import type { FirstSaveResult } from "../shared/models/messages";
import {
  applyImportPlanToState,
  isSettingsOnlyBackup,
  IMPORT_SETTINGS_ERROR,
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
import { isSettings } from "../shared/settings/validateSettings";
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
import {
  download,
  hasPreImportSnapshot,
  isValidPreImportSnapshot,
  nextBlankPromptCommand,
  PRE_IMPORT_BACKUP_KEY,
  readPreImportSnapshot,
  savePreImportSnapshot
} from "./promptUtils";
import { Button, cx } from "./ui";
import { createId } from "../shared/utils/id";

const OPTIONS_STORAGE_RELOAD_DELAY_MS = 100;
const SETTINGS_SAVE_ERROR = "Could not confirm settings. Edit the setting again to retry.";

export function App() {
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [libraryReadState, setLibraryReadState] = useState<"loading" | "retrying" | "failed" | "ready">("loading");
  const [persistedPrompts, setPersistedPrompts] = useState<Prompt[]>([]);
  const persistedPromptsRef = useRef<Prompt[]>([]);
  const [editorSaving, setEditorSaving] = useState(false);
  const railDrafts = useRef(new Map<string, Prompt>());
  const [railProposal, setRailProposal] = useState<{ prompt: Prompt; replaceContent: boolean }>();
  const [confirmedSettings, setSettings] = useState<PromptDeckSettings>();
  const settings = confirmedSettings ?? defaultSettings;
  const confirmedSettingsRef = useRef<PromptDeckSettings>();
  const [settingsDraft, setSettingsDraft] = useState<Partial<PromptDeckSettings>>();
  const settingsDraftRef = useRef<Partial<PromptDeckSettings>>();
  const settingsEditGeneration = useRef(0);
  const settingsFieldGenerations = useRef<Partial<Record<keyof PromptDeckSettings, number>>>({});
  const settingsReloadPending = useRef(false);
  const [settingsError, setSettingsError] = useState<string>();
  const settingsSaveTail = useRef(Promise.resolve());
  const activeSettingsWrites = useRef(0);
  const confirmedBrowserTrigger = confirmedSettings ? confirmedSettings.trigger || defaultSettings.trigger : undefined;
  const [selectedId, setSelectedId] = useState<string>("");
  const [stagedPrompt, setStagedPrompt] = useState<Prompt>();
  const stagedPromptRef = useRef(stagedPrompt);
  const [unconfirmedCreation, setUnconfirmedCreation] = useState<string>();
  const [editorSession, setEditorSession] = useState(0);
  const latestSaveRequest = useRef(0);
  const latestLoadRequest = useRef(0);
  const latestImportPreview = useRef(0);
  const libraryRetryRequest = useRef<number>();
  const pendingCreations = useRef(new Set<string>());
  const [editorSelection, setEditorSelection] = useState<{ prompt: Prompt; dirty: boolean; detached?: boolean; snapshotDraft: () => string }>();
  const editorSelectionRef = useRef(editorSelection);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [feedback, setFeedback] = useState<{ message: string; error: boolean }>();
  const [hasPreImportBackup, setHasPreImportBackup] = useState(false);
  const [pendingImport, setPendingImport] = useState<{ fileName: string; plan: ImportPlan; notice?: { text: string; refusedMode?: ImportMode } } | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>("merge-safe");
  const [replaceConfirmation, setReplaceConfirmation] = useState("");
  const [creatingPrompt, setCreatingPrompt] = useState(false);
  const [applyingImport, setApplyingImport] = useState(false);
  const [deletingPrompts, setDeletingPrompts] = useState(false);
  const creatingPromptRef = useRef(false);
  const cancelPendingNew = useRef<() => void>(() => {});
  const applyingImportRef = useRef(false);
  const deletingPromptsRef = useRef(false);

  const selected = (stagedPrompt?.id === selectedId ? stagedPrompt : undefined) || prompts.find((prompt) => prompt.id === selectedId) ||
    ((editorSelection?.dirty || editorSelection?.detached) && editorSelection.prompt.id === selectedId ? editorSelection.prompt : prompts[0]);
  const selectedNew = Boolean(selected && selected.id === stagedPrompt?.id);
  const selectedMissing = Boolean(selected && !selectedNew && !persistedPrompts.some((prompt) => prompt.id === selected.id));
  const results = useMemo(() => searchPrompts(prompts, query), [prompts, query]);

  const updateEditorSelection = useCallback((prompt: Prompt, dirty: boolean, snapshotDraft: () => string) => {
    const previous = editorSelectionRef.current;
    if (previous?.prompt === prompt && previous.dirty === dirty && previous.snapshotDraft === snapshotDraft) return;
    const next = { prompt, dirty, snapshotDraft, detached: previous?.prompt.id === prompt.id && previous.detached };
    editorSelectionRef.current = next;
    if (previous?.detached) setEditorSelection(next);
  }, []);

  const forgetEditorSelection = (id: string) => {
    railDrafts.current.delete(id);
    if (editorSelectionRef.current?.prompt.id !== id) return;
    editorSelectionRef.current = undefined;
    setEditorSelection(undefined);
  };

  const load = useCallback(async (): Promise<Prompt[]> => {
    const request = ++latestLoadRequest.current;
    setLibraryReadState((current) => current === "ready" || current === "retrying" ? current : "loading");
    try {
      const settingsGeneration = settingsEditGeneration.current;
      const hadSettingsWrite = activeSettingsWrites.current > 0;
      if (hadSettingsWrite) settingsReloadPending.current = true;
      const promptsRequest = sendRuntimeMessage<Prompt[]>({ type: "PROMPTS_LIST" });
      const settingsRequest = sendRuntimeMessage<PromptDeckSettings>({ type: "SETTINGS_GET" }).then((nextSettings) => {
        if (request !== latestLoadRequest.current) return nextSettings;
        if (activeSettingsWrites.current > 0) settingsReloadPending.current = true;
        if (!hadSettingsWrite && activeSettingsWrites.current === 0 && settingsGeneration === settingsEditGeneration.current) {
          confirmedSettingsRef.current = nextSettings;
          setSettings(nextSettings);
          const remaining = { ...settingsDraftRef.current };
          for (const key of Object.keys(remaining) as Array<keyof PromptDeckSettings>) {
            if (JSON.stringify(remaining[key]) === JSON.stringify(nextSettings[key])) {
              delete remaining[key];
              delete settingsFieldGenerations.current[key];
            }
          }
          settingsDraftRef.current = Object.keys(remaining).length ? remaining : undefined;
          setSettingsDraft(settingsDraftRef.current);
          if (!settingsDraftRef.current) setSettingsError(undefined);
        }
        return nextSettings;
      });
      const [nextPrompts] = await Promise.all([promptsRequest, settingsRequest]);
      if (request !== latestLoadRequest.current) return nextPrompts;
      const editing = editorSelectionRef.current;
      if (editing && editing.prompt.id !== stagedPromptRef.current?.id) {
        const missing = !nextPrompts.some((prompt) => prompt.id === editing.prompt.id);
        const detached = missing && (editing.dirty || Boolean(editing.detached));
        if (Boolean(editing.detached) !== detached) {
          const next = { ...editing, detached };
          editorSelectionRef.current = next;
          setEditorSelection(next);
        }
      }
      persistedPromptsRef.current = nextPrompts;
      setPersistedPrompts(nextPrompts);
      setPrompts(nextPrompts.map((item) => {
        const local = railDrafts.current.get(item.id);
        return local ? { ...item, versions: local.versions, defaultVersionId: local.defaultVersionId } : item;
      }));
      setSelectedId((current) => {
        const editing = editorSelectionRef.current;
        const retainDraft = ((editing?.dirty || editing?.detached) && editing.prompt.id === current) ||
          stagedPromptRef.current?.id === current;
        return current && (nextPrompts.some((prompt) => prompt.id === current) || retainDraft) ? current : nextPrompts[0]?.id || "";
      });
      setLibraryReadState("ready");
      return nextPrompts;
    } catch (error) {
      if (request === latestLoadRequest.current) setLibraryReadState((current) => current === "ready" ? current : "failed");
      throw error;
    }
  }, []);

  const retryLibrary = () => {
    if (libraryReadState !== "failed" || libraryRetryRequest.current === latestLoadRequest.current) return;
    const request = latestLoadRequest.current + 1;
    libraryRetryRequest.current = request;
    setLibraryReadState("retrying");
    void load().catch(() => {}).finally(() => {
      if (libraryRetryRequest.current === request) libraryRetryRequest.current = undefined;
    });
  };

  useEffect(() => {
    void load().catch(() => {});
  }, [load]);

  useEffect(() => {
    let snapshotChanged = false;
    void hasPreImportSnapshot().then((available) => {
      if (!snapshotChanged) setHasPreImportBackup(available);
    }).catch(() => {});
    if (typeof chrome === "undefined" || !chrome.storage?.onChanged) {
      return () => { snapshotChanged = true; };
    }

    let reloadTimer: number | undefined;
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => {
      if (areaName !== "local") return;
      if (PRE_IMPORT_BACKUP_KEY in changes) {
        snapshotChanged = true;
        setHasPreImportBackup(changes[PRE_IMPORT_BACKUP_KEY].newValue !== undefined);
      }
      if (!(PROMPTDECK_STATE_KEY in changes) && !(SETTINGS_KEY in changes)) return;
      if (reloadTimer !== undefined) window.clearTimeout(reloadTimer);
      reloadTimer = window.setTimeout(() => {
        reloadTimer = undefined;
        void load().catch(() => {});
      }, OPTIONS_STORAGE_RELOAD_DELAY_MS);
    };

    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      snapshotChanged = true;
      if (reloadTimer !== undefined) window.clearTimeout(reloadTimer);
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, [load]);

  const savePrompt = async (prompt: Prompt, content: string, minorEdit: boolean, changelog: string, expectedPrompt: Prompt | null) => {
    const request = ++latestSaveRequest.current;
    if (expectedPrompt === null) pendingCreations.current.add(prompt.id);
    setStatus("Saving...");
    setEditorSaving(true);
    try {
      let firstSave: FirstSaveResult | undefined;
      let saved: Prompt;
      if (expectedPrompt === null) {
        firstSave = await sendRuntimeMessage<FirstSaveResult>({ type: "PROMPTS_SAVE", prompt, content, minorEdit, changelog, expectedPrompt: null });
        if (!firstSave?.prompt) throw new Error("Save could not be confirmed. Check the saved library before trying again.");
        saved = firstSave.prompt;
      } else {
        saved = await sendRuntimeMessage<Prompt>({ type: "PROMPTS_SAVE", prompt, content, minorEdit, changelog, expectedPrompt });
      }
      railDrafts.current.delete(saved.id);
      if (firstSave) {
        latestLoadRequest.current += 1;
        persistedPromptsRef.current = [saved, ...persistedPromptsRef.current.filter((item) => item.id !== saved.id)];
        setPersistedPrompts((items) => [saved, ...items.filter((item) => item.id !== saved.id)]);
        setPrompts((items) => [saved, ...items.filter((item) => item.id !== saved.id)]);
        if (stagedPromptRef.current?.id === saved.id) {
          stagedPromptRef.current = undefined;
          setStagedPrompt(undefined);
          setUnconfirmedCreation(undefined);
        }
      }
      let refreshFailed = false;
      try {
        await load();
      } catch (error) {
        if (!firstSave) throw error;
        refreshFailed = true;
      }
      if (editorSelectionRef.current?.prompt.id === saved.id) {
        if (refreshFailed) {
          setStatus("Prompt saved, but the library refresh failed. Reload the manager to refresh saved prompts.");
        } else if (firstSave?.refreshNeeded) {
          setStatus("Prompt saved, but notification failed. Reload other managers to refresh their saved library.");
        } else {
          setStatus("Saved locally");
          window.setTimeout(() => setStatus((current) => current === "Saved locally" ? "" : current), 1800);
        }
      }
      return saved;
    } catch (error) {
      if (editorSelectionRef.current?.prompt.id === prompt.id) {
        const message = error instanceof Error ? error.message : "Save failed";
        if (expectedPrompt === null && /could not be confirmed/i.test(message) && stagedPromptRef.current?.id === prompt.id) {
          setUnconfirmedCreation(prompt.id);
        }
        setStatus(message);
      }
    } finally {
      pendingCreations.current.delete(prompt.id);
      if (latestSaveRequest.current === request) setEditorSaving(false);
    }
  };

  useEffect(() => () => cancelPendingNew.current(), []);

  const captureSavedDraft = () => {
    const editing = editorSelectionRef.current;
    const saved = persistedPromptsRef.current.find((item) => item.id === editing?.prompt.id);
    const rail = editing && railDrafts.current.get(editing.prompt.id);
    const railChanged = saved && rail && (rail.defaultVersionId !== saved.defaultVersionId ||
      JSON.stringify(rail.versions) !== JSON.stringify(saved.versions));
    if (!editing || editing.prompt.id !== selectedId || !saved || stagedPromptRef.current?.id === saved.id ||
      (!editing.dirty && !railChanged)) return;
    return { editing, id: saved.id, rail, proposal: railProposal, snapshot: editing.snapshotDraft() };
  };

  const ownsSavedDraft = (review: NonNullable<ReturnType<typeof captureSavedDraft>>) => {
    const current = editorSelectionRef.current;
    return current?.prompt.id === review.id && current.snapshotDraft === review.editing.snapshotDraft &&
      current.snapshotDraft() === review.snapshot && railDrafts.current.get(review.id) === review.rail;
  };

  const discardSavedDraft = (review: NonNullable<ReturnType<typeof captureSavedDraft>>) => {
    if (!ownsSavedDraft(review)) return false;
    if (review.rail) railDrafts.current.delete(review.id);
    setRailProposal((current) => current === review.proposal && current?.prompt.id === review.id ? undefined : current);
    if (review.rail) setPrompts((items) => {
      const latest = persistedPromptsRef.current.find((item) => item.id === review.id);
      if (!latest) return items;
      return items.map((item) => item.id === review.id && item.versions === review.rail?.versions &&
        item.defaultVersionId === review.rail.defaultVersionId
        ? { ...item, versions: latest.versions, defaultVersionId: latest.defaultVersionId }
        : item);
    });
    editorSelectionRef.current = undefined;
    setEditorSelection((current) => current?.prompt.id === review.id &&
      current.snapshotDraft === review.editing.snapshotDraft ? undefined : current);
    setStatus("");
    return true;
  };

  const createPrompt = async () => {
    if (creatingPromptRef.current) return;
    const review = captureSavedDraft();
    if (review && (!confirm("Discard unsaved changes and create a new prompt?") || !ownsSavedDraft(review))) return;
    if (!leaveDraft()) return;

    const editing = editorSelectionRef.current;
    const snapshot = editing?.snapshotDraft();
    let superseded = false;
    const cancel = () => {
      superseded = true;
      cleanup();
    };
    const cleanup = () => {
      document.removeEventListener("focusin", cancel, true);
      document.removeEventListener("input", cancel, true);
      if (cancelPendingNew.current === cancel) cancelPendingNew.current = () => {};
    };
    cancelPendingNew.current = cancel;
    document.addEventListener("focusin", cancel, true);
    document.addEventListener("input", cancel, true);
    creatingPromptRef.current = true;
    setCreatingPrompt(true);
    setStatus("Creating...");

    try {
      const latestPrompts = await sendRuntimeMessage<Prompt[]>({ type: "PROMPTS_LIST" });
      const current = editorSelectionRef.current;
      if (superseded || (review && !ownsSavedDraft(review)) ||
        (editing && (current?.snapshotDraft !== editing.snapshotDraft || current?.snapshotDraft() !== snapshot))) {
        cancel();
        return;
      }
      const prompt = createPromptFromCommand(nextBlankPromptCommand(latestPrompts));
      const id = createId("prompt");
      const staged = { ...prompt, id, versions: prompt.versions.map((version) => ({ ...version, promptId: id })) };
      cleanup();
      flushSync(() => {
        if (review && !discardSavedDraft(review)) {
          cancel();
          return;
        }
        stagedPromptRef.current = staged;
        setStagedPrompt(staged);
        setUnconfirmedCreation(undefined);
        setSelectedId(id);
        setEditorSession((current) => current + 1);
        setQuery("");
        setStatus("");
      });
    } catch (error) {
      if (!superseded) setStatus(error instanceof Error ? error.message : "Create failed");
    } finally {
      cleanup();
      if (superseded) setStatus((current) => current === "Creating..." ? "" : current);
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

  const leaveDraft = () => {
    const staged = stagedPromptRef.current;
    if (staged && selectedId === staged.id) {
      const editing = editorSelectionRef.current;
      if (editing?.prompt.id === staged.id && editing.dirty &&
        !confirm("Discard this unsaved prompt and continue? Copy any text you want to reuse first.")) return false;
      forgetEditorSelection(staged.id);
      stagedPromptRef.current = undefined;
      setStagedPrompt(undefined);
      setUnconfirmedCreation(undefined);
      setEditorSession((current) => current + 1);
      setStatus("");
      return true;
    }
    if (!selectedMissing || !selected) return true;
    if (!confirm("Discard this deleted prompt's draft and continue? Copy any text you want to reuse first.")) return false;
    forgetEditorSelection(selected.id);
    setStatus("");
    return true;
  };

  const selectPrompt = (id: string) => {
    if (id === selectedId) {
      cancelPendingNew.current();
      return;
    }
    const review = captureSavedDraft();
    if (review && persistedPromptsRef.current.some((item) => item.id === id)) {
      if (!confirm("Discard unsaved changes and switch prompts?") || !discardSavedDraft(review)) return;
    }
    if (!leaveDraft()) return;
    cancelPendingNew.current();
    if (id !== selectedId && pendingCreations.current.has(selectedId)) setStatus("");
    setSelectedId(id);
  };

  const discardNewPrompt = () => {
    const staged = stagedPromptRef.current;
    if (!staged) return;
    forgetEditorSelection(staged.id);
    stagedPromptRef.current = undefined;
    setStagedPrompt(undefined);
    setUnconfirmedCreation(undefined);
    setEditorSession((current) => current + 1);
    setSelectedId(prompts[0]?.id || "");
    setStatus("");
  };

  const checkUnconfirmedCreation = async () => {
    const id = stagedPromptRef.current?.id;
    if (!id) return;
    try {
      const latest = await load();
      if (stagedPromptRef.current?.id !== id) return;
      if (latest.some((prompt) => prompt.id === id)) {
        setStatus("A saved prompt with this identity exists. Select it from the library to inspect the saved version, or copy this draft before discarding it.");
      } else {
        setUnconfirmedCreation(undefined);
        setStatus("No saved prompt with this identity was found. You can explicitly Save this draft again.");
      }
    } catch {
      if (stagedPromptRef.current?.id === id) setStatus("Save verification failed. Your unsaved draft is still in this tab. Try checking the saved library again.");
    }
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

  const showSuccess = (message: string) => {
    const feedback = { message, error: false };
    setFeedback(feedback);
    window.setTimeout(() => setFeedback((current) => current === feedback ? undefined : current), 1800);
  };

  const exportBackup = async () => {
    setFeedback(undefined);
    try {
      const [savedPrompts, savedSettings] = await Promise.all([
        sendRuntimeMessage<Prompt[]>({ type: "PROMPTS_LIST" }),
        sendRuntimeMessage<PromptDeckSettings>({ type: "SETTINGS_GET" })
      ]);
      download(backupFilename(), stringifyBackup(createBackup(savedPrompts, savedSettings)));
      showSuccess("Backup exported");
    } catch {
      setFeedback({ message: "Backup export failed. Try again.", error: true });
    }
  };

  const downloadPreImportBackup = async () => {
    setFeedback(undefined);
    try {
      const snapshot = await readPreImportSnapshot();
      if (snapshot === undefined) {
        setFeedback({ message: "The pre-import backup is no longer available.", error: true });
        return;
      }
      if (!isValidPreImportSnapshot(snapshot)) {
        setFeedback({ message: "The stored pre-import backup is invalid.", error: true });
        return;
      }
      download("promptdeck-pre-import-backup.json", snapshot);
      showSuccess("Pre-import backup downloaded");
    } catch {
      setFeedback({ message: "Pre-import backup download failed. Try again.", error: true });
    }
  };

  const exportMarkdown = async (id: string) => {
    setFeedback(undefined);
    try {
      const savedPrompts = await sendRuntimeMessage<Prompt[]>({ type: "PROMPTS_LIST" });
      const saved = savedPrompts.find((prompt) => prompt.id === id);
      if (!saved) {
        setFeedback({ message: "Markdown export failed. Select a saved prompt.", error: true });
        return;
      }
      download(saved.id + ".md", promptToMarkdown(saved));
    } catch {
      setFeedback({ message: "Markdown export failed. Try again.", error: true });
    }
  };

  const previewBackupImport = async (file: File) => {
    if (applyingImportRef.current) return;
    const request = ++latestImportPreview.current;
    setFeedback(undefined);
    try {
      const raw = await parseBackupFile(file);
      if (request !== latestImportPreview.current || applyingImportRef.current) return;
      const validation = validateBackup(raw);
      if (!validation.ok) {
        setFeedback({ message: validation.errors.join(" "), error: true });
        return;
      }
      const [currentPrompts, currentSettings] = await Promise.all([
        sendRuntimeMessage<Prompt[]>({ type: "PROMPTS_LIST" }),
        sendRuntimeMessage<PromptDeckSettings>({ type: "SETTINGS_GET" })
      ]);
      if (request !== latestImportPreview.current || applyingImportRef.current) return;
      setPendingImport({ fileName: file.name, plan: createImportPlan(currentPrompts, currentSettings, validation.backup) });
      setImportMode(isSettingsOnlyBackup(validation.backup) ? "merge-update" : "merge-safe");
      setReplaceConfirmation("");
    } catch (error) {
      if (request !== latestImportPreview.current || applyingImportRef.current) return;
      setFeedback({ message: error instanceof Error ? error.message : "Import failed", error: true });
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
      const result = applyImportPlanToState(pendingImport.plan, importMode);
      if (result.settingsOnly) {
        setFeedback(undefined);
        const settingsSnapshot = (settings: PromptDeckSettings) => JSON.stringify(settings, (_key, value: unknown) =>
          value && typeof value === "object" && !Array.isArray(value)
            ? Object.fromEntries(Object.entries(value).sort(([first], [second]) => first.localeCompare(second)))
            : value
        );
        await settingsSaveTail.current;
        const ownedFields = { ...settingsFieldGenerations.current };
        ++settingsEditGeneration.current;
        activeSettingsWrites.current += 1;
        let restored = false;
        try {
          const saved = await sendRuntimeMessage<PromptDeckSettings>({ type: "SETTINGS_SAVE", settings: result.settings }, { retry: false });
          if (!isSettings(saved) || settingsSnapshot(saved) !== settingsSnapshot(result.settings)) {
            throw new Error("Settings response did not confirm the requested preferences.");
          }
          restored = true;
          confirmedSettingsRef.current = saved;
          setSettings(saved);
          const remaining = { ...settingsDraftRef.current };
          for (const key of Object.keys(ownedFields) as Array<keyof PromptDeckSettings>) {
            if (settingsFieldGenerations.current[key] === ownedFields[key]) {
              delete remaining[key];
              delete settingsFieldGenerations.current[key];
            }
          }
          settingsDraftRef.current = Object.keys(remaining).length ? remaining : undefined;
          setSettingsDraft(settingsDraftRef.current);
          if (!settingsDraftRef.current) setSettingsError(undefined);
          ++settingsEditGeneration.current;
        } catch {
          setFeedback({ message: "Settings restore could not be confirmed. Reload the manager and review settings before trying again.", error: true });
        } finally {
          activeSettingsWrites.current -= 1;
          settingsReloadPending.current = false;
        }
        if (restored) try {
          await load();
          showSuccess("Settings restored. Your prompts and recovery backup were kept.");
        } catch {
          setFeedback({ message: "Settings restored, but the manager could not refresh. Reload the manager to review them.", error: true });
        }
        setPendingImport(null);
        return;
      }
      if (!result.prompts.every(isPrompt)) {
        const safeAvailable = importMode !== "merge-safe" &&
          applyImportPlanToState(pendingImport.plan, "merge-safe").prompts.every(isPrompt);
        const text = safeAvailable
          ? "This mode includes invalid prompt data. Choose Merge safely or another backup."
          : "This mode includes invalid prompt data. Choose another backup.";
        setPendingImport({ ...pendingImport, notice: { text, refusedMode: importMode } });
        setReplaceConfirmation("");
        return;
      }
      const [currentPrompts, currentSettings] = await Promise.all([
        sendRuntimeMessage<Prompt[]>({ type: "PROMPTS_LIST" }),
        sendRuntimeMessage<PromptDeckSettings>({ type: "SETTINGS_GET" })
      ]);
      await savePreImportSnapshot(currentPrompts, currentSettings);
      replacementRequested = true;
      await sendRuntimeMessage<void>({
        type: "PROMPTS_REPLACE_ALL",
        prompts: result.prompts,
        expectedPrompts: pendingImport.plan.currentPrompts
      });
      promptsReplaced = true;
      if (importMode === "replace" || (importMode === "merge-update" && pendingImport.plan.backup.data.settings !== undefined)) {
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
      if (error instanceof Error && error.message === IMPORT_SETTINGS_ERROR) {
        setPendingImport({ ...pendingImport, notice: { text: IMPORT_SETTINGS_ERROR } });
        setStatus(IMPORT_SETTINGS_ERROR);
      } else if (error instanceof Error && error.message === IMPORT_STALE_ERROR) {
        setReplaceConfirmation("");
        try {
          const [currentPrompts, currentSettings] = await Promise.all([
            sendRuntimeMessage<Prompt[]>({ type: "PROMPTS_LIST" }),
            sendRuntimeMessage<PromptDeckSettings>({ type: "SETTINGS_GET" })
          ]);
          setPendingImport({
            fileName: pendingImport.fileName,
            plan: createImportPlan(currentPrompts, currentSettings, pendingImport.plan.backup),
            notice: { text: IMPORT_STALE_ERROR }
          });
          setStatus(IMPORT_STALE_ERROR);
        } catch {
          setPendingImport({ ...pendingImport, notice: { text: "The library changed and the preview could not be refreshed. Cancel and reopen the backup to review it." } });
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

  const updateSettings = (patch: Partial<PromptDeckSettings>) => {
    if (!confirmedSettingsRef.current || applyingImportRef.current) return;
    const generation = ++settingsEditGeneration.current;
    for (const key of Object.keys(patch) as Array<keyof PromptDeckSettings>) settingsFieldGenerations.current[key] = generation;
    const desired = { ...settingsDraftRef.current, ...patch };
    settingsDraftRef.current = desired;
    setSettingsDraft(desired);
    activeSettingsWrites.current += 1;
    const save = settingsSaveTail.current.then(async () => {
      const confirmed = confirmedSettingsRef.current;
      if (!confirmed) return;
      const sent = { ...settingsDraftRef.current };
      const sentGenerations = { ...settingsFieldGenerations.current };
      const keys = Object.keys(sent) as Array<keyof PromptDeckSettings>;
      if (!keys.length) return;
      const next = await sendRuntimeMessage<PromptDeckSettings>({
        type: "SETTINGS_SAVE", settings: { ...confirmed, ...sent }
      });
      confirmedSettingsRef.current = next;
      setSettings(next);
      const remaining = { ...settingsDraftRef.current };
      for (const key of keys) {
        if (settingsFieldGenerations.current[key] === sentGenerations[key]) {
          delete remaining[key];
          delete settingsFieldGenerations.current[key];
        }
      }
      settingsDraftRef.current = Object.keys(remaining).length ? remaining : undefined;
      setSettingsDraft(settingsDraftRef.current);
      setSettingsError(undefined);
    });
    settingsSaveTail.current = save.catch(() => {
      setSettingsError(SETTINGS_SAVE_ERROR);
      settingsReloadPending.current = true;
    }).finally(() => {
      activeSettingsWrites.current -= 1;
      if (activeSettingsWrites.current === 0 && settingsReloadPending.current) {
        settingsReloadPending.current = false;
        void load().catch(() => { /* Retain the last confirmed settings if this refresh fails. */ });
      }
    });
    return settingsSaveTail.current;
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

  const deleteLibraryPrompts = async () => {
    if (deletingPromptsRef.current) return;
    deletingPromptsRef.current = true;
    const expectedPrompts = persistedPrompts;
    const confirmedDraft = editorSelectionRef.current;
    const confirmedSnapshot = confirmedDraft?.snapshotDraft();
    const confirmedStageId = stagedPromptRef.current?.id;
    const discardsDraft = confirmedDraft?.prompt.id === selected?.id && (confirmedDraft?.dirty || confirmedDraft?.detached);
    const message = discardsDraft
      ? "Delete every prompt and version in the current library and discard this tab’s draft?"
      : "Delete every prompt and version in the current library?";

    try {
      if (!confirm(message)) return;
      setDeletingPrompts(true);
      let notificationFailed = false;
      try {
        await sendRuntimeMessage<void>({ type: "PROMPTS_REPLACE_ALL", prompts: [], expectedPrompts });
      } catch (error) {
        if (!(error instanceof Error) || error.message !== IMPORT_COMMITTED_ERROR) throw error;
        notificationFailed = true;
      }

      let latest: Prompt[];
      try {
        latest = await load();
      } catch {
        setFeedback({ message: "Library prompts were deleted. This manager could not refresh. Reload it to review the saved library.", error: true });
        return;
      }
      const currentDraft = editorSelectionRef.current;
      if (confirmedDraft && currentDraft?.prompt.id === confirmedDraft.prompt.id &&
        currentDraft.snapshotDraft === confirmedDraft.snapshotDraft && currentDraft.snapshotDraft() === confirmedSnapshot) {
        forgetEditorSelection(confirmedDraft.prompt.id);
        if (confirmedStageId === confirmedDraft.prompt.id && stagedPromptRef.current?.id === confirmedStageId) {
          stagedPromptRef.current = undefined;
          setStagedPrompt(undefined);
          setUnconfirmedCreation(undefined);
        }
        setSelectedId((current) => current === confirmedDraft.prompt.id ? latest[0]?.id || "" : current);
      }
      if (notificationFailed) {
        setFeedback({ message: "Library prompts were deleted. The update to other manager tabs failed. Refresh them to review the saved library.", error: true });
      } else {
        showSuccess("Library prompts deleted.");
      }
    } catch (error) {
      const stale = error instanceof Error && error.message === IMPORT_STALE_ERROR;
      let refreshed = true;
      try { await load(); } catch { refreshed = false; }
      setFeedback({
        message: stale
          ? "The saved library changed. Review it and confirm deletion again." +
            (refreshed ? "" : " Reload this manager to review it.")
          : "The deletion outcome could not be confirmed. Review the saved library before confirming another deletion." +
            (refreshed ? "" : " Reload this manager to review it."),
        error: true
      });
    } finally {
      deletingPromptsRef.current = false;
      setDeletingPrompts(false);
    }
  };

  return (
    <AppShell
      sidebar={
        <Sidebar
          prompts={prompts}
          readState={libraryReadState}
          onRetry={retryLibrary}
          results={results}
          selected={selectedMissing || selectedNew ? undefined : selected}
          query={query}
          settings={settingsDraft ? { ...settings, ...settingsDraft } : settings}
          settingsReady={confirmedSettings !== undefined}
          settingsError={settingsError}
          status={status}
          onQuery={setQuery}
          onSelect={selectPrompt}
          onCreate={createPrompt}
          creatingPrompt={creatingPrompt}
          deletingPrompts={deletingPrompts}
          onSettings={(patch) => void updateSettings(patch)}
          onExportBackup={() => void exportBackup()}
          onExportMarkdown={selectedMissing || selectedNew ? undefined : () => { if (selected) void exportMarkdown(selected.id); }}
          onDownloadPreImportBackup={hasPreImportBackup ? () => void downloadPreImportBackup() : undefined}
          onImport={(file) => void previewBackupImport(file)}
          onDeleteAll={() => void deleteLibraryPrompts()}
        />
      }
      rail={selected && !selectedMissing && !selectedNew ? <VersionRail prompt={selected} saving={editorSaving} onDraftChange={updateSelectedDraftFromRail} /> : undefined}
      theme={settings.theme}
    >
      {selected ? <PromptEditor key={editorSession} browserTrigger={confirmedBrowserTrigger} prompt={selected} persistedPrompt={persistedPrompts.find((item) => item.id === selected.id)} missing={selectedMissing} newPrompt={selectedNew} focusTitleOnMount={selectedNew} creationUnconfirmed={unconfirmedCreation === selected.id} status={status} railProposal={railProposal} onDraftStateChange={updateEditorSelection} onDiscardDeleted={discardDeletedDraft} onDiscardNew={discardNewPrompt} onCheckCreation={checkUnconfirmedCreation} onReadLatest={readLatestPrompt} onSave={savePrompt} onDelete={deletePrompt} />  : libraryReadState === "ready" ? <EmptyState onCreate={createPrompt} trigger={confirmedBrowserTrigger} /> : null}
      {feedback ? (
        <div className={cx(
          "fixed left-4 right-4 top-4 z-30 flex items-center justify-between gap-3 rounded-xl border p-3 text-sm shadow-lg sm:bottom-4 sm:left-auto sm:top-auto sm:max-w-sm",
          feedback.error
            ? "border-red-300 bg-red-50 text-red-950 dark:bg-red-950 dark:text-red-100"
            : "border-[var(--pd-border)] bg-[var(--pd-surface)] text-[var(--pd-text)]"
        )}>
          <p role={feedback.error ? "alert" : "status"} className="min-w-0 max-h-[calc(100dvh-8rem)] overflow-y-auto whitespace-pre-wrap [overflow-wrap:anywhere]">{feedback.message}</p>
          {feedback.error ? <Button variant="ghost" className="shrink-0 self-start" onClick={() => setFeedback(undefined)}>Dismiss</Button> : null}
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
          onMode={(mode) => {
            setImportMode(mode);
            setPendingImport((current) => current?.notice?.refusedMode !== undefined && current.notice.refusedMode !== mode
              ? { ...current, notice: undefined }
              : current);
          }}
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
