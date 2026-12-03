// Pure event/document authority checks; never infer cancellation from a timeout.
export function boundaryChecks(action, expect) {
  const opens = action.events.filter(event => event.method === 'Page.javascriptDialogOpening');
  const closes = action.events.filter(event => event.method === 'Page.javascriptDialogClosed');
  const navigations = action.events.filter(event => event.method === 'Page.frameNavigated' && !event.payload.frame.parentId);
  const before = action.beforeFrame, after = action.afterFrame;
  const pair = expect === 'none' ? opens.length === 0 && closes.length === 0 && action.handlers.length === 0 :
    opens.length === 1 && closes.length === 1 && action.handlers.length === 1 &&
    opens[0].seq > action.commandIssuedSeq && closes[0].seq > opens[0].seq &&
    opens[0].payload.type === 'beforeunload' && opens[0].payload.url === before?.url &&
    [opens[0], closes[0]].every(event => event.payload.frameId === undefined || event.payload.frameId === before?.id) &&
    closes[0].payload.result === (expect === 'accept') && action.handlers[0].type === 'beforeunload' &&
    action.handlers[0].policy === expect && action.handlers[0].handled === true;
  const stays = expect === 'dismiss';
  return {
    commandAcknowledged: action.commandAcknowledged === true && action.command?.method === 'Page.reload' && action.command.params.loaderId === before?.loaderId,
    exactOwnedMainFrame: Boolean(before?.id && before.loaderId && before.url) && before.parentId === undefined && after?.id === before.id && after?.parentId === undefined,
    topOnly: action.beforeChildFrames === 0 && action.afterChildFrames === 0 && !action.events.some(event => event.method === 'Page.frameAttached' || (event.method === 'Page.frameNavigated' && event.payload.frame.parentId)),
    pairedDialogDecision: pair,
    loaderAndNavigation: stays ? after?.loaderId === before?.loaderId && navigations.length === 0 :
      after?.loaderId !== before?.loaderId && navigations.length === 1 && navigations[0].payload.frame.id === before.id && navigations[0].payload.frame.loaderId === after?.loaderId,
    actualDocument: Boolean(action.beforeDocument?.id && action.afterAction?.id) && action.beforeDocument.url === before?.url && action.afterAction.url === before?.url && after?.url === before?.url &&
      (stays ? action.afterAction.id === action.beforeDocument.id : action.afterAction.id !== action.beforeDocument.id && action.afterAction.navigationType === 'reload'),
    noTimeoutOrProtocolFault: action.timedOut !== true && !action.commandError && !action.fault
  };
}
