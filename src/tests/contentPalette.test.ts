import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PaletteController } from "../content/index";
import type { Prompt, PromptDeckSettings } from "../shared/models/prompt";
import { SETTINGS_KEY } from "../shared/settings/settingsService";
import { defaultSettings } from "../shared/settings/defaultSettings";
import { PROMPTDECK_STATE_KEY } from "../shared/state/stateInvalidation";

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
      }
    ],
    variants: [],
    variables: {},
    createdAt: now,
    updatedAt: now,
    usageCount: 0
  };
}

function installChromeMock(prompts: Prompt[], settings: PromptDeckSettings = defaultSettings) {
  const storageListeners = new Set<(changes: Record<string, chrome.storage.StorageChange>, areaName: string) => void>();
  const sendMessage = vi.fn((message: { type: string }, callback: (response: { ok: boolean; data?: unknown }) => void) => {
    if (message.type === "PROMPTS_LIST") callback({ ok: true, data: prompts });
    else if (message.type === "SETTINGS_GET") callback({ ok: true, data: settings });
    else callback({ ok: true });
  });
  const addStorageListener = vi.fn((listener: (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => void) => {
    storageListeners.add(listener);
  });
  const removeStorageListener = vi.fn((listener: (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => void) => {
    storageListeners.delete(listener);
  });

  vi.stubGlobal("chrome", {
    runtime: {
      sendMessage,
      onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
      openOptionsPage: vi.fn(),
      lastError: undefined
    },
    storage: {
      local: {
        get: vi.fn(),
        set: vi.fn(),
        remove: vi.fn()
      },
      onChanged: {
        addListener: addStorageListener,
        removeListener: removeStorageListener
      }
    },
    commands: {
      onCommand: { addListener: vi.fn() }
    }
  });

  return {
    sendMessage,
    addStorageListener,
    emitStorageChange(changes: Record<string, chrome.storage.StorageChange>, areaName = "local") {
      storageListeners.forEach((listener) => listener(changes, areaName));
    }
  };
}

async function flushPromises(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

function openPalette(value = ";;paper"): HTMLTextAreaElement {
  const textarea = document.createElement("textarea");
  textarea.value = value;
  document.body.append(textarea);
  textarea.focus();
  textarea.setSelectionRange(value.length, value.length);
  textarea.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }));
  return textarea;
}

