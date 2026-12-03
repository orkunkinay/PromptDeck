import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {navigationFixtures} from '../manager-fixture-preflight-v1/fixtures.mjs';
import {verifyRelease,sha} from './preflight.mjs';
const [mode,output]=process.argv.slice(2);if(!output)throw Error('--protocol-only|RELEASE_JSON NEW_OUTPUT required');
const here=path.dirname(fileURLToPath(import.meta.url)),bytes=await fs.readFile(path.join(here,'protocol.json')),protocol=JSON.parse(bytes),fixtures=navigationFixtures(protocol);
assert.equal(protocol.cases.length,4);assert.equal(protocol.viewport.width,320);assert.deepEqual(protocol.stores,['prompts','meta']);assert.equal(protocol.seedMarker,'seeded');assert.equal(protocol.pending.maxRequests,4096);assert.equal(protocol.pending.maxDurationMs,2000);assert(protocol.limits.caseMs<=30000&&protocol.limits.overallMs<=120000);assert.equal(new Set(fixtures.map(p=>p.id)).size,fixtures.length);assert.equal(new Set(fixtures.flatMap(p=>[p.command,...p.aliases])).size,fixtures.length);
for(const p of fixtures){assert(p.id&&p.title&&/^\/[a-z0-9_-]+$/.test(p.command));assert(Array.isArray(p.aliases)&&Array.isArray(p.tags)&&Array.isArray(p.variants));assert.equal(typeof p.description,'string');assert.equal(p.body,p.versions[0].content);assert.equal(p.defaultVersionId,p.versions[0].id);assert.equal(p.versions[0].promptId,p.id);assert.equal(p.versions[0].createdBy,'local user');assert.equal(typeof p.versions[0].changelog,'string');assert.equal(typeof p.usageCount,'number')}
const files=['run.mjs','native-observer.mjs','preflight.mjs','offline.mjs'];for(const name of files)execFileSync(process.execPath,['--check',path.join(here,name)]);
const receipt={kind:'offline-popup-protocol-fixture-and-syntax-preflight',browserLaunches:0,productRuntimeExecutions:0,fixtureCount:fixtures.length,caseCount:protocol.cases.length,protocolSha256:sha(bytes),fixtureSha256:sha(Buffer.from(JSON.stringify(fixtures))),files:Object.fromEntries(await Promise.all(files.map(async name=>[name,sha(await fs.readFile(path.join(here,name)))]))),nativeGateRuntimeStatus:'unattempted; explicit release still required'};
if(mode!=='--protocol-only')receipt.release=await verifyRelease(JSON.parse(await fs.readFile(mode)));
const handle=await fs.open(output,'wx',0o600);await handle.writeFile(JSON.stringify(receipt,null,2)+'\n');await handle.close();console.log(JSON.stringify(receipt,null,2));
