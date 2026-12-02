import { afterEach, describe, expect, it, vi } from "vitest";
import { insertOrCopy } from "../content/insertion/insertionService";

const nativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
const classifications = ["password", "one-time-code"] as const;
function protect(field: HTMLInputElement, classification: typeof classifications[number]) {
  if (classification === "password") field.type = "password";
  else field.autocomplete = "one-time-code";
}
function observeProtectedAccess(field: HTMLInputElement) {
  const read = vi.fn(() => nativeValue.get!.call(field));
  Object.defineProperty(field, "value", { configurable: true, get: read, set: value => nativeValue.set!.call(field, value) });
  return { read, write: vi.spyOn(HTMLInputElement.prototype, "value", "set"), select: vi.spyOn(field, "setSelectionRange") };
}

describe("protected insertion transitions", () => {
  afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks(); });

  for (const classification of classifications) {
    it.each(["initial", "focus", "beforeinput", "cancelled-host-edit"] as const)(
      `stops ${classification} access at %s without fallback`, async boundary => {
        const field = document.createElement("input");
        field.value = "Use ;;paper later";
        const helper = document.createElement("button");
        document.body.append(field, helper);
        helper.focus();
        const clipboard = vi.mocked(navigator.clipboard.writeText);
        clipboard.mockClear();
        const input = vi.fn(), change = vi.fn(), proposal = vi.fn();
        field.addEventListener("input", input);
        field.addEventListener("change", change);
        let access: ReturnType<typeof observeProtectedAccess> | undefined;
        const transition = () => { protect(field, classification); access = observeProtectedAccess(field); };
        if (boundary === "initial") transition();
        if (boundary === "focus") field.addEventListener("focus", transition, { once: true });
        field.addEventListener("beforeinput", event => {
          proposal();
          if (boundary === "cancelled-host-edit") { event.preventDefault(); field.value = "Host-owned dummy value"; }
          if (boundary === "beforeinput" || boundary === "cancelled-host-edit") transition();
        });

        const result = await insertOrCopy({ text: "compiled", replaceRange: { start: 4, end: 11 }, target: field });

        expect(result.stale).toBe(true);
        expect(result.ok).toBe(false);
        expect(access).toBeDefined();
        expect(access!.read).not.toHaveBeenCalled();
        expect(access!.write).not.toHaveBeenCalled();
        expect(access!.select).not.toHaveBeenCalled();
        expect(input).not.toHaveBeenCalled();
        expect(change).not.toHaveBeenCalled();
        expect(clipboard).not.toHaveBeenCalled();
        expect(proposal).toHaveBeenCalledTimes(boundary === "initial" || boundary === "focus" ? 0 : 1);
        expect(nativeValue.get!.call(field)).toBe(boundary === "cancelled-host-edit" ? "Host-owned dummy value" : "Use ;;paper later");
      }
    );

    it(`does not reread or clear ${classification} after an eligible explicit copy resolves`, async () => {
      const field = document.createElement("input");
      field.value = "Use ;;paper later";
      document.body.append(field);
      field.focus();
      let finish!: () => void;
      const writeText = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
      const pending = insertOrCopy({ text: "compiled", replaceRange: { start: 4, end: 11 }, target: field }, true);
      protect(field, classification);
      const access = observeProtectedAccess(field);
      finish();
      const result = await pending;
      expect(result.ok).toBe(true);
      expect(result.stale).toBe(true);
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(writeText).toHaveBeenCalledWith("compiled");
      expect(access.read).not.toHaveBeenCalled();
      expect(access.write).not.toHaveBeenCalled();
      expect(access.select).not.toHaveBeenCalled();
      expect(nativeValue.get!.call(field)).toBe("Use ;;paper later");
    });
  }
});
