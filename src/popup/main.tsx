import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { ExternalLink, ShieldCheck } from "lucide-react";
import "../shared/styles.css";
import type { Prompt } from "../shared/models/prompt";
import { promptRepository } from "../shared/storage/promptRepository";
import { defaultSettings } from "../shared/settings/defaultSettings";
import { settingsService } from "../shared/settings/settingsService";

function App() {
  const [library, setLibrary] = useState<
    { state: "loading" } | { state: "ready"; prompts: Prompt[] } | { state: "failed" }
  >({ state: "loading" });
  const prompts = library.state === "ready" ? library.prompts : [];
  const populated = prompts.length > 0;
  const listStatus = library.state === "loading" ? "Loading recent prompts…"
    : library.state === "failed" ? "Couldn’t load recent prompts. Open manager to check your library."
    : !populated ? "No saved prompts yet. Open manager to create one."
    : `${prompts.length} recent prompt${prompts.length === 1 ? "" : "s"} available.`;
  const [trigger, setTrigger] = useState<string>();
  const [settingsFailed, setSettingsFailed] = useState(false);

  useEffect(() => {
    void promptRepository.list()
      .then((items) => setLibrary({ state: "ready", prompts: items.slice(0, 6) }))
      .catch(() => setLibrary({ state: "failed" }));
    void settingsService.get()
      .then((settings) => setTrigger(settings.trigger || defaultSettings.trigger))
      .catch(() => setSettingsFailed(true));
  }, []);

  return (
    <div className="w-80 bg-white p-4 text-slate-950 [color-scheme:light]">
      <div className="flex items-center justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <img src="/logo.png" alt="" className="h-9 w-9 shrink-0 rounded-xl object-cover" />
          <div className="min-w-0">
            <h1 className="text-lg font-semibold">PromptDeck</h1>
            <p className="text-sm text-slate-500">
              {trigger !== undefined ? (
                <>Type “<code className="whitespace-pre-wrap [overflow-wrap:anywhere]">{trigger}</code>” in an editor.</>
              ) : settingsFailed ? (
                "Open the manager to check your trigger."
              ) : (
                "Use your saved trigger in an editor."
              )}
            </p>
          </div>
        </div>
        <button className="shrink-0 rounded-md border p-2" onClick={() => chrome.runtime.openOptionsPage()} aria-label="Open manager">
          <ExternalLink size={16} />
        </button>
      </div>
      <div className="mt-4">
        <p role="status" className={populated ? "sr-only" : "text-sm text-slate-500"}>{listStatus}</p>
        <div className="space-y-2">
          {prompts.map((prompt) => (
            <div className="rounded-md border p-2 text-sm" key={prompt.id}>
              <strong>{prompt.title}</strong>
              <span className="block text-slate-500">{prompt.command}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 p-2 text-sm text-emerald-900">
        <ShieldCheck size={16} aria-hidden /> Local-first. No prompt telemetry.
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
