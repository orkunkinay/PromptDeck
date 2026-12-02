# 056. Bind a pending browser insertion to the action that requested it

Accepted after revision. Pending insertion is tied to the originating action and its actual editor state.

## Evidence and hypothesis

The production browser content script ran headlessly with a controlled initial-list delay. Enter was sent in field A with `;;alpha`. A different trigger was typed in field B without Enter. Releasing the list caused the pending action to replace B with the Bravo body and emit a Bravo usage message. Same-target and already-ready Enter controls inserted Alpha correctly. The runtime boundary was mocked, so the observed usage evidence is the outgoing message. [Discovery](../evaluations/pending-refresh-insertion-discovery-v1/)

Bind the initial insertion request to its current command, editor context and attempt before waiting for the first library refresh. Proceed after the response only if that same request still owns the action. Preserve pending actions whose intended command and target stay current. This protects prompt reuse while the extension loads, including people moving between fields. Natural delay and user frequency remain unknown.

## Challenge

The existing final insertion guard compares what was captured after the wait. A fresh current state can therefore appear valid even when its command did not initiate the request. Move the ownership boundary earlier while keeping the final side-effect guard. Use the existing command and editable identity. Keep lookup, ready insertion, cancellation and protected fields intact. Treat loading-status wording as a separate opportunity.

## Criteria to freeze before implementation

1. In a headless synthetic browser target, hold the initial library response. Trigger Enter in one input, then change the target or command without requesting insertion. After release, preserve both exact drafts, focus and selection where applicable. Make zero insertion and usage requests for the superseded intent.
2. An unchanged delayed action, a later deliberate action and a ready action insert the exact intended body once. Record side-effect count separately from usage. Verify explicit dismissal and keyboard controls, including normal Ask and protected-field behavior in existing gates.
3. Use distinct fixed and independent exact content builds. Document each test-only hold and separate observed usage requests from actual persisted counters. Run scoped browser regression, types and package gates. All profiles and events are headless and isolated, with no OS keyboard, mouse, focus, native windows or clipboard contact.

## Eventless holdout

A source challenge identified two times when controller identity can lag the actual editor. A focus-only move queues dismissal. A programmatic text or selection edit can proceed without dispatching an input event. Before running this supplemental comparison, freeze four cases that release the held response in the same browser task as the change. Preserve the exact later focus, text and selection with zero insertion, usage or clipboard calls. The unchanged positive inserts once. A failure in the initial candidate requires a revision even if the two original suites pass.

[Eventless holdout](../evaluations/pending-insertion-intent-v1/eventless-holdout.mjs)

## Results and decision

The original fixed comparison passed 2/5 groups and the independent MV3 comparison passed 2/4. A changed command could inherit another field's waiting action, and a later deliberate action could insert twice. The independent test observed two successful usage replies and both persisted usage counters reaching two. Baseline cases with a stable or ready action inserted once.

The first candidate anchored command, target and attempt before the wait. It passed 5/5 fixed and 4/4 independent groups, but scored 1/4 on the eventless holdout, matching the baseline. Before the queued focus-dismissal handler, it could regain focus and edit the old field. A silent text change to `newer draft` produced `BODY_alpharaft`, and a silent selection change still allowed insertion.

The accepted revision checks deep focus, eligible target continuity, exact readable text and selection after an initial wait. The opaque route checks only observable ownership and connection. It does not read hidden editor text. Credential checks run before readable snapshots. The revision passed the unchanged fixed 5/5 and independent 4/4 groups and all four eventless cases. Stable pending actions, ready actions and the later deliberate destination insert once. Ask, hidden controls, textarea and rich-editor veto, headless keyboard, controlled clipboard and visible credential checks pass.

Commit `bfc9fe6` matches the reviewed content artifact. All interface results are synthetic and headless. Fixed outgoing usage, independent persisted usage and actual beforeinput events remain distinct measures. The hold tests do not estimate how often this race arises. The independent reviewer identified readonly handling as a separate pre-existing question based on source inspection.

[Fixed evidence](../evaluations/pending-insertion-intent-v1/) · [Independent review](../evaluations/pending-refresh-insertion-v1/independent/independent-review.md) · [Integrated verification](../evaluations/pending-insertion-intent-v1/integrated-verification.json)
