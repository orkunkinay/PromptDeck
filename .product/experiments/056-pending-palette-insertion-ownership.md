# 056. Bind a pending browser insertion to the action that requested it

Discovery is complete. The fixed comparison and product trial are unstarted.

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
