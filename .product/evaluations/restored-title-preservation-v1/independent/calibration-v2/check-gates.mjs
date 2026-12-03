import fs from 'node:fs';
import assert from 'node:assert/strict';
import { assess, expectedStored, exactRaw, expectedNative, expectedShapes } from './gates.mjs';
const f = JSON.parse(fs.readFileSync(new URL('./fixture.json', import.meta.url)));
assert.equal(f.cases.length, 3);
assert.equal(f.backup.data.prompts.length, 2);
assert.equal(f.limit, 30);
assert.equal(f.limits.overallMs, 90000);
assert.equal(f.limits.rawBytes, 2097152);
const [long, short] = f.backup.data.prompts;
const clone = x => structuredClone(x);
function state(prompts, guardedIds = []) {
  const native = prompts.map(p => expectedNative(p, guardedIds));
  return {
    publicPrompts: clone(prompts),
    settings: f.settings,
    store: {
      prompts: native,
      ownShapes: expectedShapes(native),
      preferences: {
        'promptdeck.settings': f.settings
      },
      meta: [{
        key: 'seeded',
        value: true
      }]
    },
    ui: {
      title: long.title,
      gestures: [{
        type: 'input',
        trusted: true,
        label: 'INPUT'
      }],
      receipts: []
    }
  };
}
const saved = {
  ...long,
  description: f.metadataDescription,
  updatedAt: '2026-12-03T03:00:00.000Z'
};
const d = {
  imported: state([long, short]),
  selected: state([long, short]),
  saved: state([saved, short], [long.id]),
  reloaded: state([saved, short], [long.id]),
  exported: {
    backup: {
      data: {
        prompts: [saved, short],
        settings: f.settings
      }
    }
  },
  saveReceipts: [{
    message: {
      prompt: {
        ...saved
      },
      expectedPrompt: long,
      minorEdit: true
    },
    reply: {
      ok: true
    }
  }]
};
let n = 0;
assert(assess(f.cases[0], d, f).passed);
n++;
for (const alter of [x => x.saved.publicPrompts[0].title = x.saved.publicPrompts[0].title.slice(0, 30), x => x.reloaded.publicPrompts[0].title = 'wrong', x => x.exported.backup.data.prompts[0].title = 'wrong', x => x.saved.publicPrompts[0].versions[0].content = 'wrong', x => x.saved.store.prompts[0].commandTokens = ['/wrong'], x => delete x.saved.store.prompts[0].commandTokens, x => x.saved.store.prompts[0].unknown = true, x => x.saveReceipts[0].message.expectedPrompt = {
  ...long,
  title: 'stale'
}, x => x.saveReceipts[0].message.minorEdit = false, x => x.saved.ui.gestures.push({
  type: 'input',
  label: 'Prompt title',
  trusted: true
}), x => x.reloaded.settings = {
  ...f.settings,
  theme: 'dark'
}]) {
  const x = clone(d);
  alter(x);
  assert(!assess(f.cases[0], x, f).passed);
  n++;
}
const truncated = clone(d);
for (const s of [truncated.imported, truncated.selected, truncated.saved, truncated.reloaded]) {
  s.publicPrompts[0].title = long.title.slice(0, 30);
  s.store.prompts[0].title = long.title.slice(0, 30);
}
truncated.saveReceipts[0].message.expectedPrompt.title = long.title.slice(0, 30);
truncated.saveReceipts[0].message.prompt.title = long.title.slice(0, 30);
truncated.exported.backup.data.prompts[0].title = long.title.slice(0, 30);
const negative = assess(f.cases[0], truncated, f);
assert(!negative.passed);
assert(negative.checks.actualGuardedMinorSave && negative.checks.metadataAndHistory && negative.checks.baselineStillSaved);
n++;
for (const id of f.cases.slice(1)) {
  const first = id === f.cases[1];
  const submitted = first ? {
    ...short,
    id: 'o94-guarded-new',
    command: '/o94-guarded-new',
    aliases: [],
    title: f.newTitle
  } : {
    ...saved,
    title: f.renamedTitle
  };
  const result = {
    ...submitted,
    title: submitted.title.slice(0, 30),
    updatedAt: '2026-12-03T03:00:00.000Z'
  };
  const before = state([saved, short], [long.id]);
  const after = state(first ? [result, saved, short] : [result, short], [long.id]);
  const request = {
    message: {
      type: 'PROMPTS_SAVE',
      prompt: submitted,
      minorEdit: true,
      expectedPrompt: first ? null : saved
    },
    reply: {
      ok: true
    }
  };
  after.ui.receipts = [request];
  const x = {
    before,
    after,
    submitted,
    reply: first ? {
      prompt: result,
      refreshNeeded: false
    } : result
  };
  assert(assess(id, x, f).passed);
  n++;
  const bad = clone(x);
  bad.after.publicPrompts[0].title = submitted.title;
  assert(!assess(id, bad, f).passed);
  n++;
  const stale = clone(x);
  stale.after.ui.receipts[0].message.expectedPrompt = {
    ...long,
    title: 'wrong'
  };
  assert(!assess(id, stale, f).passed);
  n++;
  if (first) {
    const polluted = clone(x);
    polluted.after.store.prompts[0].lastUsedAt = undefined;
    polluted.after.store.ownShapes = expectedShapes(polluted.after.store.prompts);
    assert(!assess(id, polluted, f).passed);
    n++;
  }
}
const native = [expectedNative(long, [long.id]), expectedNative(short, [])];
const shapes = expectedShapes(native);
assert(exactRaw(native, [long, short], [long.id], shapes));
n++;
for (const alter of [rows => {
  delete rows[0].lastUsedAt;
}, rows => {
  rows[0].lastUsedAt = null;
}, rows => {
  rows[0].hostUseStats = {};
}, rows => {
  rows[0].unknown = undefined;
}, rows => {
  rows[0].unknown = 'wrong';
}, rows => {
  rows[1].lastUsedAt = undefined;
}, rows => {
  rows[0].versions[0].content = 'wrong';
}, rows => {
  rows[0].commandTokens = ['/wrong'];
}, rows => {
  delete rows[0].commandTokens;
}]) {
  const rows = clone(native);
  alter(rows);
  assert(!exactRaw(rows, [long, short], [long.id], expectedShapes(rows)));
  n++;
}
const missingProof = clone(shapes);
missingProof[0].undefinedKeys = [];
assert(!exactRaw(native, [long, short], [long.id], missingProof));
n++;
assert(!exactRaw(native, [long, short], [long.id], []));
n++;
const wrongKeys = clone(shapes);
wrongKeys[0].ownKeys.push('unknown');
assert(!exactRaw(native, [long, short], [long.id], wrongKeys));
n++;
assert(!exactRaw([{
  ...expectedStored(long),
  unexpected: true
}], [long]));
n++;
console.log(JSON.stringify({
  kind: 'pure-independent-O94-prospective-own-shape-controls',
  passed: n,
  total: n,
  browserLaunches: 0,
  fixtureRecords: 2,
  cases: 3,
  baselineTruncationContinues: true
}));
