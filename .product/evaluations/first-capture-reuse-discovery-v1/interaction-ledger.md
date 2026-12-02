# Observed interaction ledger and reproduction recipe

This is a recipe reconstructed from the recorded single interactive headless observation, not a second executed benchmark. observations.json is the original event/state receipt. Browser version149.0.7827.55 and exact accepted source3958d1984227fda6c25b009c134cd71135eca5a9 were used.

1. In a fresh guarded headless MV3 profile, open the manifest’s actual popup document at380×580. Read its visible hint and accessible Open manager control.
2. Click Open manager and use the options page that the real runtime opens, at1280×900.
3. Click New prompt. Observe Prompt title has focus and its existing New Prompt text is selected.
4. Type `Review code carefully` directly into that selection.
5. Click the rendered Prompt content field and type exactly `Review this code for correctness, missing edge cases, and privacy issues. Give the top three fixes.`
6. Click Save. Observe Saved locally, one version and the rendered `/new-prompt` command. No command edit was made.
7. Infer the executable from the popup `;;` and rendered command name, omitting its manager display slash. Record this inference rather than attributing it to an explicit saved-item instruction.
8. Open a separate owned ordinary local composer at1280×900, with a labelled textarea Message. Preflight both its main-world and actual extension-isolated-world clipboard barriers before interaction.
9. Click Message, type `;;new-prompt`, observe the exact saved title and Enter insert, and press Enter once.
10. Read only after completion to validate the actual saved prompt, one version and one usage. Check exact textarea body, final caret and DOM focus. Close every owned browser/server/profile resource.

Actual pointer clicks by surface: popup1, manager3, composer1. Actual trusted keydowns: popup0, manager120, composer13. There are132 typed ASCII characters and one deliberate Enter. No title click, command edit, copy action, account, documentation or recovery step was used. Browser protocol events are not OS input.

Guard implementation reuses the existing main-world rejection/preflight helpers from `.product/evaluations/manager-render-diagnosis-v1/observer.mjs`. The composer’s actual content isolated world was separately located through CDP execution-context origin and verified chrome.runtime.id. Four clipboard methods and legacy copy/cut/paste were rejected in a seven-call preflight, counters reset, then identities and zero later calls verified. Manager/popup guard preflights each verified four rejected clipboard methods and two blocked copy/cut commands. The guards do not provide fake successful copies.
