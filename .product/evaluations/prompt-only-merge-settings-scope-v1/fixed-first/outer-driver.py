import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import time

workspace = Path.cwd()
root = Path(sys.argv[1]).resolve(strict=True)
release = json.loads(Path(sys.argv[2]).read_text())
owned_temp = root / 'owned-browser-temp'
owned_temp.mkdir()
observation = root / 'first.raw.json'
observer = root / 'observer' / 'run.mjs'
command = [sys.argv[3], str(observer), release['archive'], release['candidateSource'],
           release['optionsSha256'], release['chromiumExecutableSha256'], str(observation)]
environment = dict(os.environ, TMPDIR=str(owned_temp))
started = time.monotonic()
expired = False
with (root / 'first.stdout').open('xb') as output, (root / 'first.stderr').open('xb') as error:
    child = subprocess.Popen(command, cwd=workspace, env=environment, stdin=subprocess.DEVNULL,
                             stdout=output, stderr=error, start_new_session=True)
    try:
        status = child.wait(timeout=105)
    except subprocess.TimeoutExpired:
        expired = True
        os.killpg(child.pid, signal.SIGTERM)
        try:
            status = child.wait(timeout=4)
        except subprocess.TimeoutExpired:
            os.killpg(child.pid, signal.SIGKILL)
            status = child.wait(timeout=4)

processes = subprocess.check_output(['/bin/ps', '-axo', 'pid=,command='], text=True)
needle = f'--user-data-dir={owned_temp}/'
remaining = [line.strip().split(maxsplit=1)[0] for line in processes.splitlines() if needle in line]
leftovers = sorted(path.name for path in owned_temp.iterdir())
if not leftovers:
    owned_temp.rmdir()
receipt = {'kind': 'First owned O90 fixed process and cleanup receipt', 'exitStatus': status,
           'outerBoundSeconds': 105, 'outerBoundExpired': expired,
           'elapsedMs': round((time.monotonic() - started) * 1000, 3),
           'rawBytes': observation.stat().st_size if observation.exists() else 0,
           'ownedProfileProcessesRemaining': remaining, 'ownedTemporaryChildrenRemaining': leftovers,
           'ownedBrowserTempRemoved': not owned_temp.exists()}
with (root / 'first.exit.json').open('x') as output:
    json.dump(receipt, output, indent=2)
    output.write('\n')
print(json.dumps(receipt, indent=2))
