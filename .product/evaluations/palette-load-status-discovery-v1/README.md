# Palette library status discovery

A distinct trust and error-recovery opportunity exists before the first library response. On accepted O55 content bytes, a held initial library response and an explicit failed response both expose “No matching prompt”, “Enter insert”, and “0/0”. The lookup has not established that there is no match. Failure text is never visible in the DOM or nonignored Chromium AX nodes. A successful empty response shows the same title and count but changes the hint to “Esc dismiss · Tab next”. A matching response correctly replaces the title with the actual matching prompt.

Four explicitly synthetic headless groups cover initial match, successful empty, initial failure followed by valid-query retry, and failed refresh after a ready match. Exact host text, focus and selection persist through every response. Initial failure can recover when another valid query triggers a new request. A failed refresh preserves the existing matching result and does not trigger another library request on ordinary valid input, because the library is already marked loaded. These are recorded request counts, not persisted storage measurements.

## Root cause

In exact source 7bd6bccd4d08adebd3380cb1ab0e2dabe50e6335, PaletteController starts with an empty prompt collection and promptsLoaded=false. updateFromCaret requests refresh and opens immediately. render chooses “No matching prompt” whenever a command has no selected result, without distinguishing unknown/loading from successfully empty. The hint also falls through to insertion guidance while promptsLoaded=false. loadData catches a failed response and assigns state.error, but render never presents that error. A retry input clears state.error in openForCommand before the next result arrives. Successful refresh clears the error in refreshOpenState.

This produces plausible confusion for someone recalling an existing reusable prompt or diagnosing an unavailable library. The action-ownership experiment O56 addresses a different consequence of waiting. Status fidelity remains independently useful even when a superseded action is prevented.

## Smallest prospective experiment

Distinguish initial loading, confirmed no match, and failed initial load with concise truthful status. Show insertion guidance only when a result exists. Preserve ready results during refresh and failed refresh. Make retry discoverable using an actual supported interaction, without promising that a plain input always refreshes an already-loaded library. First validate truthful state transitions and exact draft preservation before considering additional controls.

Hold successful empty and ready match as separate controls. A loading label alone would leave the invisible-failure problem unresolved. Replacing a usable cached result with an error would worsen continuity and needs deliberate evaluation. Do not expose arbitrary transport error details if they might contain private data. Whether live announcement is needed requires additional accessibility evaluation. Current AX capture establishes exposed text only.

## Method and limits

The runner executes the unmodified approved production content bundle in an owned loopback page using headless Chromium, an isolated disposable profile and page-local synthetic InputEvents. A test-only callback runtime mock supplies deterministic held, successful and failed PROMPTS_LIST responses. It also supplies normal default settings and records outgoing requests. No extension service worker, actual durable store, network reliability or natural delay rate is represented. No Enter or insertion action is requested. Clipboard methods are replaced with throwing counters and remain unused.

The original observer tried to start a retry by adding trailing whitespace. That removes the active command, so no second list request existed and its attempted reply failed. initial-observer.json and initial-observer.mjs.gz preserve the error and partial observations. The corrected observer changes the valid query from ;;cedar to ;;ced, records each group before running it and completes all four cases. This is discovery, not a frozen product acceptance benchmark.

Run from the repository with node .product/evaluations/palette-load-status-discovery-v1/run.mjs /tmp/promptdeck-055-accepted-sgmXpo/dist 7bd6bccd4d08adebd3380cb1ab0e2dabe50e6335 OUTPUT_JSON. observations.json records exact DOM and AX states and the approved content SHA f4b5d9d6f136d46891b0154cf2f2eb219e68d49d90c6105252a3e71a53ee8ffc. Both runs awaited closure of the headless context and server and removal of the owned profile. All child resources are closed.

No real-user complaint, task-time gain, screen-reader experience, usage frequency or demand is inferred. The evidence supports prioritising a bounded state-feedback experiment alongside existing reliability work.
