// Authored pure positive/negative controls; preparation does not execute them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boundaryChecks } from './boundary-gates.mjs';
const url = 'chrome-extension://owned/src/options/index.html';
function valid(expect) {
  const dismiss = expect === 'dismiss';
  const action = { commandAcknowledged: true, commandIssuedSeq: 1, command: { method: 'Page.reload', params: { loaderId: 'old-loader' } },
    beforeFrame: { id: 'top', loaderId: 'old-loader', url }, afterFrame: { id: 'top', loaderId: dismiss ? 'old-loader' : 'new-loader', url },
    beforeChildFrames: 0, afterChildFrames: 0,
    beforeDocument: { id: 'old-document', url }, afterAction: { id: dismiss ? 'old-document' : 'new-document', url, navigationType: 'reload' },
    events: [], handlers: [] };
  if (expect !== 'none') {
    action.events.push({ seq: 2, method: 'Page.javascriptDialogOpening', payload: { type: 'beforeunload', url } },
      { seq: 3, method: 'Page.javascriptDialogClosed', payload: { result: expect === 'accept' } });
    action.handlers.push({ type: 'beforeunload', policy: expect, handled: true });
  }
  if (!dismiss) action.events.push({ seq: 4, method: 'Page.frameNavigated', payload: { frame: action.afterFrame } });
  return action;
}
const passes = (action, expect) => Object.values(boundaryChecks(action, expect)).every(value => value === true);
for (const expect of ['dismiss','accept','none']) test('positive ' + expect, () => assert(passes(valid(expect), expect)));
const negative = [
  ['timeout and unchanged document alone', 'dismiss', a => { a.events = []; a.handlers = []; a.timedOut = true; }],
  ['wrong opening frame', 'dismiss', a => { a.events[0].payload.frameId = 'child'; }],
  ['wrong closed frame', 'dismiss', a => { a.events[1].payload.frameId = 'child'; }],
  ['wrong URL', 'dismiss', a => { a.events[0].payload.url += '?other'; }],
  ['wrong close decision', 'dismiss', a => { a.events[1].payload.result = true; }],
  ['duplicate close decision', 'dismiss', a => { a.events.push(structuredClone(a.events[1])); }],
  ['reversed event order', 'dismiss', a => { a.events[1].seq = 1; }],
  ['no handling receipt', 'dismiss', a => { a.handlers[0].handled = false; }],
  ['new loader on dismiss', 'dismiss', a => { a.afterFrame.loaderId = 'new-loader'; }],
  ['stale loader on accept', 'accept', a => { a.afterFrame.loaderId = 'old-loader'; }],
  ['stale document on accept', 'accept', a => { a.afterAction.id = 'old-document'; }],
  ['no new-document observation', 'accept', a => { delete a.afterAction; }],
  ['wrong top frame navigation', 'accept', a => { a.events[2].payload.frame = { ...a.afterFrame, id: 'other' }; }],
  ['navigation is not reload', 'accept', a => { a.afterAction.navigationType = 'navigate'; }],
  ['child attached even when later absent', 'accept', a => { a.events.push({ seq: 5, method: 'Page.frameAttached', payload: { frameId: 'child', parentFrameId: 'top' } }); }],
  ['command bound to stale loader', 'accept', a => { a.command.params.loaderId = 'other'; }],
  ['missing actual command ack', 'accept', a => { a.commandAcknowledged = false; }],
  ['unexpected dialog on clean', 'none', a => { a.events.unshift({ seq: 2, method: 'Page.javascriptDialogOpening', payload: { type: 'beforeunload', url } }); }]
];
for (const [name, expect, alter] of negative) test(name, () => { const action = valid(expect); alter(action); assert.equal(passes(action, expect), false); });
test('when experimental frameId exists it must exactly match', () => {
  const action = valid('dismiss'); action.events[0].payload.frameId = 'top'; action.events[1].payload.frameId = 'top';
  assert(passes(action, 'dismiss'));
});
