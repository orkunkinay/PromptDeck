import { getActiveEditable, getDeepActiveElement, hasLostContentEditable, isEditableReplacement, isProtectedInput, isReadonlyTextInput, isUnsupportedEmailInput, isTextInput, type EditableElement } from "./editable";
import { domPointForOffset, isEditableDomRange, serializeEditable } from "./serialize";
import { createEditorAdapters, resolveEditorAdapter } from "../adapters/siteAdapter";

export interface InsertionRequest {
  text: string;
  replaceRange?: { start: number; end: number };
  preserveCommand?: boolean;
  target?: EditableElement;
}

export interface InsertionResult {
  mode: "direct" | "clipboard";
  ok: boolean;
  message: string;
  adapterId?: string;
  stale?: boolean;
  constraint?: "single-line";
}

function createTextInputEvent(type: "beforeinput" | "input", text: string, inputType = "insertText"): InputEvent {
  return new InputEvent(type, {
    bubbles: true,
    cancelable: type === "beforeinput",
    data: text,
    inputType
  });
}

function dispatchBeforeInputEvent(element: Element, text: string, inputType = "insertText"): boolean {
  return element.dispatchEvent(createTextInputEvent("beforeinput", text, inputType));
}

const insertionInputEvents = new WeakSet<Event>();

export function isInsertionInputEvent(event: Event): boolean {
  return insertionInputEvents.has(event);
}

function dispatchInputEvents(element: Element, text = "", inputType = "insertText"): void {
  const event = createTextInputEvent("input", text, inputType);
  insertionInputEvents.add(event);
  try {
    element.dispatchEvent(event);
  } finally {
    insertionInputEvents.delete(event);
  }
  element.dispatchEvent(new Event("change", { bubbles: true }));
}

function focusEditable(element: HTMLElement | HTMLInputElement | HTMLTextAreaElement): void {
  try {
    element.focus({ preventScroll: true });
  } catch {
    element.focus();
  }
}

function nodesForPlainText(text: string): Node[] {
  if (!text) return [];
  const parts = text.split("\n");
  const nodes: Node[] = [];
  parts.forEach((part, index) => {
    if (part) nodes.push(document.createTextNode(part));
    if (index < parts.length - 1) nodes.push(document.createElement("br"));
  });
  return nodes;
}

