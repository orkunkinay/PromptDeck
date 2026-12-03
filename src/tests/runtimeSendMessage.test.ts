import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultSettings } from "../shared/settings/defaultSettings";
import { createPromptFromCommand } from "../shared/storage/promptRepository";
import { sendRuntimeMessage } from "../shared/runtime/sendMessage";

describe("sendRuntimeMessage", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function installRuntimeMock(
    sendMessage: (message: unknown, callback: (response?: unknown) => void) => void,
    getLastError: () => chrome.runtime.LastError | undefined
  ): void {
    vi.stubGlobal("chrome", {
      runtime: {
        sendMessage: vi.fn(sendMessage),
        get lastError() {
          return getLastError();
        }
      }
    });
  }

  it("retries one transient runtime error and returns the second response", async () => {
    vi.useFakeTimers();
    let lastError: chrome.runtime.LastError | undefined;

    installRuntimeMock(
      (_message, callback) => {
        if (vi.mocked(chrome.runtime.sendMessage).mock.calls.length === 1) {
          lastError = { message: "The message port closed before a response was received." };
          callback();
          lastError = undefined;
          return;
        }
        callback({ ok: true, data: "loaded" });
      },
      () => lastError
    );

    const result = sendRuntimeMessage<string>({ type: "PROMPTS_LIST" });
    await vi.advanceTimersByTimeAsync(50);

    await expect(result).resolves.toBe("loaded");
    expect(chrome.runtime.sendMessage).toHaveBeenCalledTimes(2);
  });

  it("retries a transient runtime error once and propagates the retry failure", async () => {
    vi.useFakeTimers();
    let lastError: chrome.runtime.LastError | undefined;

    installRuntimeMock(
      (_message, callback) => {
        lastError = { message: "Could not establish connection. Receiving end does not exist." };
        callback();
        lastError = undefined;
      },
      () => lastError
    );

    const result = sendRuntimeMessage<string>({ type: "PROMPTS_LIST" });
    const assertion = expect(result).rejects.toThrow("Could not establish connection. Receiving end does not exist.");
    await vi.advanceTimersByTimeAsync(50);

    await assertion;
    expect(chrome.runtime.sendMessage).toHaveBeenCalledTimes(2);
  });

  it("does not retry handler errors returned by the background", async () => {
    installRuntimeMock((_message, callback) => callback({ ok: false, error: "Prompt was not found." }), () => undefined);

    await expect(sendRuntimeMessage<string>({ type: "PROMPTS_LIST" })).rejects.toThrow("Prompt was not found.");
    expect(chrome.runtime.sendMessage).toHaveBeenCalledTimes(1);
  });

  it("does not replay a guarded replacement after an uncertain transport failure", async () => {
    installRuntimeMock(
      (_message, callback) => callback(),
      () => ({ message: "The message port closed before a response was received." })
    );

    await expect(sendRuntimeMessage<void>({ type: "PROMPTS_REPLACE_ALL", prompts: [], expectedPrompts: [] })).rejects.toThrow(
      "The message port closed"
    );
    expect(chrome.runtime.sendMessage).toHaveBeenCalledTimes(1);
  });
  it("does not replay a guarded editor save after an uncertain transport failure", async () => {
    installRuntimeMock((_message, callback) => callback(), () => ({ message: "The message port closed before a response was received." }));
    const prompt = createPromptFromCommand("/guarded");
    await expect(sendRuntimeMessage({ type: "PROMPTS_SAVE", prompt, expectedPrompt: prompt })).rejects.toThrow("Save could not be confirmed");
    expect(chrome.runtime.sendMessage).toHaveBeenCalledTimes(1);
  });

  it("does not replay first creation after an uncertain transport failure", async () => {
    installRuntimeMock((_message, callback) => callback(), () => ({ message: "The message port closed before a response was received." }));
    const prompt = createPromptFromCommand("/first-save");
    await expect(sendRuntimeMessage({ type: "PROMPTS_SAVE", prompt, expectedPrompt: null })).rejects.toThrow("Save could not be confirmed");
    expect(chrome.runtime.sendMessage).toHaveBeenCalledTimes(1);
  });

  it("treats a missing first-creation response as unconfirmed without replay", async () => {
    installRuntimeMock((_message, callback) => callback(), () => undefined);
    const prompt = createPromptFromCommand("/first-save");
    await expect(sendRuntimeMessage({ type: "PROMPTS_SAVE", prompt, expectedPrompt: null })).rejects.toThrow("Save could not be confirmed");
    expect(chrome.runtime.sendMessage).toHaveBeenCalledTimes(1);
  });

  it("does not replay an opted-out settings restore after native commit and a lost acknowledgment", async () => {
    vi.useFakeTimers();
    let lastError: chrome.runtime.LastError | undefined;
    let persisted: unknown;
    let nativeWrites = 0;
    const settings = { ...defaultSettings, trigger: "::" };
    installRuntimeMock((message, callback) => {
      persisted = (message as { settings: unknown }).settings;
      nativeWrites += 1;
      lastError = { message: "The message port closed before a response was received." };
      callback();
      lastError = undefined;
    }, () => lastError);

    await expect(sendRuntimeMessage({ type: "SETTINGS_SAVE", settings }, { retry: false })).rejects.toThrow("message port closed");
    await vi.advanceTimersByTimeAsync(500);
    expect(persisted).toEqual(settings);
    expect(nativeWrites).toBe(1);
    expect(chrome.runtime.sendMessage).toHaveBeenCalledTimes(1);
  });

  it("keeps the existing transient retry default for ordinary settings saves", async () => {
    vi.useFakeTimers();
    let lastError: chrome.runtime.LastError | undefined;
    const settings = { ...defaultSettings, theme: "dark" as const };
    installRuntimeMock((_message, callback) => {
      if (vi.mocked(chrome.runtime.sendMessage).mock.calls.length === 1) {
        lastError = { message: "The message port closed before a response was received." };
        callback();
        lastError = undefined;
      } else callback({ ok: true, data: settings });
    }, () => lastError);

    const result = sendRuntimeMessage({ type: "SETTINGS_SAVE", settings });
    await vi.advanceTimersByTimeAsync(50);
    await expect(result).resolves.toEqual(settings);
    expect(chrome.runtime.sendMessage).toHaveBeenCalledTimes(2);
  });

});
