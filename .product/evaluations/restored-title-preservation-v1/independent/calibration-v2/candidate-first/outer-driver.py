import json, os, hashlib, re, signal, subprocess, sys, time
from pathlib import Path
p=Path('.product/evaluations/restored-title-preservation-v1/independent/calibration-v2'); out=p/'candidate-first'; rel=json.loads((p/'candidate-release.json').read_text()); archive=Path(rel['source']); sha=lambda b:hashlib.sha256(b).hexdigest()
assert subprocess.check_output(['git','rev-parse',rel['revision']+'^{commit}']).decode().strip()==rel['revision']
assert subprocess.check_output(['git','rev-parse',rel['observerFreeze']+'^{commit}']).decode().strip()==rel['observerFreeze']
assert json.loads(subprocess.check_output(['git','show','6a0d083:'+str(p/'candidate-release.json')]))==rel
for name,digest in rel['observerHashes'].items():
 assert sha(Path(name).read_bytes())==digest
 assert sha(subprocess.check_output(['git','show',rel['observerFreeze']+':'+name]))==digest
index=(archive/'src/shared/storage/promptRepository.ts').read_bytes();assert sha(index)==rel['storageSourceSha256'];assert index==subprocess.check_output(['git','show',rel['revision']+':src/shared/storage/promptRepository.ts'])
html=(archive/'dist/src/options/index.html').read_bytes(); assert sha(html)==rel['optionsHtmlSha256']
asset=re.search(r'src="([^"]+\.js)"',html.decode())[1].lstrip('/'); assert sha((archive/'dist'/asset).read_bytes())==rel['optionsSha256']
files=subprocess.check_output(['git','ls-tree','-r','--name-only',rel['revision'],'src/options','src/shared']).decode().splitlines()
for name in files: assert (archive/name).read_bytes()==subprocess.check_output(['git','show',rel['revision']+':'+name]),name
executable=subprocess.check_output(['node','--input-type=module','-e','import {chromium} from "playwright-core";console.log(chromium.executablePath())'],text=True).strip(); h=hashlib.sha256()
with open(executable,'rb') as f:
 for b in iter(lambda:f.read(1048576),b''):h.update(b)
assert h.hexdigest()==rel['executableSha256']
verification={'kind':'Exact independent O94 candidate prelaunch verification','releaseCommit':'6a0d083','baselineRevision':rel['revision'],'freezeRevision':rel['observerFreeze'],'observerHashes':rel['observerHashes'],'optionsSha256':rel['optionsSha256'],'optionsHtmlSha256':rel['optionsHtmlSha256'],'chromiumExecutableSha256':h.hexdigest(),'gitObjectsAndObserverHashesVerified':True,'archiveOptionsSharedFilesVerified':len(files)}
(out/'verification.json').write_text(json.dumps(verification,indent=2)+'\n')
owned=Path(os.path.realpath(out/'owned-browser-temp'));owned.mkdir(); raw=out/'first.raw.json'
cmd=['node',str(p/'run.mjs'),str(p/'candidate-release.json'),str(raw)]
start=time.monotonic();expired=False
with (out/'first.stdout').open('xb') as stdout,(out/'first.stderr').open('xb') as stderr:
 child=subprocess.Popen(cmd,stdin=subprocess.DEVNULL,stdout=stdout,stderr=stderr,env=dict(os.environ,TMPDIR=str(owned)),start_new_session=True)
 try:status=child.wait(timeout=105)
 except subprocess.TimeoutExpired:
  expired=True;os.killpg(child.pid,signal.SIGTERM)
  try:status=child.wait(timeout=4)
  except subprocess.TimeoutExpired:os.killpg(child.pid,signal.SIGKILL);status=child.wait(timeout=4)
processes=subprocess.check_output(['/bin/ps','-axo','pid=,command='],text=True);needle='--user-data-dir='+str(owned)+'/'
remaining=[x.strip().split(maxsplit=1)[0] for x in processes.splitlines() if needle in x];leftovers=sorted(x.name for x in owned.iterdir())
if not leftovers:owned.rmdir()
receipt={'exitStatus':status,'outerBoundSeconds':105,'outerBoundExpired':expired,'elapsedMs':round((time.monotonic()-start)*1000,3),'rawBytes':raw.stat().st_size if raw.exists() else 0,'ownedProfileProcessesRemaining':remaining,'ownedTemporaryChildrenRemaining':leftovers,'ownedBrowserTempRemoved':not owned.exists()}
(out/'exit-cleanup.json').write_text(json.dumps(receipt,indent=2)+'\n');print(json.dumps(receipt))