function moveSelectionAfter(node: Node, selection: Selection | null): void {
  if (!selection) return;
  const range = document.createRange();
  range.setStartAfter(node);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

function selectTextOffsets(element: HTMLElement, start: number, end: number): boolean {
  const selection = document.getSelection();
  if (!selection) return false;
  const startBoundary = domPointForOffset(element, start, "forward");
  const endBoundary = start === end ? startBoundary : domPointForOffset(element, end);

  const range = document.createRange();
  range.setStart(startBoundary.node, startBoundary.offset);
  range.setEnd(endBoundary.node, endBoundary.offset);
  selection.removeAllRanges();
  selection.addRange(range);
  return true;
}

function readEditableText(element: HTMLElement): string {
  // Same deterministic serialization the trigger detector uses, so the
  // replaceRange offsets it produced map to the range removed here.
  return serializeEditable(element).text;
}

function readElementText(element: EditableElement): string {
  return isTextInput(element) ? element.value : readEditableText(element);
}

function normalizeEditorText(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

function expectedTextFromRequest(beforeText: string, request: InsertionRequest): string | null {
  if (request.preserveCommand) return null;
  if (!request.replaceRange) return null;
  return `${beforeText.slice(0, request.replaceRange.start)}${request.text}${beforeText.slice(request.replaceRange.end)}`;
}

function didApplyRequest(element: EditableElement, beforeText: string, request: InsertionRequest): boolean {
  const afterText = readElementText(element);
  const normalizedBefore = normalizeEditorText(beforeText);
  const normalizedAfter = normalizeEditorText(afterText);
  const expected = expectedTextFromRequest(normalizedBefore, request);
  if (expected !== null) {
    if (normalizedAfter === expected) return true;
    const replacedText = normalizeEditorText(beforeText.slice(request.replaceRange!.start, request.replaceRange!.end));
    const insertedText = normalizeEditorText(request.text);
    const insertedMatches = insertedText ? normalizedAfter.includes(insertedText) : normalizedAfter !== normalizedBefore;
    const replacedTextRemoved = replacedText ? !normalizedAfter.includes(replacedText) : true;
    return normalizedAfter !== normalizedBefore && insertedMatches && replacedTextRemoved;
  }
  if (request.text && normalizedAfter.includes(normalizeEditorText(request.text)) && normalizedAfter !== normalizedBefore) return true;
  return !request.text && normalizedAfter !== normalizedBefore;
}

function directResult(ok: boolean, adapterId: string, message: string): InsertionResult {
  return { mode: "direct", ok, message, adapterId };
}

function isInsertionDebugEnabled(): boolean {
  try {
    return localStorage.getItem("promptdeck:debugInsertion") === "true";
  } catch {
    return false;
  }
}

function debugInsertion(adapterId: string, result: InsertionResult): void {
  if (!isInsertionDebugEnabled()) return;
  console.debug("[PromptDeck] insertion", { adapterId, ok: result.ok, mode: result.mode, message: result.message });
}

function insertTextThroughEditorApi(element: HTMLElement, request: InsertionRequest, beforeText: string, adapterId: string): boolean {
  if (typeof document.execCommand !== "function") return false;
  try {
    const accepted = document.execCommand("insertText", false, request.text);
    if (!accepted) return false;
    focusEditable(element);
    dispatchInputEvents(element, request.text);
    return didApplyRequest(element, beforeText, request);
  } catch {
    if (isInsertionDebugEnabled()) {
      console.debug("[PromptDeck] insertion execCommand failed", { adapterId });
    }
    return false;
  }
}

function setTextInputValue(element: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  if (setter) setter.call(element, value);
  else element.value = value;
}

function protectedInputResult(): InsertionResult {
  return { ...directResult(false, "text-input", "Target is protected"), stale: true };
}

function insertIntoTextInput(request: InsertionRequest): InsertionResult {
  if (isProtectedInput(request.target ?? null)) return protectedInputResult();
  if (!request.target || !isTextInput(request.target)) return directResult(false, "text-input", "No text input target");
  const element = request.target;
  if (isUnsupportedEmailInput(element)) return { ...directResult(false, "text-input", "Target does not support text selection"), stale: true };
  if (isReadonlyTextInput(element)) return { ...directResult(false, "text-input", "Target is readonly"), stale: true };
  if (element instanceof HTMLInputElement && /[\r\n]/.test(request.text)) {
    return { ...directResult(false, "text-input", "Use a multiline editor"), constraint: "single-line" };
  }
  focusEditable(element);
  if (isProtectedInput(element)) return protectedInputResult();
  if (isUnsupportedEmailInput(element)) return { ...directResult(false, "text-input", "Target does not support text selection"), stale: true };
  const beforeText = element.value;
  const start = request.preserveCommand ? element.selectionStart ?? element.value.length : request.replaceRange?.start ?? element.selectionStart ?? element.value.length;
  const end = request.preserveCommand ? element.selectionEnd ?? element.value.length : request.replaceRange?.end ?? element.selectionEnd ?? element.value.length;
  const before = element.value.slice(0, start);
  const after = element.value.slice(end);
  const spacer = request.preserveCommand && before && !/\s$/.test(before) ? " " : "";
  const nextValue = `${before}${spacer}${request.text}${after}`;
  const accepted = dispatchBeforeInputEvent(element, request.text);
  if (isProtectedInput(element)) return protectedInputResult();
  if (isUnsupportedEmailInput(element)) return { ...directResult(false, "text-input", "Target does not support text selection"), stale: true };
  if (isReadonlyTextInput(element)) return { ...directResult(false, "text-input", "Target is readonly"), stale: true };
  if (!accepted) {
    const applied = element.value !== beforeText && normalizeEditorText(element.value) === normalizeEditorText(nextValue);
    return directResult(applied, "text-input", applied ? "Inserted" : "Editor declined insertion");
  }
  setTextInputValue(element, nextValue);
  const caret = before.length + spacer.length + request.text.length;
  element.setSelectionRange(caret, caret);
  dispatchInputEvents(element, request.text);
  if (isProtectedInput(element)) return protectedInputResult();
  return directResult(didApplyRequest(element, beforeText, request) || element.value === nextValue, "text-input", "Inserted");
}

function selectRangeForRequest(element: HTMLElement, request: InsertionRequest): boolean {
  if (!request.preserveCommand && request.replaceRange) {
    return selectTextOffsets(element, request.replaceRange.start, request.replaceRange.end);
  }
  return true;
}

function getSelectionRangeInside(element: HTMLElement): Range | null {
  const selection = document.getSelection();
  if (!selection) return null;
  if (!selection.rangeCount) {
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(false);
    selection.addRange(range);
    return range;
  }
  const range = selection.getRangeAt(0);
  if (!element.contains(range.startContainer)) return null;
  return range;
}

function captureEditorSelection(element: HTMLElement) {
  const selection = document.getSelection();
  if (!selection?.anchorNode || !selection.focusNode) return null;
  if (!element.contains(selection.anchorNode) || !element.contains(selection.focusNode)) return null;
  return {
    anchorNode: selection.anchorNode,
    anchorOffset: selection.anchorOffset,
    focusNode: selection.focusNode,
    focusOffset: selection.focusOffset
  };
}

function sameEditorSelection(left: ReturnType<typeof captureEditorSelection>, right: ReturnType<typeof captureEditorSelection>): boolean {
  return Boolean(left && right && left.anchorNode === right.anchorNode && left.anchorOffset === right.anchorOffset &&
    left.focusNode === right.focusNode && left.focusOffset === right.focusOffset);
}

function lostRequestAuthority(element: HTMLElement, request: InsertionRequest): boolean {
  if (hasLostContentEditable(element)) return true;
  if (!request.preserveCommand && request.replaceRange) {
    return !isEditableReplacement(element, request.replaceRange.start, request.replaceRange.end);
  }
  const selection = document.getSelection();
  if (!selection?.rangeCount) return false;
  const range = selection.getRangeAt(0);
  if (!element.contains(range.startContainer) || !element.contains(range.endContainer)) return false;
  return !isEditableDomRange(element, range);
}

function noneditableResult(adapterId: string): InsertionResult {
  return { ...directResult(false, adapterId, "Target is no longer editable"), stale: true };
}

function restoreEditorSelection(element: HTMLElement, previous: ReturnType<typeof captureEditorSelection>): void {
  if (!previous || !element.contains(previous.anchorNode) || !element.contains(previous.focusNode)) return;
  try {
    document.getSelection()?.setBaseAndExtent(previous.anchorNode, previous.anchorOffset, previous.focusNode, previous.focusOffset);
  } catch {
    // The host may have removed or shortened the original selection during beforeinput.
  }
}

function expectedContentEditableText(element: HTMLElement, beforeText: string, request: InsertionRequest): string | null {
  const expected = expectedTextFromRequest(beforeText, request);
  if (expected !== null) return normalizeEditorText(expected);
  const selection = document.getSelection();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (!element.contains(range.startContainer) || !element.contains(range.endContainer)) return null;
  const start = serializeEditable(element, { node: range.startContainer, offset: range.startOffset }).offset;
  const end = serializeEditable(element, { node: range.endContainer, offset: range.endOffset }).offset;
  if (start === null || end === null) return null;
  return normalizeEditorText(beforeText.slice(0, start) + request.text + beforeText.slice(end));
}

function insertIntoRichContentEditable(request: InsertionRequest, adapterId: string): InsertionResult {
  if (!(request.target instanceof HTMLElement)) return directResult(false, adapterId, "No contenteditable target");
  const element = request.target;
  focusEditable(element);
  if (lostRequestAuthority(element, request)) return noneditableResult(adapterId);
  const beforeText = readEditableText(element);
  const previousSelection = captureEditorSelection(element);
  const selectedRequestedRange = selectRangeForRequest(element, request);
  const preparedSelection = captureEditorSelection(element);
  const expected = expectedContentEditableText(element, beforeText, request);
  const accepted = dispatchBeforeInputEvent(element, request.text);
  if (lostRequestAuthority(element, request)) {
    if (sameEditorSelection(captureEditorSelection(element), preparedSelection)) restoreEditorSelection(element, previousSelection);
    return noneditableResult(adapterId);
  }
  const applied = accepted
    ? didApplyRequest(element, beforeText, request)
    : expected !== null && expected !== normalizeEditorText(beforeText) && normalizeEditorText(readEditableText(element)) === expected;
  if (applied) {
    return directResult(true, adapterId, "Inserted");
  }
  if (!accepted) {
    if (sameEditorSelection(captureEditorSelection(element), preparedSelection)) restoreEditorSelection(element, previousSelection);
    return directResult(false, adapterId, "Editor declined insertion");
  }
  if (selectedRequestedRange && insertTextThroughEditorApi(element, request, beforeText, adapterId)) {
    return directResult(true, adapterId, "Inserted");
  }
  return directResult(false, adapterId, "Direct insertion failed");
}

function insertIntoGenericContentEditable(request: InsertionRequest): InsertionResult {
  if (!(request.target instanceof HTMLElement)) return directResult(false, "generic-contenteditable", "No contenteditable target");
  const element = request.target;
  focusEditable(element);
  if (lostRequestAuthority(element, request)) return noneditableResult("generic-contenteditable");
  const beforeText = readEditableText(element);
  const previousSelection = captureEditorSelection(element);
  const selectedRequestedRange = selectRangeForRequest(element, request);
  const preparedSelection = captureEditorSelection(element);
  const expected = expectedContentEditableText(element, beforeText, request);
  const accepted = dispatchBeforeInputEvent(element, request.text);
  if (lostRequestAuthority(element, request)) {
    if (sameEditorSelection(captureEditorSelection(element), preparedSelection)) restoreEditorSelection(element, previousSelection);
    return noneditableResult("generic-contenteditable");
  }
  const applied = accepted
    ? didApplyRequest(element, beforeText, request)
    : expected !== null && expected !== normalizeEditorText(beforeText) && normalizeEditorText(readEditableText(element)) === expected;
  if (applied) {
    return directResult(true, "generic-contenteditable", "Inserted");
  }
  if (!accepted) {
    if (sameEditorSelection(captureEditorSelection(element), preparedSelection)) restoreEditorSelection(element, previousSelection);
    return directResult(false, "generic-contenteditable", "Editor declined insertion");
  }
  if (selectedRequestedRange && insertTextThroughEditorApi(element, request, beforeText, "generic-contenteditable")) {
    return directResult(true, "generic-contenteditable", "Inserted");
  }
  const selection = document.getSelection();
  const range = getSelectionRangeInside(element);
  if (!selection || !range) return directResult(false, "generic-contenteditable", "Direct insertion failed");

  range.deleteContents();
  const nodes = nodesForPlainText(request.text);
  if (nodes.length) {
    const fragment = document.createDocumentFragment();
    nodes.forEach((node) => fragment.append(node));
    range.insertNode(fragment);
    moveSelectionAfter(nodes[nodes.length - 1], selection);
  }
  focusEditable(element);
  dispatchInputEvents(element, request.text);
  return directResult(didApplyRequest(element, beforeText, request), "generic-contenteditable", "Inserted");
}

const editorAdapters = createEditorAdapters({
  textInput: insertIntoTextInput,
  richContentEditable: insertIntoRichContentEditable,
  genericContentEditable: insertIntoGenericContentEditable
});

async function tryDirectInsertion(request: InsertionRequest): Promise<InsertionResult> {
  if (isUnsupportedEmailInput(request.target ?? getDeepActiveElement())) return { ...directResult(false, "text-input", "Target does not support text selection"), stale: true };
  const element: EditableElement | null = request.target ?? getActiveEditable();
  try {
    if (isProtectedInput(element)) return protectedInputResult();
    if (!element) return directResult(false, "none", "No active editable");
    if (!isTextInput(element) && lostRequestAuthority(element, request)) return noneditableResult("contenteditable");
    const adapter = resolveEditorAdapter(editorAdapters, element);
    if (!adapter) return directResult(false, "none", "No matching editor adapter");
    const result = await adapter.insert({ ...request, target: element });
    debugInsertion(adapter.id, result);
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Direct insertion failed";
    const result = directResult(false, "unknown", message);
    debugInsertion("unknown", result);
    return result;
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function plainTextToClipboardHtml(text: string): string {
  const lines = text.split("\n");
  const body = lines
    .map((line) => `<p style="margin: 0; white-space: pre-wrap;">${line ? escapeHtml(line) : "&nbsp;"}</p>`)
    .join("");
  return `<meta charset="utf-8"><!--StartFragment-->${body}<!--EndFragment-->`;
}

function copyWithClipboardEvent(text: string, html: string): boolean {
  if (typeof document.execCommand !== "function") return false;
  const active = getDeepActiveElement();
  const previousSelection = active instanceof HTMLElement ? captureEditorSelection(active) : null;
  let eventDataFailed = false;
  const textarea = document.createElement("textarea");
  const onCopy = (event: ClipboardEvent): void => {
    if (!event.clipboardData) return;
    try {
      event.clipboardData.setData("text/plain", text);
      event.clipboardData.setData("text/html", html);
      event.preventDefault();
    } catch {
      event.preventDefault();
      eventDataFailed = true;
    }
  };

  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.setAttribute("readonly", "true");
  document.body.append(textarea);
  textarea.select();
  document.addEventListener("copy", onCopy, true);
  try {
    return document.execCommand("copy") && !eventDataFailed;
  } finally {
    document.removeEventListener("copy", onCopy, true);
    textarea.remove();
    if (active instanceof HTMLElement && active.isConnected) {
      focusEditable(active);
      restoreEditorSelection(active, previousSelection);
    }
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  const normalizedText = text.replace(/\r\n?/g, "\n");
  const clipboardPlainText = normalizedText.replace(/\n/g, "\r\n");
  const html = plainTextToClipboardHtml(normalizedText);
  try {
    if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/plain": new Blob([clipboardPlainText], { type: "text/plain" }),
          "text/html": new Blob([html], { type: "text/html" })
        })
      ]);
      return true;
    }
  } catch {
    // Continue through the supported fallback methods.
  }

  try {
    if (copyWithClipboardEvent(clipboardPlainText, html)) return true;
  } catch {
    // A blocked legacy command can still permit the plain clipboard API.
  }

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(clipboardPlainText);
      return true;
    }
  } catch {
    // No clipboard method succeeded.
  }
  return false;
}

