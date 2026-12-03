import { isDeepStrictEqual as equal } from 'node:util';
const canonical = a => [...a].sort((a, b) => a.id.localeCompare(b.id));
export const expectedStored = p => ({
  ...p,
  commandTokens: [...new Set([p.command, ...p.aliases].map(x => x.toLowerCase()))]
});
export const usageUndefinedKeys = ['hostUseStats', 'lastUsedAt'];
export const expectedNative = (prompt, guardedExistingIds = []) => {
  const stored = expectedStored(prompt);
  if (guardedExistingIds.includes(prompt.id)) {
    for (const key of usageUndefinedKeys) {
      if (Object.hasOwn(prompt, key)) throw Error('Fixture requires absent optional usage field: ' + key);
      stored[key] = undefined;
    }
  }
  return stored;
};
export const expectedShapes = records => records.map(row => ({
  id: row.id,
  ownKeys: Object.keys(row).sort(),
  undefinedKeys: Object.keys(row).filter(key => row[key] === undefined).sort()
}));
export const exactRaw = (actual, expected, guardedExistingIds = [], ownShapes = []) => {
  const native = expected.map(p => expectedNative(p, guardedExistingIds));
  return equal(canonical(actual), canonical(native)) && equal(canonical(ownShapes), canonical(expectedShapes(native)));
};
const exact = (actual, expected) => equal(canonical(actual), canonical(expected));
const timestamp = (actual, before) => typeof actual.updatedAt === 'string' && !Number.isNaN(Date.parse(actual.updatedAt)) && Date.parse(actual.updatedAt) >= Date.parse(before.updatedAt);
export function assess(id, d, f) {
  let checks;
  if (id === 'restored-metadata-save-export') {
    const [long, short] = f.backup.data.prompts;
    const imported = d.imported.publicPrompts.find(p => p.id === long.id),
      saved = d.saved.publicPrompts.find(p => p.id === long.id),
      reloaded = d.reloaded.publicPrompts.find(p => p.id === long.id),
      exported = d.exported.backup.data.prompts.find(p => p.id === long.id);
    const expected = {
      ...long,
      description: f.metadataDescription,
      updatedAt: saved.updatedAt
    };
    const importWithObservedTitle = {
      ...long,
      title: imported.title
    };
    const saveWithObservedTitle = {
      ...expected,
      title: saved.title
    };
    const request = d.saveReceipts[0];
    checks = {
      exactImportedTitles: exact(d.imported.publicPrompts, f.backup.data.prompts),
      importedNonTitleFields: exact(d.imported.publicPrompts, [importWithObservedTitle, short]),
      actualGuardedMinorSave: d.saveReceipts.length === 1 && request.reply?.ok === true && request.message.minorEdit === true && equal(request.message.expectedPrompt, imported) && request.message.prompt.title === imported.title && request.message.prompt.description === f.metadataDescription,
      noTitleInput: d.saved.ui.gestures.every(g => !(g.type === 'input' && g.label === 'Prompt title')),
      actualMetadataInput: d.saved.ui.gestures.some(g => g.type === 'input' && g.trusted),
      exactSavedTitleAndRecord: exact(d.saved.publicPrompts, [expected, short]),
      metadataAndHistory: exact(d.saved.publicPrompts, [saveWithObservedTitle, short]) && timestamp(saved, imported),
      exactReloadedTitleAndRecord: exact(d.reloaded.publicPrompts, [expected, short]) && d.reloaded.ui.title === long.title,
      exactExportedTitleAndRecord: exact(d.exported.backup.data.prompts, [expected, short]),
      exactRawStorage: [d.imported, d.saved, d.reloaded].every(s => exactRaw(s.store.prompts, s.publicPrompts, s === d.imported ? [] : [long.id], s.store.ownShapes)),
      settingsAndMeta: [d.imported, d.saved, d.reloaded].every(s => equal(s.settings, f.settings) && equal(s.store.preferences['promptdeck.settings'], f.settings) && equal(s.store.meta, d.imported.store.meta)) && equal(d.exported.backup.data.settings, f.settings),
      baselineStillSaved: reloaded.description === f.metadataDescription && exported.description === f.metadataDescription
    };
  } else {
    const actual = d.after.publicPrompts.find(p => p.id === d.submitted.id);
    const expected = {
      ...d.submitted,
      title: d.submitted.title.slice(0, f.limit),
      updatedAt: actual.updatedAt
    };
    const others = d.before.publicPrompts.filter(p => p.id !== actual.id);
    const expectedAll = [...others, expected];
    const returned = id === 'guarded-first-save-clamp' ? d.reply.prompt : d.reply;
    const requests = d.after.ui.receipts.slice(d.before.ui.receipts.length).filter(r => r.message.type === 'PROMPTS_SAVE');
    const baseline = id === 'guarded-first-save-clamp' ? null : d.before.publicPrompts.find(p => p.id === d.submitted.id);
    checks = {
      actualGuardedRequest: requests.length === 1 && requests[0].reply?.ok === true && equal(requests[0].message.prompt, d.submitted) && equal(requests[0].message.expectedPrompt, baseline) && requests[0].message.minorEdit === true,
      exactClampedRecord: equal(actual, expected) && timestamp(actual, d.submitted),
      exactAuthoritativeReply: equal(returned, actual),
      firstSaveEnvelope: id !== 'guarded-first-save-clamp' || typeof d.reply.refreshNeeded === 'boolean',
      allOtherRecordsExact: exact(d.after.publicPrompts, expectedAll),
      rawExact: exactRaw(d.after.store.prompts, expectedAll, [f.backup.data.prompts[0].id], d.after.store.ownShapes) && exactRaw(d.before.store.prompts, d.before.publicPrompts, [f.backup.data.prompts[0].id], d.before.store.ownShapes),
      settingsExact: equal(d.before.settings, d.after.settings) && equal(d.before.store.preferences, d.after.store.preferences),
      metaExact: equal(d.before.store.meta, d.after.store.meta)
    };
  }
  return {
    id,
    checks,
    passed: Object.values(checks).every(Boolean)
  };
}
