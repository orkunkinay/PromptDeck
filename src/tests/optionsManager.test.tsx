import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../options/main";
import { AppShell } from "../options/AppShell";
import { PromptEditor } from "../options/PromptEditor";
import { Sidebar } from "../options/Sidebar";
import { VersionRail } from "../options/VersionRail";
import { SaveState } from "../options/ui";
import type { Prompt, PromptDeckSettings } from "../shared/models/prompt";
import { searchPrompts } from "../shared/search/fuzzySearch";
import { defaultSettings } from "../shared/settings/defaultSettings";
import { SETTINGS_KEY } from "../shared/settings/settingsService";
import { createPromptFromCommand } from "../shared/storage/promptRepository";
import { PROMPTDECK_STATE_KEY } from "../shared/state/stateInvalidation";
import { IMPORT_COMMITTED_ERROR, IMPORT_STALE_ERROR } from "../shared/backup/types";
import { nextBlankPromptCommand } from "../options/promptUtils";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function prompt(id: string, title: string, command: string): Prompt {
  const now = "2026-01-01T00:00:00.000Z";
  return {
    id,
    title,
    command,
    aliases: [],
    tags: [],
    description: "",
    body: `${title} body`,
    defaultVersionId: "v1",
    versions: [
      {
        id: "v1",
        promptId: id,
        label: "Original",
        content: `${title} body`,
        changelog: "Created prompt",
        createdAt: now,
        createdBy: "local user",
        isDefault: true
      },
      {
        id: "v2",
        promptId: id,
        label: "Second",
        content: `${title} updated body`,
        changelog: "Updated prompt",
        createdAt: now,
        createdBy: "local user",
        isDefault: false
      }
    ],
    variants: [],
    variables: {},
    createdAt: now,
    updatedAt: now,
    usageCount: 0
  };
}

