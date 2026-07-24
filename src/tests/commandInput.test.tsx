import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PromptEditor } from "../options/PromptEditor";
import type { Prompt } from "../shared/models/prompt";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function prompt(): Prompt {
  const now = "2026-01-01T00:00:00.000Z";
  return {
    id: "paper-reading",
    title: "Paper reading",
    command: "/paper-reading",
    aliases: [],
    tags: [],
    description: "",
    body: "content",
    defaultVersionId: "v1",
    versions: [
      {
        id: "v1",
        promptId: "paper-reading",
        label: "Original",
        content: "content",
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

describe("PromptEditor command field", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function setInputValue(input: HTMLInputElement, value: string) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  it("shows a fixed, non-editable / prefix separate from the editable input value", () => {
    act(() => {
      root.render(<PromptEditor prompt={prompt()} status="" onSave={async () => {}} onDelete={async () => {}} />);
    });

    const input = container.querySelector<HTMLInputElement>("[aria-label='Command']")!;
    expect(input.value).toBe("paper-reading");

    const wrapper = input.closest("div")!;
    expect(wrapper.textContent?.startsWith("/")).toBe(true);
    expect(wrapper.querySelector("[aria-hidden='true']")?.textContent).toBe("/");
  });

  it("strips spaces and invalid characters as the user types, and never lets the slug start with - or _", () => {
    act(() => {
      root.render(<PromptEditor prompt={prompt()} status="" onSave={async () => {}} onDelete={async () => {}} />);
    });

    const input = container.querySelector<HTMLInputElement>("[aria-label='Command']")!;

    act(() => setInputValue(input, "my new command!!"));
    expect(input.value).toBe("mynewcommand");

    act(() => setInputValue(input, "--leading"));
    expect(input.value).toBe("leading");

    act(() => setInputValue(input, "valid_slug-123"));
    expect(input.value).toBe("valid_slug-123");
  });

  it("disables Save and shows an inline error when the command slug is emptied", () => {
    act(() => {
      root.render(<PromptEditor prompt={prompt()} status="" onSave={async () => {}} onDelete={async () => {}} />);
    });

    const input = container.querySelector<HTMLInputElement>("[aria-label='Command']")!;
    act(() => setInputValue(input, ""));

    const saveButton = Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.includes("Save"))!;
    expect(saveButton.disabled).toBe(true);
    expect(container.textContent).toContain("Enter a command name after the /.");
  });
});

describe("PromptEditor aliases field", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function setInputValue(input: HTMLInputElement, value: string) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  it("keeps a trailing comma while typing instead of erasing it on re-render", () => {
    act(() => {
      root.render(<PromptEditor prompt={prompt()} status="" onSave={async () => {}} onDelete={async () => {}} />);
    });

    const input = container.querySelector<HTMLInputElement>("[aria-label='Aliases']")!;

    act(() => setInputValue(input, "/paper,"));
    expect(input.value).toBe("/paper,");

    act(() => setInputValue(input, "/paper,/read-paper"));
    expect(input.value).toBe("/paper,/read-paper");
  });

  it("parses comma-separated aliases into a trimmed array as the user types", () => {
    act(() => {
      root.render(<PromptEditor prompt={prompt()} status="" onSave={async () => {}} onDelete={async () => {}} />);
    });

    const input = container.querySelector<HTMLInputElement>("[aria-label='Aliases']")!;
    act(() => setInputValue(input, "/paper,/read-paper, /third"));

    expect(input.value).toBe("/paper,/read-paper, /third");
  });

  it("accepts aliases that follow the command slug grammar, with or without a leading /", () => {
    act(() => {
      root.render(<PromptEditor prompt={prompt()} status="" onSave={async () => {}} onDelete={async () => {}} />);
    });

    const input = container.querySelector<HTMLInputElement>("[aria-label='Aliases']")!;
    act(() => setInputValue(input, "/chapter-summary, h5h5, h5h5h5"));

    const saveButton = Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.includes("Save"))!;
    expect(saveButton.disabled).toBe(false);
    expect(input.getAttribute("aria-invalid")).toBe("false");
  });

  it("disables Save and shows an inline error when an alias doesn't match the slug grammar", () => {
    act(() => {
      root.render(<PromptEditor prompt={prompt()} status="" onSave={async () => {}} onDelete={async () => {}} />);
    });

    const input = container.querySelector<HTMLInputElement>("[aria-label='Aliases']")!;
    act(() => setInputValue(input, "/paper, read paper!"));

    const saveButton = Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.includes("Save"))!;
    expect(saveButton.disabled).toBe(true);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(container.textContent).toContain(`"read paper!" isn't a valid alias`);
  });
});
