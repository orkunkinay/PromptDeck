# Readonly browser insertion discovery

Three bounded actual MV3 headless probes ran accepted source bfc9fe6e65de54204eec9861547a53f35789e9dd from /tmp/promptdeck-056-accepted-5igiX3. Untouched production content SHA-256 1a179477c4bbccf76218630b50708684237c48c86b521521acd1eac6acbe1d4a matches the supplied O56 build. Chromium 149.0.7827.55 used an owned temporary profile/extension copy and synthetic loopback page. No production files or real library changed.

| Controlled journey | Actual observed outcome |
| --- | --- |
| Release real initial list; type trigger in A; wait for real selected Alpha; host sets A.readOnly=true; synthetic Enter A | A becomes BODY_independent-alpha while readOnly remains true; one insertion beforeinput; one usage request/success reply; persisted usageCount and useCount both 1 |
| Type trigger; Enter while first real list reply held; host sets A.readOnly=true; release reply | Same readonly mutation and exact counters as above |
| Ready ordinary writable textarea control; synthetic Enter | Exact body inserted once, both counters 1, readOnly remains false |

In each case B stays empty, active element remains A and selection moves from the trigger end (19) to the inserted body end (22). Authored prompt fields remain unchanged. The exploratory preservation expectations for the two readonly cases fail; the writable positive passes. All three executions completed without observer/runtime errors. The 1/3 group and 26/36 assertion summary is discovery output against those stated exploratory expectations, not a preregistered product acceptance score.

The actual packaged background service worker, message validation, repository and isolated IndexedDB are used. An isolated extension options page seeds two explicit-zero synthetic records, configures prefer-direct settings and independently rereads complete saved prompt records afterward. Usage persistence is observed separately from message emission. The test-only content prefix forwards actual runtime calls and can hold only the initial PROMPTS_LIST callback; responses are not fabricated. It also installs throwing navigator.clipboard read/write methods and denies document.execCommand copy/cut/paste **inside the content-script world before production execution**. An additional main-page barrier is retained. Both barriers precede actions; no clipboard attempts occurred. The ready cases release the list before typing; only the pending case depends on the hold.

The runner derives from the frozen O56 independent actual-MV3 observer, with a separate readonly action, readonly snapshot, fixture set and isolated-world clipboard barrier. It does not modify the production bundle beyond prepending that explicitly test-only boundary observer to a disposable copy. Exact source/background/instrumented content and observer hashes, full action-boundary text/focus/selection observations, beforeinput events, runtime traces and complete before/after records are preserved in discovery.json and discovery.raw.json.gz. No observer failure or calibration retry occurred. All profiles, copied bundles and loopback servers were removed/closed in finally.

Source explanation: isTextInput recognizes textarea without checking readOnly; getActiveEditable therefore still reports the same readonly textarea. isProtectedInput concerns credential inputs rather than readOnly. The O56 snapshot guard correctly compares focus/text/selection but those remain unchanged when readOnly flips. The text-input adapter then uses the native value setter and dispatches beforeinput/input despite the host's readonly state. This is a separate existing editability boundary; it does not invalidate O56's ownership measurements or imply that O56 introduced readonly writes.

Prospective O59 hypothesis: reject a direct insertion into a target the host has made readonly, without routing that blocked action into implicit clipboard fallback or recording successful usage; retain ordinary writable insertion and explicit intentional clipboard semantics. A controlled experiment should define editable versus readonly/disabled host contracts before implementation, challenge initial and late state changes, and retain a writable positive through the same observer. Disabled/contenteditable transitions and fallback were not tested here; zero clipboard attempts in these successful direct paths cannot establish behavior when direct insertion fails.

All actions are explicitly synthetic DOM KeyboardEvents, input events and DOM focus inside isolated explicit headless Chromium. No OS input/focus, physical keyboard/mouse, visible/native window, user profile/data or clipboard access was used. Browser automation and source analysis establish these three local outcomes only; real-world frequency, harm, user expectations, satisfaction and natural latency are unmeasured.

```sh
node .product/evaluations/readonly-insertion-discovery-v1/run.mjs SOURCE FULL_REVISION /tmp/readonly-discovery.json
```