describe("PaletteController", () => {
  let controller: PaletteController | undefined;

  beforeEach(() => {
    document.body.innerHTML = "";
  });

  afterEach(() => {
    controller?.stop();
    controller = undefined;
    document.body.innerHTML = "";
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("creates an open shadow root and keeps palette nodes inside it", async () => {
    installChromeMock([prompt("paper", "Paper Prompt", "/paper")]);
    document.head.append(
      Object.assign(document.createElement("style"), {
        textContent: "* { all: revert; } div { color: red; z-index: 1 !important; }"
      })
    );
    controller = new PaletteController();
    controller.start();
    await flushPromises();

    openPalette();
    const host = document.getElementById("promptdeck-root") as HTMLDivElement;

    expect(host).toBeTruthy();
    expect(host.shadowRoot).toBeInstanceOf(ShadowRoot);
    expect(host.querySelector(".pd-root")).toBeNull();
    expect(host.shadowRoot?.querySelector("style")?.textContent).toContain(".pd-root");
    expect(host.shadowRoot?.querySelector(".pd-root")).toBeTruthy();
    expect(host.shadowRoot?.querySelector(".pd-pill")).toBeTruthy();
  });

  it("updates palette text in place without replacing the root node", async () => {
    installChromeMock([prompt("paper", "Paper Prompt", "/paper"), prompt("summary", "Summary Prompt", "/summary")]);
    controller = new PaletteController();
    controller.start();
    await flushPromises();

    const textarea = openPalette(";;p");
    const root = document.getElementById("promptdeck-root")?.shadowRoot?.querySelector(".pd-root") as HTMLDivElement;
    expect(root.hidden).toBe(false);
    expect(root.querySelector(".pd-title")?.textContent).toBe("Paper Prompt");

    textarea.value = ";;summary";
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    textarea.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "summary" }));

    expect(document.getElementById("promptdeck-root")?.shadowRoot?.querySelector(".pd-root")).toBe(root);
    expect(root.querySelector(".pd-title")?.textContent).toBe("Summary Prompt");
  });

  it("keeps a failed copy retryable and records usage only after success", async () => {
    const chromeMock = installChromeMock([prompt("paper", "Paper Prompt", "/paper")]);
    const writeText = vi.fn().mockRejectedValue(new Error("Synthetic clipboard denial"));
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn().mockReturnValue(false) });
    controller = new PaletteController();
    controller.start();
    await flushPromises();
    const textarea = openPalette();
    const root = document.getElementById("promptdeck-root")!.shadowRoot!.querySelector(".pd-root") as HTMLDivElement;
    const copy = () => textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true, cancelable: true }));

    copy();
    await vi.waitFor(() => expect(root.querySelector(".pd-title")?.textContent).toMatch(/couldn't copy/i));
    textarea.dispatchEvent(new KeyboardEvent("keyup", { key: "Control", bubbles: true }));
    expect(root.querySelector(".pd-title")?.textContent).toMatch(/couldn't copy/i);
    expect(textarea.value).toBe(";;paper");
    expect(root.hidden).toBe(false);
    expect(document.activeElement).toBe(textarea);
    expect(chromeMock.sendMessage.mock.calls.filter(([message]) => message.type === "PROMPTS_RECORD_USAGE")).toHaveLength(0);

    writeText.mockResolvedValue(undefined);
    copy();
    await vi.waitFor(() => expect(root.hidden).toBe(true));
    expect(textarea.value).toBe("");
    expect(writeText).toHaveBeenCalledTimes(2);
    expect(chromeMock.sendMessage.mock.calls.filter(([message]) => message.type === "PROMPTS_RECORD_USAGE")).toHaveLength(1);
  });

  it("shows fallback success when the host restores a command during insertion notification", async () => {
    const chromeMock = installChromeMock([prompt("paper", "Paper Prompt", "/paper")]);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn().mockReturnValue(false) });
    controller = new PaletteController();
    controller.start();
    await flushPromises();
    const textarea = openPalette();
    const hostInput = vi.fn(() => {
      textarea.value = ";;paper";
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    });
    textarea.addEventListener("input", hostInput);
    const root = document.getElementById("promptdeck-root")!.shadowRoot!.querySelector(".pd-root") as HTMLDivElement;

    textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));

    await vi.waitFor(() => expect(root.querySelector(".pd-title")?.textContent).toMatch(/copied.+press/i));
    expect(root.hidden).toBe(false);
    expect(textarea.value).toBe(";;paper");
    expect(document.activeElement).toBe(textarea);
    expect(hostInput).toHaveBeenCalledOnce();
    expect(writeText).toHaveBeenCalledOnce();
    expect(chromeMock.sendMessage.mock.calls.filter(([message]) => message.type === "PROMPTS_RECORD_USAGE")).toHaveLength(1);
  });

  it.each(["success", "failure"])("leaves a newer palette alone after a pending copy %s", async (outcome) => {
    const chromeMock = installChromeMock([prompt("paper", "Paper Prompt", "/paper"), prompt("summary", "Summary Prompt", "/summary")]);
    let finish: () => void = () => {};
    const writeText = vi.fn(() => new Promise<void>((resolve, reject) => {
      finish = outcome === "success" ? resolve : () => reject(new Error("Synthetic clipboard denial"));
    }));
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn().mockReturnValue(false) });
    controller = new PaletteController();
    controller.start();
    await flushPromises();
    const textarea = openPalette();
    const root = document.getElementById("promptdeck-root")!.shadowRoot!.querySelector(".pd-root") as HTMLDivElement;
    textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledOnce());

    textarea.value = ";;summary";
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    textarea.dispatchEvent(new InputEvent("input", { bubbles: true, data: "summary", inputType: "insertText" }));
    finish();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(textarea.value).toBe(";;summary");
    expect(root.hidden).toBe(false);
    expect(root.querySelector(".pd-title")?.textContent).toBe("Summary Prompt");
    expect(chromeMock.sendMessage.mock.calls.filter(([message]) => message.type === "PROMPTS_RECORD_USAGE")).toHaveLength(0);
  });

  it("opens for an editable inside an open shadow root", async () => {
    installChromeMock([prompt("paper", "Paper Prompt", "/paper")]);
    controller = new PaletteController();
    controller.start();
    await flushPromises();

    const editorHost = document.createElement("div");
    const editorRoot = editorHost.attachShadow({ mode: "open" });
    const textarea = document.createElement("textarea");
    textarea.value = ";;paper";
    editorRoot.append(textarea);
    document.body.append(editorHost);
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    textarea.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "insertText", data: "paper" }));

    const root = document.getElementById("promptdeck-root")?.shadowRoot?.querySelector(".pd-root") as HTMLDivElement;
    expect(document.activeElement).toBe(editorHost);
    expect(editorRoot.activeElement).toBe(textarea);
    expect(root.hidden).toBe(false);
    expect(root.querySelector(".pd-title")?.textContent).toBe("Paper Prompt");
  });

  it.each([
    ["masked password", "password", "", false],
    ["revealed password", "text", "section-account CURRENT-PASSWORD", false],
    ["new password", "text", "new-password", false],
    ["one-time code", "text", "one-time-code", false],
    ["open shadow password", "password", "", true]
  ])("ignores input and keyboard commands in a %s field", async (_label, type, autocomplete, openShadow) => {
    const chromeMock = installChromeMock([prompt("paper", "Paper Prompt", "/paper")]);
    controller = new PaletteController();
    controller.start();
    await flushPromises();

    openPalette();
    const root = document.getElementById("promptdeck-root")?.shadowRoot?.querySelector(".pd-root") as HTMLDivElement;
    expect(root.hidden).toBe(false);

    const parent = document.createElement("div");
    parent.contentEditable = "true";
    parent.setAttribute("contenteditable", "true");
    document.body.append(parent);
    const input = document.createElement("input");
    input.type = type;
    input.setAttribute("autocomplete", autocomplete);
    const inputParent = openShadow ? parent.attachShadow({ mode: "open" }) : parent;
    inputParent.append(input);
    input.focus();
    expect(root.hidden).toBe(true);

    input.value = ";;paper";
    input.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "insertText", data: input.value }));
    const seen = vi.fn();
    input.addEventListener("keydown", seen);
    const keyOptions = { bubbles: true, composed: true, cancelable: true };
    for (const key of ["Enter", "Escape", "Tab", "k"]) {
      expect(input.dispatchEvent(new KeyboardEvent("keydown", { ...keyOptions, key, ctrlKey: key === "k" }))).toBe(true);
    }
    input.dispatchEvent(new KeyboardEvent("keyup", { ...keyOptions, key: "r" }));
    expect(seen).toHaveBeenCalledTimes(4);
    expect(input.value).toBe(";;paper");
    expect(root.hidden).toBe(true);
    expect(chromeMock.sendMessage.mock.calls.map(([message]) => message.type)).toEqual(["PROMPTS_LIST", "SETTINGS_GET"]);

    openPalette();
    expect(root.hidden).toBe(false);
  });

  it("stops owning keys if the current input becomes a credential field without a focus change", async () => {
    const chromeMock = installChromeMock([prompt("paper", "Paper Prompt", "/paper")]);
    controller = new PaletteController();
    controller.start();
    await flushPromises();

    const input = document.createElement("input");
    input.value = ";;paper";
    document.body.append(input);
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: input.value }));
    const root = document.getElementById("promptdeck-root")?.shadowRoot?.querySelector(".pd-root") as HTMLDivElement;
    expect(root.hidden).toBe(false);

    input.type = "password";
    expect(input.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Enter" }))).toBe(true);
    expect(input.value).toBe(";;paper");
    expect(root.hidden).toBe(true);
    expect(chromeMock.sendMessage.mock.calls.map(([message]) => message.type)).toEqual(["PROMPTS_LIST", "SETTINGS_GET"]);
  });

  it.each(["Control", "Meta"])("lets the host handle %s+K while the palette is closed", async (modifier) => {
    const chromeMock = installChromeMock([prompt("paper", "Paper Prompt", "/paper")]);
    controller = new PaletteController();
    controller.start();
    await flushPromises();

    const field = document.createElement("textarea");
    field.value = "Host editor draft";
    document.body.append(field);
    field.focus();
    const shortcut = () => new KeyboardEvent("keydown", {
      key: "k", bubbles: true, cancelable: true, ctrlKey: modifier === "Control", metaKey: modifier === "Meta"
    });
    const host = vi.fn();
    field.addEventListener("keydown", host);
    const closedKey = shortcut();
    expect(field.dispatchEvent(closedKey)).toBe(true);
    expect(host).toHaveBeenCalledWith(closedKey);
    expect(field.value).toBe("Host editor draft");
    expect(chromeMock.sendMessage.mock.calls.map(([message]) => message.type)).toEqual(["PROMPTS_LIST", "SETTINGS_GET"]);

    expect(openPalette().dispatchEvent(shortcut())).toBe(false);
    expect(chromeMock.sendMessage.mock.calls.map(([message]) => message.type)).toEqual(["PROMPTS_LIST", "SETTINGS_GET", "OPEN_OPTIONS"]);
  });

  it("refreshes from storage changes instead of focusin", async () => {
    vi.useFakeTimers();
    const chromeMock = installChromeMock([prompt("paper", "Paper Prompt", "/paper")]);
    controller = new PaletteController();
    controller.start();
    await flushPromises();
    expect(chromeMock.sendMessage).toHaveBeenCalledTimes(2);

    const first = document.createElement("input");
    const second = document.createElement("input");
    document.body.append(first, second);
    first.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    second.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    expect(chromeMock.sendMessage).toHaveBeenCalledTimes(2);

    chromeMock.emitStorageChange({
      [PROMPTDECK_STATE_KEY]: { oldValue: undefined, newValue: { reason: "prompts" } } as chrome.storage.StorageChange
    });
    await vi.advanceTimersByTimeAsync(100);
    await flushPromises();
    expect(chromeMock.sendMessage).toHaveBeenCalledTimes(4);

    chromeMock.emitStorageChange({
      [SETTINGS_KEY]: { oldValue: undefined, newValue: defaultSettings } as chrome.storage.StorageChange
    });
    await vi.advanceTimersByTimeAsync(100);
    await flushPromises();
    expect(chromeMock.sendMessage).toHaveBeenCalledTimes(6);
  });

  it("does not dismiss or steal focus when clicking inside the shadowed palette", async () => {
    installChromeMock([prompt("paper", "Paper Prompt", "/paper"), prompt("plan", "Plan Prompt", "/plan")]);
    controller = new PaletteController();
    controller.start();
    await flushPromises();

    const textarea = openPalette(";;p");
    const root = document.getElementById("promptdeck-root")?.shadowRoot?.querySelector(".pd-root") as HTMLDivElement;
    const button = root.querySelector(".pd-pill-main") as HTMLButtonElement;

    expect(root.hidden).toBe(false);
    expect(document.activeElement).toBe(textarea);
    const mousedownWasNotCanceled = button.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, composed: true, cancelable: true }));
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));

    expect(mousedownWasNotCanceled).toBe(false);
    expect(root.hidden).toBe(false);
    expect(root.querySelector(".pd-menu")?.hasAttribute("hidden")).toBe(false);
    expect(document.activeElement).toBe(textarea);
  });

  it("dismisses when focus moves to another editable", async () => {
    installChromeMock([prompt("paper", "Paper Prompt", "/paper")]);
    controller = new PaletteController();
    controller.start();
    await flushPromises();

    openPalette(";;p");
    const root = document.getElementById("promptdeck-root")?.shadowRoot?.querySelector(".pd-root") as HTMLDivElement;
    const otherTextarea = document.createElement("textarea");
    document.body.append(otherTextarea);

    otherTextarea.focus();
    await new Promise((resolve) => window.setTimeout(resolve));

    expect(root.hidden).toBe(true);
  });

  it("dismisses when clicking outside the palette", async () => {
    installChromeMock([prompt("paper", "Paper Prompt", "/paper")]);
    controller = new PaletteController();
    controller.start();
    await flushPromises();

    openPalette(";;p");
    const root = document.getElementById("promptdeck-root")?.shadowRoot?.querySelector(".pd-root") as HTMLDivElement;
    document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));

    expect(root.hidden).toBe(true);
  });

  it("dismisses when focus leaves an opaque editor", async () => {
    installChromeMock([prompt("paper", "Paper Prompt", "/paper")]);
    controller = new PaletteController();
    controller.start();
    await flushPromises();

    // Opaque editors (closed shadow roots, custom editing surfaces) are not
    // reported by getActiveEditable, so the palette opens from tracked input
    // events with activeEditable left null.
    const opaqueEditor = document.createElement("div");
    opaqueEditor.tabIndex = 0;
    document.body.append(opaqueEditor);
    opaqueEditor.focus();
    opaqueEditor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: ";" }));
    opaqueEditor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: ";" }));
    const root = document.getElementById("promptdeck-root")?.shadowRoot?.querySelector(".pd-root") as HTMLDivElement;
    expect(root.hidden).toBe(false);

    const button = document.createElement("button");
    document.body.append(button);
    button.focus();
    opaqueEditor.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    await new Promise((resolve) => window.setTimeout(resolve));

    expect(root.hidden).toBe(true);
  });

  it("dismisses when the command is cleared", async () => {
    installChromeMock([prompt("paper", "Paper Prompt", "/paper")]);
    controller = new PaletteController();
    controller.start();
    await flushPromises();

    const textarea = openPalette(";;p");
    const root = document.getElementById("promptdeck-root")?.shadowRoot?.querySelector(".pd-root") as HTMLDivElement;
    textarea.value = "";
    textarea.setSelectionRange(0, 0);
    textarea.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }));

    expect(root.hidden).toBe(true);
  });

  it("releases Tab on loaded misses while guarding Enter and composition", async () => {
    installChromeMock([prompt("paper", "Paper Prompt", "/paper")]);
    controller = new PaletteController();
    controller.start();
    await flushPromises();

    const textarea = openPalette(";;zzzzzz");
    const root = document.getElementById("promptdeck-root")?.shadowRoot?.querySelector(".pd-root") as HTMLDivElement;
    let hostSubmissions = 0;
    textarea.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.defaultPrevented) hostSubmissions += 1;
    });
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    textarea.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    expect(hostSubmissions).toBe(0);
    expect(root.hidden).toBe(false);
    expect(root.querySelector(".pd-hint")?.textContent).toContain("Tab next");

    const composingTab = new KeyboardEvent("keydown", { key: "Tab", isComposing: true, bubbles: true, cancelable: true });
    textarea.dispatchEvent(composingTab);
    expect(composingTab.defaultPrevented).toBe(false);
    expect(root.hidden).toBe(false);

    for (const shiftKey of [false, true]) {
      const target = openPalette(";;zzzzzz");
      const tab = new KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true });
      target.dispatchEvent(tab);
      expect(tab.defaultPrevented).toBe(false);
      expect(root.hidden).toBe(true);
      expect(target.value).toBe(";;zzzzzz");
    }
  });

  it("leaves Tab to the host before initial settings are known", () => {
    const chromeMock = installChromeMock([]);
    chromeMock.sendMessage.mockImplementation(() => undefined);
    controller = new PaletteController();
    controller.start();
    const textarea = openPalette(";;zzzzzz");
    const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    textarea.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(false);
    const root = document.getElementById("promptdeck-root")?.shadowRoot?.querySelector(".pd-root") as HTMLDivElement;
    expect(root.hidden).toBe(true);
    expect(textarea.value).toBe(";;zzzzzz");
  });

  it("keeps Tab owned while the first prompt library load is pending", async () => {
    const chromeMock = installChromeMock([]);
    chromeMock.sendMessage.mockImplementation((message, callback) => {
      if (message.type === "SETTINGS_GET") callback({ ok: true, data: defaultSettings });
    });
    controller = new PaletteController();
    controller.start();
    await flushPromises();
    const textarea = openPalette(";;zzzzzz");
    const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    textarea.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(true);
    const root = document.getElementById("promptdeck-root")?.shadowRoot?.querySelector(".pd-root") as HTMLDivElement;
    expect(root.hidden).toBe(false);
    expect(root.querySelector(".pd-hint")?.textContent).not.toContain("Tab next");
  });

  it("exposes palette listbox, option, ask-control, and reduced-motion attributes", async () => {
    installChromeMock([prompt("paper", "Paper Prompt", "/paper"), prompt("plan", "Plan Prompt", "/plan")], {
      ...defaultSettings,
      insertionMode: "ask"
    });
    controller = new PaletteController();
    controller.start();
    await flushPromises();

    openPalette(";;p");
    const root = document.getElementById("promptdeck-root")?.shadowRoot?.querySelector(".pd-root") as HTMLDivElement;
    const main = root.querySelector(".pd-pill-main") as HTMLButtonElement;
    main.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));

    const menu = root.querySelector(".pd-menu") as HTMLDivElement;
    const activeOption = root.querySelector("#promptdeck-option-0") as HTMLButtonElement;
    const ask = root.querySelector(".pd-ask") as HTMLSpanElement;

    const shadowRoot = root.getRootNode() as ShadowRoot;
    expect(shadowRoot).toBeInstanceOf(ShadowRoot);
    expect(shadowRoot.querySelector("style")?.textContent).toContain("prefers-reduced-motion");
    expect(main.getAttribute("aria-haspopup")).toBe("listbox");
    expect(main.getAttribute("aria-expanded")).toBe("true");
    expect(menu.getAttribute("role")).toBe("listbox");
    expect(menu.getAttribute("aria-activedescendant")).toBe("promptdeck-option-0");
    expect(activeOption.getAttribute("role")).toBe("option");
    expect(activeOption.getAttribute("aria-selected")).toBe("true");
    expect(activeOption.getAttribute("aria-label")).toContain("Paper Prompt");
    expect(ask.getAttribute("role")).toBe("group");
    expect(ask.getAttribute("aria-label")).toBe("Choose how to use this prompt");
    expect(root.querySelector("[aria-label='Insert selected prompt']")).toBeTruthy();
    expect(root.querySelector("[aria-label='Copy selected prompt']")).toBeTruthy();
  });
});
