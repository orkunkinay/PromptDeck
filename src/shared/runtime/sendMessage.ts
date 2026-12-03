import type { RuntimeMessage, RuntimeResponse } from "../models/messages";

const RETRY_BACKOFF_MS = 50;

function isTransientRuntimeError(message: string | undefined): boolean {
  return Boolean(message?.match(/message port closed|receiving end does not exist|extension context invalidated/i));
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => globalThis.setTimeout(resolve, ms));
}

export function sendRuntimeMessage<T>(message: RuntimeMessage, options: { retry?: boolean } = {}): Promise<T> {
  const send = (attempt: number): Promise<T> =>
    new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(message, (response: RuntimeResponse<T>) => {
        const lastError = chrome.runtime.lastError;
        if (lastError) {
          const errorMessage = lastError.message || "Runtime request failed.";
          const guardedWrite = (message.type === "PROMPTS_REPLACE_ALL" && message.expectedPrompts !== undefined) ||
            (message.type === "PROMPTS_SAVE" && message.expectedPrompt !== undefined);
          if (attempt === 0 && options.retry !== false && !guardedWrite && isTransientRuntimeError(errorMessage)) {
            void delay(RETRY_BACKOFF_MS)
              .then(() => send(1))
              .then(resolve, reject);
            return;
          }
          reject(new Error(message.type === "PROMPTS_SAVE" && message.expectedPrompt !== undefined
            ? "Save could not be confirmed. Reload to check the saved prompt before trying again."
            : errorMessage));
          return;
        }
        if (!response?.ok) {
          reject(new Error(response?.error || (message.type === "PROMPTS_SAVE" && message.expectedPrompt === null
            ? "Save could not be confirmed. Check the saved library before trying again."
            : "Runtime request failed.")));
          return;
        }
        resolve(response.data as T);
      });
    });

  if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) {
    return Promise.reject(new Error("Extension runtime is unavailable."));
  }

  return send(0);
}