async function flushPromises(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

type RuntimeTestMessage = { type: string; prompt?: Prompt; expectedPrompt?: Prompt | null; content?: string; prompts?: Prompt[]; expectedPrompts?: Prompt[] };
type RuntimeTestResponse = { ok: boolean; data?: unknown; error?: string };

function installChromeMock(
  getPrompts: () => Prompt[],
  getSettings: () => PromptDeckSettings = () => defaultSettings,
  handleRuntimeMessage?: (message: RuntimeTestMessage) => RuntimeTestResponse | undefined
) {
  const storageListeners = new Set<(changes: Record<string, chrome.storage.StorageChange>, areaName: string) => void>();
  const sendMessage = vi.fn((message: RuntimeTestMessage, callback: (response: RuntimeTestResponse) => void) => {
    const handled = handleRuntimeMessage?.(message);
    if (handled) callback(handled);
    else if (message.type === "PROMPTS_LIST") callback({ ok: true, data: getPrompts() });
    else if (message.type === "SETTINGS_GET") callback({ ok: true, data: getSettings() });
    else if (message.type === "PROMPTS_SAVE" && message.prompt) callback({
      ok: true, data: message.expectedPrompt === null ? { prompt: message.prompt, refreshNeeded: false } : message.prompt
    });
    else callback({ ok: true });
  });

  vi.stubGlobal("chrome", {
    runtime: {
      sendMessage,
      lastError: undefined
    },
    storage: {
      local: {
        get: vi.fn(),
        set: vi.fn(),
        remove: vi.fn()
      },
      onChanged: {
        addListener: vi.fn((listener: (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => void) => {
          storageListeners.add(listener);
        }),
        removeListener: vi.fn((listener: (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => void) => {
          storageListeners.delete(listener);
        })
      }
    }
  });

  return {
    sendMessage,
    emitStorageChange(changes: Record<string, chrome.storage.StorageChange>, areaName = "local") {
      storageListeners.forEach((listener) => listener(changes, areaName));
    }
  };
}

describe("options manager", () => {
  let container: HTMLDivElement;
  let root: Root | undefined;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.append(container);
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn()
      }))
    });
  });

  afterEach(async () => {
    if (root) {
      await act(async () => root?.unmount());
      root = undefined;
    }
    document.body.innerHTML = "";
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("names prompt content and identifies repeated editor controls", async () => {
    const item = prompt("paper", "Paper Prompt", "/paper");
    item.versions[0].content = "{{topic}} {{constructor}}";
    item.variants = ["brief", "detailed"].map((suffix) => ({
      id: suffix,
      promptId: item.id,
      name: "Summary",
      suffix,
      content: suffix,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt
    }));
    root = createRoot(container);

    await act(async () => {
      root?.render(<PromptEditor prompt={item} status="" onSave={vi.fn()} onDelete={vi.fn()} />);
    });

    expect(container.querySelector('textarea[aria-label="Prompt content"]')).not.toBeNull();
    for (const name of ["topic", "constructor"]) {
      expect(container.querySelector(`select[aria-label="Input type for ${name}"]`)).not.toBeNull();
      expect(container.querySelector(`input[aria-label="Default value for ${name}"]`)).not.toBeNull();
    }
    for (const suffix of ["brief", "detailed"]) {
      expect(container.querySelector(`textarea[aria-label="Variant content for Summary (${suffix})"]`)).not.toBeNull();
    }
  });

  it("restores settings after an earlier acknowledged and queued preference edit", async () => {
    const item = prompt("paper", "Paper Prompt", "/paper");
    let savedSettings = defaultSettings;
    const runtime = installChromeMock(() => [item], () => savedSettings);
    const fallback = runtime.sendMessage.getMockImplementation()!;
    const saves: string[] = [];
    let releaseFirstSave: (() => void) | undefined;
    runtime.sendMessage.mockImplementation((message, callback) => {
      if (message.type !== "SETTINGS_SAVE") return fallback(message, callback);
      const requested = (message as RuntimeTestMessage & { settings: PromptDeckSettings }).settings;
      savedSettings = requested;
      saves.push(requested.trigger);
      const acknowledge = () => callback({ ok: true, data: requested });
      if (saves.length === 1) releaseFirstSave = acknowledge;
      else acknowledge();
    });

    const dialog = HTMLDialogElement.prototype;
    const showModal = Object.getOwnPropertyDescriptor(dialog, "showModal");
    const close = Object.getOwnPropertyDescriptor(dialog, "close");
    Object.defineProperties(dialog, {
      showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
      close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } }
    });

    try {
      root = createRoot(container);
      await act(async () => root?.render(<App />));
      const trigger = container.querySelector<HTMLInputElement>('[aria-label="PromptDeck trigger"]')!;
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      async function changeTrigger(value: string) {
        await act(async () => {
          setValue.call(trigger, value);
          trigger.dispatchEvent(new Event("input", { bubbles: true }));
          await flushPromises();
        });
      }
      await changeTrigger("!!");
      expect(releaseFirstSave).toBeTypeOf("function");
      await changeTrigger("??");
      expect(saves).toEqual(["!!"]);

      const data = JSON.stringify({
        kind: "promptdeck.backup", schemaVersion: 1, appVersion: "0.1.0", exportedAt: "2026-01-01T00:00:00.000Z",
        data: { prompts: [], settings: { ...defaultSettings, trigger: "%%" } }
      });
      const file = new File([data], "settings-backup.json", { type: "application/json" });
      Object.defineProperty(file, "text", { value: async () => data });
      const fileInput = container.querySelector<HTMLInputElement>('input[type="file"]')!;
      Object.defineProperty(fileInput, "files", { value: [file], configurable: true });
      await act(async () => {
        fileInput.dispatchEvent(new Event("change", { bubbles: true }));
        await flushPromises();
      });
      const restore = Array.from(container.querySelectorAll<HTMLButtonElement>("dialog button"))
        .find(button => button.textContent?.trim() === "Restore settings");
      expect(restore).toBeDefined();
      await act(async () => { restore?.click(); await flushPromises(); });
      expect(saves).toEqual(["!!"]);

      await act(async () => { releaseFirstSave?.(); await flushPromises(); });
      expect(saves).toEqual(["!!", "??", "%%"]);
      expect(savedSettings).toEqual({ ...defaultSettings, trigger: "%%" });
      expect(trigger.value).toBe("%%");
      expect(container.textContent).toContain("Settings restored");
      expect(runtime.sendMessage.mock.calls.some(([message]) => message.type === "PROMPTS_REPLACE_ALL")).toBe(false);
    } finally {
      if (root) await act(async () => root?.unmount());
      root = undefined;
      if (showModal) Object.defineProperty(dialog, "showModal", showModal);
      else Reflect.deleteProperty(dialog, "showModal");
      if (close) Object.defineProperty(dialog, "close", close);
      else Reflect.deleteProperty(dialog, "close");
    }
  });

  it("exports and composes split manager modules", async () => {
    const item = prompt("paper", "Paper Prompt", "/paper");
    root = createRoot(container);

    await act(async () => {
      root?.render(
        <AppShell
          theme="light"
          sidebar={
            <Sidebar
              prompts={[item]}
              results={searchPrompts([item], "")}
              selected={item}
              query=""
              settings={defaultSettings}
              status=""
              onQuery={vi.fn()}
              onSelect={vi.fn()}
              onCreate={vi.fn()}
              onSettings={vi.fn()}
              onExportBackup={vi.fn()}
              onExportMarkdown={vi.fn()}
              onImport={vi.fn()}
              onDeleteAll={vi.fn()}
            />
          }
          rail={<VersionRail prompt={item} onDraftChange={vi.fn()} />}
        >
          <PromptEditor prompt={item} status="" onSave={vi.fn().mockResolvedValue(undefined)} onDelete={vi.fn().mockResolvedValue(undefined)} />
        </AppShell>
      );
    });

    expect(container.textContent).toContain("PromptDeck");
    expect(container.textContent).toContain("Paper Prompt");
    expect(container.textContent).toContain("Versions");
    expect(container.querySelector("[aria-label='Version diff']")).toBeTruthy();
  });

  it("reloads through runtime messages when storage invalidation signals change", async () => {
    vi.useFakeTimers();
    let prompts = [prompt("paper", "Paper Prompt", "/paper")];
    const chromeMock = installChromeMock(() => prompts);
    root = createRoot(container);

    await act(async () => {
      root?.render(<App />);
      await flushPromises();
    });

    expect(chromeMock.sendMessage).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain("Paper Prompt");

    prompts = [prompt("summary", "Summary Prompt", "/summary")];
    chromeMock.emitStorageChange({
      [PROMPTDECK_STATE_KEY]: { oldValue: undefined, newValue: { reason: "prompts" } } as chrome.storage.StorageChange,
      [SETTINGS_KEY]: { oldValue: undefined, newValue: defaultSettings } as chrome.storage.StorageChange
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
      await flushPromises();
    });

    expect(chromeMock.sendMessage).toHaveBeenCalledTimes(4);
    expect(container.textContent).toContain("Summary Prompt");
  });

  it("retains a deleted dirty editor separately until a fresh-read discard", async () => {
    vi.useFakeTimers();
    const item = prompt("paper", "Paper Prompt", "/paper");
    item.versions[0].content = "Original {{subject}}";
    item.variables = { subject: { name: "subject", required: true } };
    item.variants = [{
      id: "brief", promptId: item.id, name: "Brief", suffix: "brief", content: "Brief body",
      createdAt: item.createdAt, updatedAt: item.updatedAt
    }];
    let prompts = [item, prompt("summary", "Summary Prompt", "/summary")];
    const chromeMock = installChromeMock(() => prompts);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
      await flushPromises();
    });
    const changeInput = async (selector: string, value: string) => {
      await act(async () => {
        const input = container.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    };
    await changeInput("[aria-label='Prompt title']", "Unsaved title");
    await changeInput("[aria-label='Prompt content']", "Unsaved {{subject}}");
    await changeInput("[aria-label='Default value for subject']", "Unsaved default");
    await changeInput("[aria-label='Variant name']", "Unsaved variant");
    await changeInput("[aria-label='Changelog']", "Unsaved note");
    await act(async () => { container.querySelector<HTMLInputElement>("input[type='checkbox']")!.click(); });
    const invalidate = async () => {
      chromeMock.emitStorageChange({ [PROMPTDECK_STATE_KEY]: { newValue: { reason: "prompts" } } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
        await flushPromises();
      });
    };
    prompts = prompts.filter((candidate) => candidate.id !== item.id);
    await invalidate();
    expect(container.querySelector<HTMLInputElement>("[aria-label='Prompt title']")!.value).toBe("Unsaved title");
    expect(container.querySelector<HTMLTextAreaElement>("[aria-label='Prompt content']")!.value).toBe("Unsaved {{subject}}");
    expect(container.querySelector<HTMLInputElement>("[aria-label='Default value for subject']")!.value).toBe("Unsaved default");
    expect(container.querySelector<HTMLInputElement>("[aria-label='Variant name']")!.value).toBe("Unsaved variant");
    expect(container.querySelector<HTMLInputElement>("[aria-label='Changelog']")!.value).toBe("Unsaved note");
    expect(container.querySelector<HTMLInputElement>("input[type='checkbox']")!.checked).toBe(true);
    expect(container.textContent).toContain("Your draft is still in this tab");
    expect(container.querySelector("[aria-label='Version diff']")).toBeNull();
    const button = (text: string) => Array.from(container.querySelectorAll("button")).find((candidate) => candidate.textContent?.trim() === text)!;
    expect(button("Save").disabled).toBe(true);
    expect(button("Export selected Markdown")).toBeUndefined();
    await act(async () => {
      button("Summary Prompt/summary").click();
      container.querySelector<HTMLButtonElement>("[aria-label='New prompt']")!.click();
      await flushPromises();
    });
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(container.querySelector<HTMLInputElement>("[aria-label='Prompt title']")!.value).toBe("Unsaved title");
    await changeInput("[aria-label='Prompt title']", item.title);
    await changeInput("[aria-label='Prompt content']", item.versions[0].content);
    await changeInput("[aria-label='Default value for subject']", "");
    await changeInput("[aria-label='Variant name']", "Brief");
    await changeInput("[aria-label='Changelog']", "Saved edit");
    await act(async () => { container.querySelector<HTMLInputElement>("input[type='checkbox']")!.click(); });
    await invalidate();
    expect(container.textContent).toContain("Your draft is still in this tab");
    expect(container.querySelector<HTMLInputElement>("[aria-label='Prompt title']")!.value).toBe(item.title);
    expect(container.textContent).toContain("Unsaved changes");
    prompts = [prompt("latest", "Latest Prompt", "/latest"), ...prompts];
    const originalSend = chromeMock.sendMessage.getMockImplementation()!;
    let completeRead: ((response: RuntimeTestResponse) => void) | undefined;
    chromeMock.sendMessage.mockImplementation((message, callback) => {
      if (message.type === "PROMPTS_LIST") completeRead = callback;
      else originalSend(message, callback);
    });
    await act(async () => {
      button("Discard draft and continue").click();
      await flushPromises();
    });
    expect(button("Discard draft and continue").disabled).toBe(true);
    await changeInput("[aria-label='Prompt title']", "New typing during discard read");
    await act(async () => {
      completeRead!({ ok: true, data: prompts });
      await flushPromises();
    });
    expect(container.querySelector<HTMLInputElement>("[aria-label='Prompt title']")!.value).toBe("New typing during discard read");
    expect(container.textContent).toContain("Your draft is still in this tab");
    chromeMock.sendMessage.mockImplementation(originalSend);
    await act(async () => {
      button("Discard draft and continue").click();
      await flushPromises();
    });
    expect(container.querySelector<HTMLInputElement>("[aria-label='Prompt title']")!.value).toBe("Latest Prompt");
    expect(container.textContent).not.toContain("Your draft is still in this tab");
    expect(chromeMock.sendMessage.mock.calls.filter(([message]) => message.type === "PROMPTS_SAVE" || message.type === "PROMPTS_DELETE" || message.type === "PROMPTS_REPLACE_ALL")).toHaveLength(0);
  });

  it("guards the confirmed saved set and retains same-record input entered during bulk deletion", async () => {
    const initial = [prompt("paper", "Paper Prompt", "/paper")];
    let prompts = initial;
    const chromeMock = installChromeMock(() => prompts);
    const originalSend = chromeMock.sendMessage.getMockImplementation()!;
    let request: RuntimeTestMessage | undefined;
    let completeDelete: ((response: RuntimeTestResponse) => void) | undefined;
    chromeMock.sendMessage.mockImplementation((message, callback) => {
      if (message.type === "PROMPTS_REPLACE_ALL") {
        request = message;
        completeDelete = callback;
      } else originalSend(message, callback);
    });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
      await flushPromises();
    });
    const deleteButton = () => Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Delete all library prompts")!;
    await act(async () => { deleteButton().click(); await flushPromises(); });
    expect(request).toBeUndefined();
    confirm.mockReturnValue(true);
    await act(async () => { deleteButton().click(); await flushPromises(); });
    expect(confirm).toHaveBeenLastCalledWith("Delete every prompt and version in the current library?");
    expect(request).toMatchObject({ type: "PROMPTS_REPLACE_ALL", prompts: [], expectedPrompts: initial });
    expect(deleteButton().disabled).toBe(true);
    await act(async () => {
      const title = container.querySelector<HTMLInputElement>("[aria-label='Prompt title']")!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(title, "Later unsaved title");
      title.dispatchEvent(new Event("input", { bubbles: true }));
    });
    prompts = [];
    await act(async () => {
      completeDelete!({ ok: true });
      await flushPromises();
    });
    expect(container.querySelector<HTMLInputElement>("[aria-label='Prompt title']")!.value).toBe("Later unsaved title");
    expect(container.querySelector("[data-pd-editor-deleted]")).not.toBeNull();
    expect(deleteButton().disabled).toBe(false);
    expect(chromeMock.sendMessage.mock.calls.filter(([message]) => message.type === "PROMPTS_REPLACE_ALL")).toHaveLength(1);
    expect(chromeMock.sendMessage.mock.calls.some(([message]) => message.type === "PROMPTS_SAVE" || message.type === "SETTINGS_SAVE")).toBe(false);
  });

  it.each(["unchanged", "later input", "newer stage"])("limits bulk-delete cleanup to the confirmed staged draft: %s", async (scenario) => {
    let prompts = [prompt("saved", "Saved Prompt", "/saved")];
    const chromeMock = installChromeMock(() => prompts);
    const originalSend = chromeMock.sendMessage.getMockImplementation()!;
    let completeDelete: ((response: RuntimeTestResponse) => void) | undefined;
    chromeMock.sendMessage.mockImplementation((message, callback) => {
      if (message.type === "PROMPTS_REPLACE_ALL") completeDelete = callback;
      else originalSend(message, callback);
    });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
      await flushPromises();
    });
    const create = async () => {
      await act(async () => {
        container.querySelector<HTMLButtonElement>("[aria-label='New prompt']")!.click();
        await flushPromises();
      });
    };
    const editBody = async (value: string) => {
      await act(async () => {
        const body = container.querySelector<HTMLTextAreaElement>("[aria-label='Prompt content']")!;
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(body, value);
        body.dispatchEvent(new Event("input", { bubbles: true }));
      });
    };
    await create();
    await editBody("Confirmed draft");
    await act(async () => {
      Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Delete all library prompts")!.click();
      await flushPromises();
    });
    expect(confirm).toHaveBeenLastCalledWith("Delete every prompt and version in the current library and discard this tab’s draft?");
    if (scenario === "newer stage") await create();
    if (scenario !== "unchanged") await editBody("Later draft input");
    prompts = [];
    await act(async () => { completeDelete!({ ok: true }); await flushPromises(); });
    if (scenario === "unchanged") {
      expect(container.querySelector("[data-pd-editor-new]")).toBeNull();
      expect(container.querySelector("[aria-label='Prompt content']")).toBeNull();
    } else {
      expect(container.querySelector("[data-pd-editor-new]")).not.toBeNull();
      expect(container.querySelector<HTMLTextAreaElement>("[aria-label='Prompt content']")!.value).toBe("Later draft input");
    }
    expect(chromeMock.sendMessage.mock.calls.filter(([message]) => message.type === "PROMPTS_REPLACE_ALL")).toHaveLength(1);
    expect(chromeMock.sendMessage.mock.calls.some(([message]) => message.type === "PROMPTS_SAVE")).toBe(false);
  });

  it.each([
    [IMPORT_STALE_ERROR, "The saved library changed. Review it and confirm deletion again."],
    [IMPORT_COMMITTED_ERROR, "Library prompts were deleted. The update to other manager tabs failed. Refresh them to review the saved library."],
    ["Connection closed", "The deletion outcome could not be confirmed."]
  ])("reports guarded bulk-delete outcome without replay: %s", async (error, expectedFeedback) => {
    const initial = [prompt("saved", "Saved Prompt", "/saved")];
    let prompts = initial;
    const chromeMock = installChromeMock(() => prompts);
    const originalSend = chromeMock.sendMessage.getMockImplementation()!;
    chromeMock.sendMessage.mockImplementation((message, callback) => {
      if (message.type === "PROMPTS_REPLACE_ALL") {
        prompts = error === IMPORT_COMMITTED_ERROR ? [] : [...initial, prompt("later", "Later Prompt", "/later")];
        callback({ ok: false, error });
      } else originalSend(message, callback);
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    root = createRoot(container);
    await act(async () => { root?.render(<App />); await flushPromises(); });
    await act(async () => {
      Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Delete all library prompts")!.click();
      await flushPromises();
    });
    expect(container.querySelector("[role='alert']")!.textContent).toContain(expectedFeedback);
    expect(chromeMock.sendMessage.mock.calls.filter(([message]) => message.type === "PROMPTS_REPLACE_ALL")).toHaveLength(1);
    expect(chromeMock.sendMessage.mock.calls.filter(([message]) => message.type === "PROMPTS_LIST").length).toBeGreaterThan(1);
    if (error !== IMPORT_COMMITTED_ERROR) expect(container.textContent).toContain("Later Prompt");
    expect(chromeMock.sendMessage.mock.calls.some(([message]) => message.type === "PROMPTS_SAVE" || message.type === "SETTINGS_SAVE")).toBe(false);
  });

  it("creates prompts from the latest runtime list and clears active search", async () => {
    let prompts = [prompt("paper", "Paper Prompt", "/paper")];
    const savedCommands: string[] = [];
    installChromeMock(
      () => prompts,
      () => defaultSettings,
      (message) => {
        if (message.type !== "PROMPTS_SAVE" || !message.prompt) return undefined;
        savedCommands.push(message.prompt.command);
        prompts = [message.prompt, ...prompts];
        return { ok: true, data: { prompt: message.prompt, refreshNeeded: false } };
      }
    );
    root = createRoot(container);

    await act(async () => {
      root?.render(<App />);
      await flushPromises();
    });

    const searchInput = container.querySelector<HTMLInputElement>("[aria-label='Search prompts']");
    expect(searchInput).toBeTruthy();

    await act(async () => {
      searchInput!.value = "paper";
      searchInput!.dispatchEvent(new Event("input", { bubbles: true }));
    });

    prompts = [createPromptFromCommand("/new-prompt"), ...prompts];

    await act(async () => {
      container.querySelector<HTMLButtonElement>("[aria-label='New prompt']")?.click();
      await flushPromises();
    });

    expect(savedCommands).toEqual([]);
    expect(searchInput!.value).toBe("");
    expect(container.querySelector<HTMLInputElement>("[aria-label='Prompt title']")!.value).toBe("New Prompt 2");
    expect(container.querySelector<HTMLInputElement>("[aria-label='Command']")!.value).toBe("new-prompt-2");
    expect(container.textContent).toContain("This new prompt is not saved yet");
    await act(async () => {
      Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Save")!.click();
      await flushPromises();
    });
    expect(savedCommands).toEqual(["/new-prompt-2"]);
  });

  it("does not reuse the id of a renamed blank prompt when creating another prompt", async () => {
    const renamedBlankPrompt = prompt("new-prompt", "Renamed Prompt", "/renamed");
    expect(nextBlankPromptCommand([renamedBlankPrompt])).toBe("/new-prompt-2");

    let prompts = [renamedBlankPrompt];
    const savedCommands: string[] = [];
    installChromeMock(
      () => prompts,
      () => defaultSettings,
      (message) => {
        if (message.type !== "PROMPTS_SAVE" || !message.prompt) return undefined;
        savedCommands.push(message.prompt.command);
        prompts = [message.prompt, ...prompts];
        return { ok: true, data: { prompt: message.prompt, refreshNeeded: false } };
      }
    );
    root = createRoot(container);

    await act(async () => {
      root?.render(<App />);
      await flushPromises();
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>("[aria-label='New prompt']")?.click();
      await flushPromises();
    });

    expect(savedCommands).toEqual([]);
    expect(prompts).toEqual([renamedBlankPrompt]);
    await act(async () => {
      Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Save")!.click();
      await flushPromises();
    });
    expect(savedCommands).toEqual(["/new-prompt-2"]);
    expect(prompts[0].id).not.toBe(renamedBlankPrompt.id);
    expect(prompts[0].command).toBe("/new-prompt-2");
    expect(prompts[0].versions).toHaveLength(1);
    expect(prompts[0].versions[0].promptId).toBe(prompts[0].id);
    expect(container.textContent).toContain("Renamed Prompt");
    expect(container.textContent).toContain("New Prompt 2");
  });

  it("abandons blank stages freely and confirms leaving edited stages without writing", async () => {
    const saved = prompt("saved", "Saved Prompt", "/saved");
    const chromeMock = installChromeMock(() => [saved]);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    root = createRoot(container);
    const button = (text: string) => Array.from(container.querySelectorAll("button")).find((item) => item.textContent?.trim() === text)!;
    await act(async () => {
      root?.render(<App />);
      await flushPromises();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>("[aria-label='New prompt']")!.click();
      await flushPromises();
    });
    expect(container.querySelector("[aria-label='Version diff']")).toBeNull();
    expect(button("Export selected Markdown")).toBeUndefined();
    await act(async () => {
      button("Saved Prompt/saved").click();
      await flushPromises();
    });
    expect(confirm).not.toHaveBeenCalled();
    await act(async () => {
      container.querySelector<HTMLButtonElement>("[aria-label='New prompt']")!.click();
      await flushPromises();
    });
    await act(async () => {
      const title = container.querySelector<HTMLInputElement>("[aria-label='Prompt title']")!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(title, "Unsaved new title");
      title.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      button("Saved Prompt/saved").click();
      container.querySelector<HTMLButtonElement>("[aria-label='New prompt']")!.click();
      await flushPromises();
    });
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(container.querySelector<HTMLInputElement>("[aria-label='Prompt title']")!.value).toBe("Unsaved new title");
    confirm.mockReturnValue(true);
    await act(async () => {
      button("Saved Prompt/saved").click();
      await flushPromises();
    });
    expect(container.querySelector<HTMLInputElement>("[aria-label='Prompt title']")!.value).toBe(saved.title);
    expect(chromeMock.sendMessage.mock.calls.some(([message]) => message.type === "PROMPTS_SAVE" || message.type === "PROMPTS_DELETE")).toBe(false);
  });

  it("keeps a first-save acknowledgement when its subsequent list refresh fails", async () => {
    let prompts = [prompt("saved", "Saved Prompt", "/saved")];
    let refreshFails = false;
    let submitted: RuntimeTestMessage | undefined;
    installChromeMock(() => prompts, () => defaultSettings, (message) => {
      if (message.type === "PROMPTS_LIST" && refreshFails) {
        refreshFails = false;
        return { ok: false, error: "Synthetic refresh failure" };
      }
      if (message.type !== "PROMPTS_SAVE" || !message.prompt) return undefined;
      submitted = message;
      const saved = { ...message.prompt, body: message.content, versions: message.prompt.versions.map((version) => ({ ...version, content: message.content || "" })) };
      prompts = [saved, ...prompts];
      refreshFails = true;
      return { ok: true, data: { prompt: saved, refreshNeeded: false } };
    });
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
      await flushPromises();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>("[aria-label='New prompt']")!.click();
      await flushPromises();
    });
    await act(async () => {
      const body = container.querySelector<HTMLTextAreaElement>("[aria-label='Prompt content']")!;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(body, "First real body");
      body.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Save")!.click();
      await flushPromises();
    });
    expect(submitted?.expectedPrompt).toBeNull();
    expect(prompts[0].versions).toHaveLength(1);
    expect(prompts[0].versions[0].content).toBe("First real body");
    expect(container.textContent).toContain("Prompt saved, but the library refresh failed");
    expect(container.textContent).not.toContain("This new prompt is not saved yet");
    expect(container.querySelector<HTMLTextAreaElement>("[aria-label='Prompt content']")!.value).toBe("First real body");
  });

  it("preserves authoring inputs across passive snapshots and saves current usage metadata", async () => {
    const item = prompt("paper", "Paper Prompt", "/paper");
    const onSave = vi.fn().mockResolvedValue(undefined);
    root = createRoot(container);
    const renderEditor = async (next: Prompt) => {
      await act(async () => {
        root?.render(<PromptEditor prompt={next} status="" onSave={onSave} onDelete={vi.fn()} />);
      });
    };
    const changeInput = (selector: string, value: string) => {
      const input = container.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(selector)!;
      const prototype = Object.getPrototypeOf(input);
      Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
    };

    await renderEditor(item);
    await act(async () => {
      changeInput("[aria-label='Prompt title']", "Unsaved title");
      changeInput("textarea", "Unsaved {{subject}}");
      changeInput("[aria-label='Aliases']", "/short, ");
      changeInput("[aria-label='Changelog']", "My version note");
      container.querySelector<HTMLInputElement>("input[type='checkbox']")!.click();
    });
    await act(async () => {
      Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.includes("Add variant"))!.click();
    });
    await act(async () => {
      changeInput("[aria-label='Variant name']", "Unsaved variant");
      changeInput("[placeholder='Default value metadata']", "Unsaved default");
      changeInput("select", "textarea");
    });

    await renderEditor(JSON.parse(JSON.stringify(item)));
    const lastUsedAt = "2026-02-01T12:00:00.000Z";
    const refreshed = {
      ...item,
      usageCount: 7,
      useCount: 7,
      lastUsedAt,
      hostUseStats: { "example.com": { useCount: 3, lastUsedAt } }
    };
    await renderEditor(refreshed);

    expect(container.querySelector<HTMLInputElement>("[aria-label='Prompt title']")!.value).toBe("Unsaved title");
    expect(container.querySelector<HTMLTextAreaElement>("textarea")!.value).toBe("Unsaved {{subject}}");
    expect(container.querySelector<HTMLInputElement>("[aria-label='Aliases']")!.value).toBe("/short, ");
    expect(container.querySelector<HTMLInputElement>("[aria-label='Variant name']")!.value).toBe("Unsaved variant");
    expect(container.querySelector<HTMLInputElement>("[placeholder='Default value metadata']")!.value).toBe("Unsaved default");
    expect(container.querySelector<HTMLSelectElement>("select")!.value).toBe("textarea");
    expect(container.textContent).toContain("7 uses");

    await act(async () => {
      Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Save")!.click();
      await flushPromises();
    });
    const [saved, content, minorEdit, changelog] = onSave.mock.calls[0];
    expect(saved).toMatchObject({
      title: "Unsaved title",
      aliases: ["/short"],
      usageCount: 7,
      useCount: 7,
      lastUsedAt,
      hostUseStats: refreshed.hostUseStats,
      variants: [{ name: "Unsaved variant" }],
      variables: { subject: { defaultValue: "Unsaved default", inputKind: "textarea" } }
    });
    expect(content).toBe("Unsaved {{subject}}");
    expect(minorEdit).toBe(true);
    expect(changelog).toBe("My version note");
  });

  it("loads genuine same-prompt authoring changes and intentional selections", async () => {
    const item = prompt("paper", "Paper Prompt", "/paper");
    root = createRoot(container);
    const renderEditor = async (next: Prompt) => {
      await act(async () => {
        root?.render(<PromptEditor prompt={next} status="" onSave={vi.fn()} onDelete={vi.fn()} />);
      });
    };
    await renderEditor(item);
    await renderEditor({ ...item, title: "Saved externally", updatedAt: "2026-02-01T12:00:00.000Z" });
    expect(container.querySelector<HTMLInputElement>("[aria-label='Prompt title']")!.value).toBe("Saved externally");
    await renderEditor(prompt("summary", "Summary Prompt", "/summary"));
    expect(container.querySelector<HTMLInputElement>("[aria-label='Prompt title']")!.value).toBe("Summary Prompt");
    expect(container.querySelector<HTMLTextAreaElement>("textarea")!.value).toBe("Summary Prompt body");
  });

  it("tracks metadata edits and clears the indicator when authored values are restored", async () => {
    const item = prompt("paper", "Paper Prompt", "/paper");
    item.versions[0].content = "Review {{subject}}";
    item.variables = { subject: { name: "subject", required: true } };
    item.variants = [{
      id: "brief", promptId: item.id, name: "Brief", suffix: "brief", content: "Brief body",
      createdAt: item.createdAt, updatedAt: item.updatedAt
    }];
    root = createRoot(container);
    await act(async () => {
      root?.render(<PromptEditor prompt={item} status="" onSave={vi.fn()} onDelete={vi.fn()} />);
    });
    const changeInput = async (selector: string, value: string) => {
      await act(async () => {
        const input = container.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(selector)!;
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, value);
        input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
      });
    };
    const status = () => Array.from(container.querySelectorAll("header span")).find((span) =>
      span.textContent === "Saved" || span.textContent === "Unsaved changes"
    )?.textContent;
    expect(status()).toBe("Saved");
    for (const [selector, edited, original] of [
      ["[aria-label='Variant name']", "Changed brief", "Brief"],
      ["[aria-label='Variant suffix']", "changed", "brief"],
      ["textarea.mt-3", "Changed variant body", "Brief body"],
      ["[placeholder='Default value metadata']", "Default subject", ""],
      ["select", "select", "text"]
    ]) {
      await changeInput(selector, edited);
      expect(status()).toBe("Unsaved changes");
      await changeInput(selector, original);
      expect(status()).toBe("Saved");
    }
    await act(async () => {
      Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.includes("Add variant"))!.click();
    });
    expect(status()).toBe("Unsaved changes");
    await act(async () => {
      Array.from(container.querySelectorAll("button")).filter((button) => button.textContent?.trim() === "Remove").at(-1)!.click();
    });
    expect(status()).toBe("Saved");
  });

  it("shows fresh unsaved edits over a recent save while retaining pending and error feedback", async () => {
    root = createRoot(container);
    for (const [status, dirty, expected] of [
      ["Saved locally", false, "Saved locally"],
      ["Saved locally", true, "Unsaved changes"],
      ["Saving...", true, "Saving..."],
      ["Command collision", true, "Command collision"]
    ] as const) {
      await act(async () => {
        root?.render(<SaveState status={status} dirty={dirty} />);
      });
      expect(container.textContent).toBe(expected);
    }
  });
  it("shows stale and uncertain save outcomes with failure styling", async () => {
    root = createRoot(container);
    for (const status of ["Save failed: this prompt changed since editing began. Reload it before saving again.", "Save could not be confirmed. Reload to check the saved prompt before trying again."]) {
      await act(async () => { root?.render(<SaveState status={status} dirty={false} />); });
      expect(container.textContent).toBe(status);
      expect(container.querySelector("span")?.className).toContain("text-red-800");
    }
  });

  it("keeps visible rail proposals across usage refresh without losing mixed editor fields", async () => {
    vi.useFakeTimers();
    let items = [prompt("paper", "Paper Prompt", "/paper")];
    const runtime = installChromeMock(() => items);
    root = createRoot(container);
    await act(async () => { root?.render(<App />); await flushPromises(); });
    const setValue = (label: string, value: string) => {
      const input = container.querySelector<HTMLInputElement>(`[aria-label='${label}']`)!;
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    };
    await act(async () => { setValue("Prompt title", "Mixed local title"); });
    await act(async () => { setValue("v1 label", "Mixed local label"); });
    items = items.map((item) => ({ ...item, usageCount: 1 }));
    await act(async () => {
      runtime.emitStorageChange({ [PROMPTDECK_STATE_KEY]: { oldValue: undefined, newValue: { reason: "usage" } } as chrome.storage.StorageChange });
      await vi.advanceTimersByTimeAsync(100);
      await flushPromises();
    });
    expect(container.querySelector<HTMLInputElement>("[aria-label='v1 label']")!.value).toBe("Mixed local label");
    expect(container.querySelector<HTMLInputElement>("[aria-label='Prompt title']")!.value).toBe("Mixed local title");
    expect(container.querySelector("[role='alert']")).toBeNull();
    await act(async () => { setValue("v2 label", "Second local label"); });
    expect(container.querySelector<HTMLInputElement>("[aria-label='v1 label']")!.value).toBe("Mixed local label");
  });

});
