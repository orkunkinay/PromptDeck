import { isDeepStrictEqual as equal } from 'node:util';
import { classify, exact, exactMinor } from '../../cli-edit-complete-target-discovery-v1/gates.mjs';
export function comparable(record) {
  return [record?.before?.data, record?.after?.data].every(library => Array.isArray(library?.prompts) &&
    library.prompts.every(prompt => typeof prompt?.id === 'string' && Array.isArray(prompt.versions) &&
      prompt.versions.every(version => typeof version?.id === 'string')));
}
export function fixedChecks(record, scenario, marker) {
  const before=record.before, after=record.after;
  const readable=comparable(record);
  const outcome=readable?classify(record,scenario,marker):'incomplete';
  if(['historical-qualified','alias-variant','unknown-suffix'].includes(scenario.id)) return {
    preciseCompleteTargetRefusal:outcome==='precise-refusal-preserved-data'&&/\bwhole\b/i.test(record.edit.stderr)&&record.edit.stdoutBytes===0,
    exactRefusalBytesAndTime:Boolean(before&&after)&&before.base64===after.base64&&before.sha256===after.sha256&&before.byteLength===after.byteLength&&before.mtimeNs===after.mtimeNs,
    exactRefusalHistoryAndSettings:readable&&exact(before.data,after.data),
    noRefusalFilesystemEffects:Boolean(before&&after)&&equal(before.tree,after.tree)
  };
  const id=scenario.literalId??'incident-owner';
  const owner=readable?before.data.prompts.find(prompt=>prompt.id===id):undefined;
  return {
    exactCompleteOwnerMinor:readable&&record.edit?.status===0&&exactMinor(before.data,after.data,id,marker),
    correctAcknowledgedOwner:outcome===(scenario.literalId?'successful-exact-literal-owner-write':'successful-whole-owner-write')&&
      Boolean(owner)&&record.edit.stderr===`Updated ${owner.command} (${id}).\n`&&record.edit.stdoutBytes===0,
    wholeLiteralOwnerUnique:!scenario.literalId||record.literalOwnerCount===1
  };
}
