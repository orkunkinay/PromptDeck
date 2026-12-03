import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export const observerFiles=[
  '.product/evaluations/cli-exact-edit-target-v1/fixed/run.mjs',
  '.product/evaluations/cli-exact-edit-target-v1/fixed/release.mjs',
  '.product/evaluations/cli-exact-edit-target-v1/fixed/gates.mjs',
  '.product/evaluations/cli-exact-edit-target-v1/fixed/assess.mjs',
  '.product/evaluations/cli-exact-edit-target-v1/fixed/protocol.json',
  '.product/evaluations/cli-exact-edit-target-v1/fixed/README.md',
  '.product/evaluations/cli-edit-complete-target-discovery-v1/protocol.json',
  '.product/evaluations/cli-edit-complete-target-discovery-v1/gates.mjs',
  '.product/evaluations/cli-edit-complete-target-discovery-v1/first/raw.json.gz',
  '.product/evaluations/cli-edit-complete-target-discovery-v1/first/assessment.json',
  '.product/evaluations/cli-remove-target-scope-v1/fixture.json'
];
export async function released(file) {
  const supplied=JSON.parse(await fs.readFile(file)), fixed=JSON.parse(await fs.readFile(new URL('./protocol.json',import.meta.url)));
  const baselineURL=new URL(fixed.baselineProtocolPath,import.meta.url), baselineBytes=await fs.readFile(baselineURL), baseline=JSON.parse(baselineBytes);
  if(supplied.runtimeAuthorized!==true||!/^[0-9a-f]{40}$/.test(supplied.freezeRevision??'')||supplied.nodeSha256!==fixed.nodeSha256||sha(baselineBytes)!==fixed.baselineProtocolSha256) throw Error('Exact authorised fixed release, Node and original inputs required');
  if(path.resolve(supplied.candidateVerificationPath??'')!==path.resolve(fixed.candidateVerificationPath)) throw Error('Exact parent candidate verification required');
  const verificationBytes=await fs.readFile(fixed.candidateVerificationPath);
  if(sha(verificationBytes)!==supplied.candidateVerificationSha256||sha(execFileSync('git',['show',`${supplied.freezeRevision}:${fixed.candidateVerificationPath}`],{timeout:3000,maxBuffer:1048576}))!==supplied.candidateVerificationSha256) throw Error('Candidate verification not committed in named freeze');
  const verification=JSON.parse(verificationBytes), source=verification.source??verification.archive;
  if(verification.verified!==true||verification.nodeSha256!==fixed.nodeSha256||verification.baseRevision!==fixed.baselineRevision||supplied.revision!==verification.revision||supplied.bundleSha256!==verification.cliSha256||await fs.realpath(supplied.source)!==await fs.realpath(source)) throw Error('Verified exact candidate/source/CLI mismatch');
  for(const revision of [supplied.revision,supplied.freezeRevision]) if(execFileSync('git',['rev-parse','--verify',revision+'^{commit}'],{encoding:'utf8',timeout:3000}).trim()!==revision) throw Error('Exact Git revision mismatch');
  execFileSync('git',['merge-base','--is-ancestor',fixed.baselineRevision,supplied.revision],{timeout:3000});
  const resolved=await fs.realpath(source), bundle=path.join(resolved,baseline.bundle);
  if(!/^[0-9a-f]{64}$/.test(supplied.bundleSha256??'')||sha(await fs.readFile(bundle))!==supplied.bundleSha256) throw Error('Actual canonical candidate CLI mismatch');
  const executable=createHash('sha256');for await(const chunk of createReadStream(process.execPath)) executable.update(chunk);
  if(executable.digest('hex')!==fixed.nodeSha256) throw Error('Actual Node executable changed');
  for(const relative of Object.keys(baseline.sourceHashes)) {
    const actual=await fs.readFile(path.join(resolved,relative)), git=execFileSync('git',['show',`${supplied.revision}:${relative}`],{timeout:3000,maxBuffer:1048576});
    if(!actual.equals(git)||(verification.sourceHashes?.[relative]&&sha(actual)!==verification.sourceHashes[relative])) throw Error('Actual candidate Git dependency mismatch: '+relative);
  }
  for(const relative of observerFiles) if(sha(await fs.readFile(relative))!==supplied.observerHashes?.[relative]||sha(execFileSync('git',['show',`${supplied.freezeRevision}:${relative}`],{timeout:3000,maxBuffer:1048576}))!==supplied.observerHashes[relative]) throw Error('Exact frozen observer mismatch: '+relative);
  for(const [relative,digest]of Object.entries(fixed.preservedBaseline)) if(sha(await fs.readFile(relative))!==digest) throw Error('Retained O103 outcome changed');
  if(sha(await fs.readFile(new URL(baseline.fixturePath,baselineURL)))!==baseline.fixtureSha256) throw Error('Immutable O80 fixture changed');
  return {...supplied,source:resolved,bundle,nodeExecutable:process.execPath,nodeVersion:process.version};
}