export async function insertOrCopy(request: InsertionRequest, preferClipboard = false, isCurrent?: () => boolean): Promise<InsertionResult> {
  const modifier = navigator.platform.toLowerCase().includes("mac") ? "Cmd+V" : "Ctrl+V";
  if (!preferClipboard) {
    const inserted = await tryDirectInsertion(request);
    if (inserted.ok || inserted.stale || inserted.constraint) return inserted;
  }

  const target = request.target ?? getActiveEditable();
  if (isProtectedInput(target) || isProtectedInput(getDeepActiveElement())) return protectedInputResult();
  const beforeCopy = target ? readElementText(target) : null;
  const focusBeforeCopy = getDeepActiveElement();
  const copied = await copyToClipboard(request.text);
  const stale = isProtectedInput(target) || isProtectedInput(getDeepActiveElement()) ||
    isCurrent?.() === false || getDeepActiveElement() !== focusBeforeCopy ||
    Boolean(target && (!target.isConnected || readElementText(target) !== beforeCopy));
  if (copied && !stale && preferClipboard && request.replaceRange && !request.preserveCommand) {
    await tryDirectInsertion({ ...request, text: "" });
  }
  return { mode: "clipboard", ok: copied, stale, message: copied ? `Copied — press ${modifier}` : "Couldn't copy. Try again." };
}
