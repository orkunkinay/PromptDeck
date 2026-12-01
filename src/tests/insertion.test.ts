import { afterEach, describe, expect, it, vi } from "vitest";
import { createEditorAdapters, resolveEditorAdapter } from "../content/adapters/siteAdapter";
import { copyToClipboard, insertOrCopy } from "../content/insertion/insertionService";

describe("insertionService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("replaces typed command in textarea", async () => {
    const textarea = document.createElement("textarea");
    textarea.value = "Please ;;paper-reading now";
    document.body.append(textarea);
    textarea.focus();
    textarea.setSelectionRange(21, 21);
    const result = await insertOrCopy({
      text: "compiled prompt",
      replaceRange: { start: 7, end: 22 }
    });
    expect(result.mode).toBe("direct");
    expect(textarea.value).toBe("Please compiled prompt now");
    textarea.remove();
  });

  it.each(["input", "textarea"] as const)("keeps the draft when a %s cancels insertion", async (tag) => {
    const field = document.createElement(tag);
    field.value = "Use ;;paper later";
    const input = vi.fn();
    const clipboard = vi.mocked(navigator.clipboard.writeText);
    clipboard.mockClear();
    field.addEventListener("beforeinput", (event) => event.preventDefault());
    field.addEventListener("input", input);
    document.body.append(field);

    const result = await insertOrCopy({ text: "compiled", replaceRange: { start: 4, end: 11 }, target: field });

    expect(result.mode).toBe("clipboard");
    expect(field.value).toBe("Use ;;paper later");
    expect(input).not.toHaveBeenCalled();
    expect(clipboard).toHaveBeenCalledTimes(1);
    expect(clipboard).toHaveBeenCalledWith("compiled");
    field.remove();
  });

  it("accepts a textarea edit applied by the host without writing it again", async () => {
    const field = document.createElement("textarea");
    field.value = "Use ;;paper later";
    const valueSetter = vi.spyOn(HTMLTextAreaElement.prototype, "value", "set");
    const clipboard = vi.mocked(navigator.clipboard.writeText);
    clipboard.mockClear();
    field.addEventListener("beforeinput", (event) => {
      event.preventDefault();
      field.value = "Use compiled later";
    });
    document.body.append(field);

    const result = await insertOrCopy({ text: "compiled", replaceRange: { start: 4, end: 11 }, target: field });

    expect(result.mode).toBe("direct");
    expect(field.value).toBe("Use compiled later");
    expect(valueSetter).toHaveBeenCalledTimes(1);
    expect(clipboard).not.toHaveBeenCalled();
    field.remove();
  });

  it("copies without removing a command when the host cancels that edit", async () => {
    const field = document.createElement("input");
    field.value = "Use ;;paper later";
    const clipboard = vi.mocked(navigator.clipboard.writeText);
    clipboard.mockClear();
    field.addEventListener("beforeinput", (event) => event.preventDefault());
    document.body.append(field);

    const result = await insertOrCopy({ text: "compiled", replaceRange: { start: 4, end: 11 }, target: field }, true);

    expect(result.mode).toBe("clipboard");
    expect(field.value).toBe("Use ;;paper later");
    expect(clipboard).toHaveBeenCalledTimes(1);
    expect(clipboard).toHaveBeenCalledWith("compiled");
    field.remove();
  });

  it("can preserve command text on shift-enter style insertion", async () => {
    const input = document.createElement("input");
    input.value = ";;paper-reading";
    document.body.append(input);
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    await insertOrCopy({ text: "compiled", replaceRange: { start: 0, end: 15 }, preserveCommand: true });
    expect(input.value).toBe(";;paper-reading compiled");
    input.remove();
  });

  it("copies and removes the typed trigger in clipboard mode", async () => {
    const input = document.createElement("input");
    input.value = "Use ;;paper";
    document.body.append(input);
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);

    const result = await insertOrCopy(
      {
        text: "compiled prompt",
        replaceRange: { start: 4, end: 11 }
      },
      true
    );

    expect(result.mode).toBe("clipboard");
    expect(input.value).toBe("Use ");
    input.remove();
  });

  it("uses the provided target when the helper UI has focus", async () => {
    const input = document.createElement("input");
    input.value = "Use ;;paper";
    const helperButton = document.createElement("button");
    document.body.append(input, helperButton);
    helperButton.focus();

    const result = await insertOrCopy(
      {
        text: "compiled prompt",
        replaceRange: { start: 4, end: 11 },
        target: input
      },
      true
    );

    expect(result.mode).toBe("clipboard");
    expect(input.value).toBe("Use ");
    input.remove();
    helperButton.remove();
  });

  it("preserves line breaks when inserting into contenteditable fields", async () => {
    const editor = document.createElement("div");
    editor.contentEditable = "true";
    editor.tabIndex = 0;
    editor.textContent = "Use ;;paper";
    document.body.append(editor);

    const result = await insertOrCopy({
      text: "First line\n\nSecond line",
      replaceRange: { start: 4, end: 11 },
      target: editor
    });

    expect(result.mode).toBe("direct");
    expect(editor.querySelectorAll("br")).toHaveLength(2);
    expect(editor.innerHTML).toContain("First line");
    expect(editor.innerHTML).toContain("Second line");
    editor.remove();
  });

  it("uses the editor text insertion API for contenteditable replacement so rich editors keep newlines", async () => {
    const editor = document.createElement("div");
    editor.contentEditable = "true";
    editor.tabIndex = 0;
    editor.textContent = "Use ;;paper";
    document.body.append(editor);
    editor.focus();

    const execCommand = vi.fn((command: string, _showUI?: boolean, value?: string) => {
      if (command !== "insertText" || value === undefined) return false;
      const selection = document.getSelection();
      if (!selection?.rangeCount) return false;
      const range = selection.getRangeAt(0);
      range.deleteContents();
      const node = document.createTextNode(value);
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
      editor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
      return true;
    });
    Object.defineProperty(document, "execCommand", { configurable: true, value: execCommand });

    const result = await insertOrCopy({
      text: "First line\n\nSecond line",
      replaceRange: { start: 4, end: 11 },
      target: editor
    });

    expect(result.mode).toBe("direct");
    expect(execCommand).toHaveBeenCalledWith("insertText", false, "First line\n\nSecond line");
    expect(editor.textContent).toBe("Use First line\n\nSecond line");
    editor.remove();
  });

  it("sends beforeinput and input events with inserted text data for contenteditable fallback insertion", async () => {
    const editor = document.createElement("div");
    editor.contentEditable = "true";
    editor.tabIndex = 0;
    editor.textContent = "Use ;;paper";
    document.body.append(editor);
    editor.focus();
    const events: Array<{ type: string; data: string | null; inputType: string }> = [];
    editor.addEventListener("beforeinput", (event) => {
      const inputEvent = event as InputEvent;
      events.push({ type: event.type, data: inputEvent.data, inputType: inputEvent.inputType });
    });
    editor.addEventListener("input", (event) => {
      const inputEvent = event as InputEvent;
      events.push({ type: event.type, data: inputEvent.data, inputType: inputEvent.inputType });
    });
    Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn().mockReturnValue(false) });

    const result = await insertOrCopy({
      text: "First line\nSecond line",
      replaceRange: { start: 4, end: 11 },
      target: editor
    });

    expect(result.mode).toBe("direct");
    expect(events).toEqual([
      { type: "beforeinput", data: "First line\nSecond line", inputType: "insertText" },
      { type: "input", data: "First line\nSecond line", inputType: "insertText" }
    ]);
    expect(document.activeElement).toBe(editor);
    editor.remove();
  });

  it("lets concrete rich editor adapters apply insertion through beforeinput", async () => {
    const editor = document.createElement("div");
    editor.className = "ProseMirror";
    editor.contentEditable = "true";
    editor.tabIndex = 0;
    editor.textContent = "Use ;;paper";
    document.body.append(editor);
    editor.focus();
    editor.addEventListener("beforeinput", (event) => {
      event.preventDefault();
      const inputEvent = event as InputEvent;
      const selection = document.getSelection();
      if (!selection?.rangeCount) return;
      const range = selection.getRangeAt(0);
      range.deleteContents();
      const node = document.createTextNode(inputEvent.data ?? "");
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
    });
    const execCommand = vi.fn().mockReturnValue(false);
    Object.defineProperty(document, "execCommand", { configurable: true, value: execCommand });

    const result = await insertOrCopy({
      text: "compiled prompt",
      replaceRange: { start: 4, end: 11 },
      target: editor
    });

    expect(result.mode).toBe("direct");
    expect(result.adapterId).toBe("prosemirror");
    expect(execCommand).not.toHaveBeenCalled();
    expect(editor.textContent).toBe("Use compiled prompt");
    editor.remove();
  });

  it.each(["", "ProseMirror"])("respects a canceled edit and restores selection in %s contenteditable", async (className) => {
    const editor = document.createElement("div");
    editor.className = className;
    editor.contentEditable = "true";
    editor.tabIndex = 0;
    editor.textContent = "Use ;;paper later";
    document.body.append(editor);
    editor.focus();
    const node = editor.firstChild!;
    const selection = document.getSelection()!;
    selection.setBaseAndExtent(node, 14, node, 8);
    const before = editor.innerHTML;
    const input = vi.fn();
    editor.addEventListener("beforeinput", (event) => event.preventDefault());
    editor.addEventListener("input", input);
    const execCommand = vi.fn().mockReturnValue(false);
    Object.defineProperty(document, "execCommand", { configurable: true, value: execCommand });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });

    const result = await insertOrCopy({
      text: "compiled prompt",
      replaceRange: { start: 4, end: 11 },
      target: editor
    });

    expect(result.mode).toBe("clipboard");
    expect(editor.innerHTML).toBe(before);
    expect(input).not.toHaveBeenCalled();
    expect(execCommand).not.toHaveBeenCalledWith("insertText", false, expect.anything());
    expect(writeText).toHaveBeenCalledOnce();
    expect(writeText).toHaveBeenCalledWith("compiled prompt");
    expect(selection.anchorNode).toBe(node);
    expect(selection.anchorOffset).toBe(14);
    expect(selection.focusNode).toBe(node);
    expect(selection.focusOffset).toBe(8);
    editor.remove();
  });

  it.each(["", "ProseMirror"])("does not duplicate host-owned edits or events in %s contenteditable", async (className) => {
    const editor = document.createElement("div");
    editor.className = className;
    editor.contentEditable = "true";
    editor.tabIndex = 0;
    editor.textContent = "Use ;;paper later";
    document.body.append(editor);
    editor.focus();
    const input = vi.fn();
    const beforeInput = vi.fn((event: Event) => {
      event.preventDefault();
      editor.textContent = "Use compiled prompt later";
      editor.dispatchEvent(new InputEvent("input", { bubbles: true, data: "compiled prompt", inputType: "insertText" }));
    });
    editor.addEventListener("beforeinput", beforeInput);
    editor.addEventListener("input", input);
    const execCommand = vi.fn().mockReturnValue(false);
    Object.defineProperty(document, "execCommand", { configurable: true, value: execCommand });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });

    const result = await insertOrCopy({
      text: "compiled prompt",
      replaceRange: { start: 4, end: 11 },
      target: editor
    });

    expect(result.mode).toBe("direct");
    expect(editor.textContent).toBe("Use compiled prompt later");
    expect(beforeInput).toHaveBeenCalledOnce();
    expect(input).toHaveBeenCalledOnce();
    expect(execCommand).not.toHaveBeenCalled();
    expect(writeText).not.toHaveBeenCalled();
    editor.remove();
  });

  it.each(["", "ProseMirror"])("preserves a different host edit after cancellation in %s contenteditable", async (className) => {
    const editor = document.createElement("div");
    editor.className = className;
    editor.contentEditable = "true";
    editor.tabIndex = 0;
    editor.textContent = "Use ;;paper later";
    document.body.append(editor);
    const hostText = "Different prefix compiled prompt later";
    const input = vi.fn();
    editor.addEventListener("beforeinput", (event) => {
      event.preventDefault();
      editor.textContent = hostText;
      editor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
    });
    editor.addEventListener("input", input);
    const execCommand = vi.fn().mockReturnValue(false);
    Object.defineProperty(document, "execCommand", { configurable: true, value: execCommand });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });

    const result = await insertOrCopy({
      text: "compiled prompt",
      replaceRange: { start: 4, end: 11 },
      target: editor
    });

    expect(result.mode).toBe("clipboard");
    expect(editor.textContent).toBe(hostText);
    expect(input).toHaveBeenCalledOnce();
    expect(execCommand).not.toHaveBeenCalledWith("insertText", false, expect.anything());
    expect(writeText).toHaveBeenCalledOnce();
    editor.remove();
  });

  it.each(["", "ProseMirror"])("verifies host-owned insertion at the preserved caret in %s contenteditable", async (className) => {
    const editor = document.createElement("div");
    editor.className = className;
    editor.contentEditable = "true";
    editor.tabIndex = 0;
    editor.textContent = "Use ;;paper later";
    document.body.append(editor);
    editor.focus();
    document.getSelection()!.setBaseAndExtent(editor.firstChild!, 11, editor.firstChild!, 11);
    editor.addEventListener("beforeinput", (event) => {
      event.preventDefault();
      const range = document.getSelection()!.getRangeAt(0);
      range.insertNode(document.createTextNode("compiled"));
    });
    const execCommand = vi.fn().mockReturnValue(false);
    Object.defineProperty(document, "execCommand", { configurable: true, value: execCommand });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });

    const result = await insertOrCopy({ text: "compiled", preserveCommand: true, target: editor });

    expect(result.mode).toBe("direct");
    expect(editor.textContent).toBe("Use ;;papercompiled later");
    expect(execCommand).not.toHaveBeenCalled();
    expect(writeText).not.toHaveBeenCalled();
    editor.remove();
  });

  it("restores a directional editor selection after legacy clipboard selection", async () => {
    const editor = document.createElement("div");
    editor.contentEditable = "true";
    editor.tabIndex = 0;
    editor.textContent = "Keep this selection";
    document.body.append(editor);
    editor.focus();
    const node = editor.firstChild!;
    const selection = document.getSelection()!;
    selection.setBaseAndExtent(node, 10, node, 2);
    vi.spyOn(HTMLTextAreaElement.prototype, "select").mockImplementation(() => selection.removeAllRanges());
    Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn().mockReturnValue(false) });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });

    await copyToClipboard("compiled prompt");

    expect(document.activeElement).toBe(editor);
    expect(selection.anchorNode).toBe(node);
    expect(selection.anchorOffset).toBe(10);
    expect(selection.focusNode).toBe(node);
    expect(selection.focusOffset).toBe(2);
    expect(writeText).toHaveBeenCalledOnce();
    editor.remove();
  });

  it("falls back to clipboard when a concrete rich editor adapter cannot verify insertion", async () => {
    const editor = document.createElement("div");
    editor.className = "ProseMirror";
    editor.contentEditable = "true";
    editor.tabIndex = 0;
    editor.textContent = "Use ;;paper";
    document.body.append(editor);
    const replaceChildren = vi.spyOn(editor, "replaceChildren");
    Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn().mockReturnValue(false) });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText }
    });

    const result = await insertOrCopy({
      text: "compiled prompt",
      replaceRange: { start: 4, end: 11 },
      target: editor
    });

    expect(result.mode).toBe("clipboard");
    expect(writeText).toHaveBeenCalledWith("compiled prompt");
    expect(replaceChildren).not.toHaveBeenCalled();
    expect(editor.textContent).toBe("Use ;;paper");
    editor.remove();
  });

  it("resolves specialized editor adapters before the generic contenteditable fallback", () => {
    const calls: string[] = [];
    const adapters = createEditorAdapters({
      textInput: () => ({ mode: "direct", ok: true, message: "text-input", adapterId: "text-input" }),
      richContentEditable: (_request, adapterId) => {
        calls.push(adapterId);
        return { mode: "direct", ok: true, message: adapterId, adapterId };
      },
      genericContentEditable: () => ({ mode: "direct", ok: true, message: "generic", adapterId: "generic-contenteditable" })
    });
    const codeMirror = document.createElement("div");
    codeMirror.className = "cm-content";
    codeMirror.contentEditable = "true";
    const generic = document.createElement("div");
    generic.contentEditable = "true";

    expect(resolveEditorAdapter(adapters, codeMirror, "example.com")?.id).toBe("codemirror");
    expect(resolveEditorAdapter(adapters, generic, "example.com")?.id).toBe("generic-contenteditable");
    expect(calls).toEqual([]);
  });

  it("copies both plain text and html line breaks when structured clipboard is available", async () => {
    class TestClipboardItem {
      constructor(public readonly items: Record<string, Blob>) {}
    }
    const write = vi.fn().mockResolvedValue(undefined);
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("ClipboardItem", TestClipboardItem);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { write, writeText }
    });

    await copyToClipboard("First line\r\n\r\nSecond <line>");

    expect(write).toHaveBeenCalledOnce();
    expect(writeText).not.toHaveBeenCalled();
    const item = write.mock.calls[0][0][0] as TestClipboardItem;
    await expect(readBlobText(item.items["text/plain"])).resolves.toBe("First line\r\n\r\nSecond <line>");
    await expect(readBlobText(item.items["text/html"])).resolves.toBe(
      '<meta charset="utf-8"><!--StartFragment--><p style="margin: 0; white-space: pre-wrap;">First line</p><p style="margin: 0; white-space: pre-wrap;">&nbsp;</p><p style="margin: 0; white-space: pre-wrap;">Second &lt;line&gt;</p><!--EndFragment-->'
    );
  });

  it("falls back to copy events with html blocks when structured clipboard is blocked", async () => {
    const write = vi.fn().mockRejectedValue(new Error("blocked"));
    const writeText = vi.fn().mockResolvedValue(undefined);
    const clipboardData = {
      values: new Map<string, string>(),
      setData(type: string, value: string) {
        this.values.set(type, value);
      }
    };
    const execCommand = vi.spyOn(document, "execCommand").mockImplementation((command) => {
      if (command !== "copy") return false;
      const event = new Event("copy", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", { value: clipboardData });
      document.dispatchEvent(event);
      return true;
    });
    class TestClipboardItem {
      constructor(public readonly items: Record<string, Blob>) {}
    }
    vi.stubGlobal("ClipboardItem", TestClipboardItem);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { write, writeText }
    });

    await copyToClipboard("First\n\nSecond");

    expect(write).toHaveBeenCalledOnce();
    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(writeText).not.toHaveBeenCalled();
    expect(clipboardData.values.get("text/plain")).toBe("First\r\n\r\nSecond");
    expect(clipboardData.values.get("text/html")).toBe(
      '<meta charset="utf-8"><!--StartFragment--><p style="margin: 0; white-space: pre-wrap;">First</p><p style="margin: 0; white-space: pre-wrap;">&nbsp;</p><p style="margin: 0; white-space: pre-wrap;">Second</p><!--EndFragment-->'
    );
  });

  it.each(["unavailable", "denied", "throwing legacy"])("reports %s clipboard failure without deleting the command", async (outcome) => {
    const field = document.createElement("textarea");
    field.value = "Use ;;paper later";
    document.body.append(field);
    field.focus();
    field.setSelectionRange(11, 11);
    const writeText = vi.fn().mockRejectedValue(new Error("Synthetic denial"));
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: outcome === "unavailable" ? undefined : { writeText } });
    const execCommand = vi.fn(() => {
      if (outcome === "throwing legacy") throw new Error("Synthetic legacy failure");
      return false;
    });
    Object.defineProperty(document, "execCommand", { configurable: true, value: execCommand });

    const result = await insertOrCopy({ text: "compiled", replaceRange: { start: 4, end: 11 }, target: field }, true);

    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/couldn't copy/i);
    expect(field.value).toBe("Use ;;paper later");
    expect(document.activeElement).toBe(field);
    expect(field.selectionStart).toBe(11);
    expect(execCommand).toHaveBeenCalledOnce();
    field.remove();
  });

  it("requires the legacy command to succeed even when its copy event was prepared", async () => {
    const data = { setData: vi.fn() };
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn(() => {
      const event = new Event("copy", { cancelable: true });
      Object.defineProperty(event, "clipboardData", { value: data });
      document.dispatchEvent(event);
      return false;
    }) });

    await expect(copyToClipboard("compiled")).resolves.toBe(false);
    expect(data.setData).toHaveBeenCalledTimes(2);
  });

  it("falls through a throwing legacy command to a successful plain write", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn(() => { throw new Error("Synthetic legacy failure"); }) });

    await expect(copyToClipboard("First\nSecond")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("First\r\nSecond");
  });

  it.each(["draft", "focus"])("does not clean up changed %s ownership after a pending successful copy", async (change) => {
    const field = document.createElement("textarea");
    field.value = "Use ;;paper later";
    document.body.append(field);
    field.focus();
    let finish: () => void = () => {};
    const writeText = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn().mockReturnValue(false) });
    const pending = insertOrCopy({ text: "compiled", replaceRange: { start: 4, end: 11 }, target: field }, true);
    const nextField = document.createElement("textarea");
    document.body.append(nextField);
    if (change === "draft") field.value = "A newer draft";
    else nextField.focus();
    finish();

    const result = await pending;

    expect(result.ok).toBe(true);
    expect(result.stale).toBe(true);
    expect(field.value).toBe(change === "draft" ? "A newer draft" : "Use ;;paper later");
    if (change === "focus") expect(document.activeElement).toBe(nextField);
    field.remove();
    nextField.remove();
  });
});

function readBlobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
  });
}
