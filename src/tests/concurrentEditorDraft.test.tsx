import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VersionRail } from "../options/VersionRail";
import { PromptEditor } from "../options/PromptEditor";
import { createPromptFromCommand } from "../shared/storage/promptRepository";
import type { Prompt } from "../shared/models/prompt";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("concurrent editor draft ownership", () => {
  let root: Root;
  let container: HTMLDivElement;
  const base = createPromptFromCommand("/concurrent");
  const input = (name: string) => container.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[aria-label='${name}']`)!;
  const button = (name: string) => Array.from(container.querySelectorAll("button")).find((item) => item.textContent?.trim() === name)!;
  const change = async (name: string, value: string) => {
    await act(async () => {
      const field = input(name);
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  beforeEach(() => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(async () => { await act(async () => root.unmount()); container.remove(); });

  it("keeps dirty fields and reads the latest saved record only on explicit discard", async () => {
    const remote = { ...base, title: "Remote" };
    const latest = { ...remote, title: "Newer remote" };
    const onSave = vi.fn();
    const read = vi.fn().mockResolvedValue(latest);
    const render = async (persisted: Prompt) => { await act(async () => { root.render(<PromptEditor prompt={persisted} persistedPrompt={persisted} status="" onSave={onSave} onDelete={vi.fn()} onReadLatest={read} />); }); };
    await render(base);
    await change("Prompt title", "Local title");
    await change("Prompt content", "Local body");
    await change("Changelog", "Local note");
    await render(remote);
    expect(input("Prompt title").value).toBe("Local title");
    expect(input("Prompt content").value).toBe("Local body");
    expect(input("Changelog").value).toBe("Local note");
    expect(container.querySelector("[role='alert']")?.textContent).toContain("saved elsewhere");
    expect(button("Save").disabled).toBe(true);
    expect(read).not.toHaveBeenCalled();
    await act(async () => { button("Discard draft and load saved").click(); });
    expect(read).toHaveBeenCalledWith(base.id);
    expect(input("Prompt title").value).toBe("Newer remote");
    expect(container.querySelector("[role='alert']")).toBeNull();
  });

  it("retains post-submit input and uses acknowledged version lineage on the next Save", async () => {
    let resolve!: (saved: Prompt) => void;
    const acknowledged = { ...base, title: "Submitted", defaultVersionId: "v2", versions: [...base.versions, { ...base.versions[0], id: "v2", content: "Submitted body" }] };
    const onSave = vi.fn().mockImplementationOnce(() => new Promise<Prompt>((done) => { resolve = done; })).mockResolvedValue(undefined);
    const render = async (persisted: Prompt) => { await act(async () => { root.render(<PromptEditor prompt={persisted} persistedPrompt={persisted} status="" onSave={onSave} onDelete={vi.fn()} />); }); };
    await render(base);
    await change("Prompt title", "Submitted");
    await change("Prompt content", "Submitted body");
    await act(async () => { button("Save").click(); });
    await change("Prompt title", "Later title");
    await change("Prompt content", "Later body");
    await render(acknowledged);
    await act(async () => { resolve(acknowledged); });
    expect(input("Prompt title").value).toBe("Later title");
    expect(input("Prompt content").value).toBe("Later body");
    expect(container.querySelector("[role='alert']")).toBeNull();
    await act(async () => { button("Save").click(); });
    const [payload, content, , , expected] = onSave.mock.calls[1];
    expect(payload.versions).toEqual(acknowledged.versions);
    expect(payload.defaultVersionId).toBe("v2");
    expect(content).toBe("Later body");
    expect(expected).toEqual(acknowledged);
  });

  it("keeps unrelated local fields when a rail label proposal arrives", async () => {
    const onSave = vi.fn();
    await act(async () => { root.render(<PromptEditor prompt={base} persistedPrompt={base} status="" onSave={onSave} onDelete={vi.fn()} />); });
    await change("Prompt title", "Local title");
    await change("Prompt content", "Local body");
    const proposed = { ...base, versions: base.versions.map((v) => ({ ...v, label: "Rail label" })) };
    await act(async () => { root.render(<PromptEditor prompt={proposed} persistedPrompt={base} railProposal={{ prompt: proposed, replaceContent: false }} status="" onSave={onSave} onDelete={vi.fn()} />); });
    expect(input("Prompt title").value).toBe("Local title");
    expect(input("Prompt content").value).toBe("Local body");
    expect(container.querySelector("[role='alert']")).toBeNull();
    await act(async () => { button("Save").click(); });
    expect(onSave.mock.calls[0][0].versions[0].label).toBe("Rail label");
    expect(onSave.mock.calls[0][4]).toEqual(base);
  });
  it("distinguishes deleting the current default and disables rail mutation while saving", async () => {
    const item = { ...base, versions: [...base.versions, { ...base.versions[0], id: "v2", content: "Other body" }] };
    const proposal = vi.fn();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    await act(async () => { root.render(<VersionRail prompt={item} onDraftChange={proposal} />); });
    await act(async () => { container.querySelector<HTMLButtonElement>("[aria-label='Delete v2']")!.click(); });
    expect(proposal.mock.calls[0][1]).toBe(false);
    await act(async () => { container.querySelector<HTMLButtonElement>("[aria-label='Delete v1']")!.click(); });
    expect(proposal.mock.calls[1][1]).toBe(true);
    expect(proposal.mock.calls[1][0].defaultVersionId).toBe("v2");
    await act(async () => { root.render(<VersionRail prompt={item} onDraftChange={proposal} saving />); });
    expect(input("v1 label").disabled).toBe(true);
    for (const control of container.querySelectorAll<HTMLButtonElement>("button")) expect(control.disabled).toBe(true);
    confirm.mockRestore();
  });

});
