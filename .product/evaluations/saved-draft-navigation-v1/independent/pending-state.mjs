// Phase-specific status check; all field and owner comparisons stay exact.
export function pendingCancelChecks(state, command, expected) {
  return {
    selectedA: state.ui.selectedCommands.length === 1 && state.ui.selectedCommands[0] === command,
    exactLaterDescription: state.ui.extra.description === expected.laterDescription,
    exactLaterTags: state.ui.extra.tags === expected.laterTags,
    savingIndicator: state.ui.status.split(/\r?\n/).includes('Saving...'),
    actualReplyStillHeld: state.ui.extra.saveGate.held && !state.ui.extra.saveGate.released
  };
}
export function pendingCancelPass(state, command, expected) {
  return Object.values(pendingCancelChecks(state, command, expected)).every(Boolean);
}
