const fs = require('node:fs');
const path = require('node:path');
const control = process.env.PD_LIVE_CONTROL;
const slot = process.env.PD_LIVE_SLOT;
const library = process.env.PD_LIVE_LIBRARY;
const namespace = path.join(path.dirname(library), `.${path.basename(library)}.promptdeck-writers`);
const paired = process.env.PD_LIVE_MODE === 'paired';
const native = Object.fromEntries(['mkdtempSync', 'readdirSync', 'renameSync', 'rmdirSync'].map(key => [key, fs[key].bind(fs)]));
const nativeKill = process.kill.bind(process);
const state = { pid: process.pid, slot, library, namespace, claims: [], scans: [], probes: [], reentries: [], renames: [], cleanup: [], faults: [] };
let peer;
const marker = suffix => path.join(control, `${slot}.${suffix}`);
function recordFault(phase, error, detail = {}) {
  const fault = { phase, detail, error: { code: error.code, message: error.message } };
  state.faults.push(fault);
  // Best effort only: fault storage itself may be the failing filesystem boundary.
  try {
    const file = marker('fault.json');
    const temporary = `${file}.tmp-${process.pid}`;
    fs.writeFileSync(temporary, JSON.stringify({ pid: process.pid, faults: state.faults }));
    native.renameSync(temporary, file);
  } catch { /* Parent still sees the original child error or missing final receipt. */ }
}
function write(file, value) {
  try {
    const text = JSON.stringify(value);
    if (Buffer.byteLength(text) > 1024 * 1024) throw Error('Observer trace exceeds 1 MiB');
    const temporary = `${file}.tmp-${process.pid}`;
    fs.writeFileSync(temporary, text);
    native.renameSync(temporary, file);
  } catch (error) {
    recordFault('publish', error, { file });
    throw error;
  }
}
function save() { write(marker('trace.json'), state); }
function wait(file) {
  const deadline = Date.now() + 5000;
  while (!fs.existsSync(file)) {
    if (Date.now() >= deadline) {
      const error = Error(`Owned method barrier timed out: ${path.basename(file)}`);
      recordFault('wait', error, { file });
      throw error;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
  }
}
function exact(value, expected) { return typeof value === 'string' && path.resolve(value) === expected; }

fs.mkdtempSync = function (...args) {
  const claim = native.mkdtempSync(...args);
  if (path.dirname(claim) === namespace) {
    if (!path.basename(claim).includes(`-${process.pid}-`)) throw Error('Owned claim PID mismatch');
    state.claims.push(claim);
    save();
    write(marker('claim.json'), { pid: process.pid, claim });
  }
  return claim;
};

fs.readdirSync = function (directory, ...args) {
  if (!exact(directory, namespace)) return native.readdirSync(directory, ...args);
  if (paired) {
    const peersFile = path.join(control, 'peers.json');
    wait(peersFile);
    const config = JSON.parse(fs.readFileSync(peersFile, 'utf8'));
    const own = config.owners.find(owner => owner.pid === process.pid && owner.slot === slot);
    peer = config.owners.find(owner => owner.pid !== process.pid);
    if (config.library !== library || config.namespace !== namespace || config.owners.length !== 2 ||
        !own || own.claim !== state.claims[0] || !peer || path.dirname(peer.claim) !== namespace ||
        !path.basename(peer.claim).includes(`-${peer.pid}-`) || !fs.lstatSync(peer.claim).isDirectory()) {
      throw Error('Owned peer handshake mismatch');
    }
  }
  const snapshot = native.readdirSync(directory, ...args);
  const scan = { directory: namespace, entries: snapshot.map(entry => ({
    name: typeof entry === 'string' ? entry : entry.name,
    directory: typeof entry === 'string' ? undefined : entry.isDirectory()
  })) };
  state.scans.push(scan);
  save();
  if (paired) {
    write(marker('scan.json'), scan);
    wait(path.join(control, 'release-scans'));
  }
  return snapshot;
};

process.kill = function (pid, signal) {
  const ownClaim = state.claims[0];
  const guarded = paired && peer && pid === peer.pid && signal === 0 &&
    state.scans.some(scan => scan.entries.some(entry => entry.name === path.basename(peer.claim))) &&
    fs.existsSync(peer.claim) && fs.existsSync(ownClaim);
  if (!guarded) return nativeKill(pid, signal);
  // The actual OS liveness result is obtained first; only the known owned peer is held afterwards.
  let result;
  try { result = nativeKill(pid, signal); }
  catch (error) {
    state.probes.push({ pid, signal, peerClaim: peer.claim, error: { code: error.code, message: error.message } });
    save();
    throw error;
  }
  const receipt = { ownPid: process.pid, pid, signal, result, ownClaim, peerClaim: peer.claim,
    ownClaimExists: fs.existsSync(ownClaim), peerClaimExists: fs.existsSync(peer.claim) };
  state.probes.push(receipt);
  save();
  write(marker('live.json'), receipt);
  const release = path.join(control, 'release-live');
  wait(release);
  state.reentries.push({ ownPid: process.pid, pid, signal, result, ownClaim,
    peerClaim: peer.claim, parentReleaseSeen: fs.existsSync(release) });
  save(); // Final return-boundary receipt; later native own-claim cleanup proves caller resumed.
  return result;
};

fs.renameSync = function (source, destination) {
  if (!exact(destination, library)) return native.renameSync(source, destination);
  const receipt = { source, destination, payload: fs.readFileSync(source, 'utf8'), committed: false };
  state.renames.push(receipt);
  save();
  const result = native.renameSync(source, destination);
  receipt.committed = true;
  save();
  return result;
};

fs.rmdirSync = function (directory, ...args) {
  const own = state.claims.includes(path.resolve(directory));
  const result = native.rmdirSync(directory, ...args);
  if (own) { state.cleanup.push({ claim: path.resolve(directory), removed: true, afterReentry: state.reentries.length === 1 }); save(); }
  return result;
};
save();
