import { isEditableTextRange, serializeEditable } from "./serialize";

export type EditableElement = HTMLTextAreaElement | HTMLInputElement | HTMLElement;

export interface EditableSnapshot {
  text: string;
  selectionStart: number;
  selectionEnd: number;
  element: EditableElement;
}

const CREDENTIAL_AUTOCOMPLETE = new Set(["current-password", "new-password", "one-time-code"]);

export function isProtectedInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLInputElement)) return false;
  if (target.type === "password") return true;
  return target.autocomplete.toLowerCase().split(/\s+/).some((token) => CREDENTIAL_AUTOCOMPLETE.has(token));
}

export function isTextInput(element: Element | null): element is HTMLInputElement | HTMLTextAreaElement {
  if (!element) return false;
  if (element instanceof HTMLTextAreaElement) return true;
  if (!(element instanceof HTMLInputElement)) return false;
  const type = (element.type || "text").toLowerCase();
  return ["text", "search", "email", "url", "tel", "password"].includes(type);
}

export function isUnsupportedEmailInput(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement && target.type === "email";
}

export function isReadonlyTextInput(target: EventTarget | null): boolean {
  return target instanceof Element && isTextInput(target) && target.readOnly;
}

export function hasLostContentEditable(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && !isTextInput(target) && target.isContentEditable === false;
}

export function isEditableReplacement(target: EditableElement | null, start: number, end: number): boolean {
  if (!target || isTextInput(target)) return true;
  return !hasLostContentEditable(target) && isEditableTextRange(target, start, end);
}

export function isContentEditableElement(element: Element | null): element is HTMLElement {
  if (!(element instanceof HTMLElement)) return false;
  return Boolean(element.isContentEditable || element.contentEditable === "true" || element.closest("[contenteditable='true']"));
}

export function getDeepActiveElement(): Element | null {
  let active = document.activeElement;
  while (active instanceof HTMLElement && active.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

export function getActiveEditable(): EditableElement | null {
  const active = getDeepActiveElement();
  if (isProtectedInput(active) || isUnsupportedEmailInput(active)) return null;
  if (isTextInput(active)) return active;
  if (isContentEditableElement(active)) return (active.closest("[contenteditable='true']") as HTMLElement) || active;
  return null;
}

export function getEditableSnapshot(element: EditableElement): EditableSnapshot | null {
  if (isTextInput(element)) {
    return {
      text: element.value,
      selectionStart: element.selectionStart ?? element.value.length,
      selectionEnd: element.selectionEnd ?? element.value.length,
      element
    };
  }

  const selection = document.getSelection();
  if (!selection || selection.rangeCount === 0) {
    const { text } = serializeEditable(element);
    return { text, selectionStart: text.length, selectionEnd: text.length, element };
  }

  const range = selection.getRangeAt(0);
  if (!element.contains(range.startContainer)) return null;

  // Derive the text and the caret offset from one deterministic walk so they
  // share a length space, and so block boundaries appear as real newlines.
  // Range.toString() omits the newlines between block elements, so a trigger
  // typed at the start of a new paragraph looks glued to the previous
  // paragraph's last character and fails the plausible-start check. innerText
  // inserts block newlines but its CSS-dependent spacing never lines up with a
  // Range caret offset. serializeEditable gives both from the same rules, so
  // multi-block editors (ProseMirror, Lexical, Draft.js — ChatGPT, Claude,
  // Gemini) detect triggers at line and block starts.
  const start = serializeEditable(element, { node: range.startContainer, offset: range.startOffset });
  const selectionStart = start.offset ?? start.text.length;
  const selectionEnd = range.collapsed
    ? selectionStart
    : serializeEditable(element, { node: range.endContainer, offset: range.endOffset }).offset ?? selectionStart;
  return {
    text: start.text,
    selectionStart,
    selectionEnd,
    element
  };
}

export function caretRect(element: EditableElement): DOMRect {
  if (isTextInput(element)) return element.getBoundingClientRect();
  const selection = document.getSelection();
  if (selection?.rangeCount) {
    const range = selection.getRangeAt(0).cloneRange();
    range.collapse(true);
    const rect = range.getBoundingClientRect();
    if (rect.width || rect.height) return rect;
  }
  return element.getBoundingClientRect();
}
