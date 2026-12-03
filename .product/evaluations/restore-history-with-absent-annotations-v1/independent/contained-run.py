import hashlib
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import tempfile
import time


def process_table():
    output = subprocess.check_output(["ps", "-ax", "-o", "pid=,pgid=,lstart=,command="], text=True)
    rows = [line.split(maxsplit=7) for line in output.splitlines()]
    return [(int(row[0]), int(row[1]), " ".join(row[2:7]), row[7]) for row in rows if len(row) == 8]


def collect_owners(rows, parent, owners):
    prefix = f"--user-data-dir={parent}/"
    for pid, group, started, command in rows:
        arguments = command.split()
        profile_flag = next((arg for arg in arguments if arg.startswith(prefix)), None)
        if profile_flag and "--remote-debugging-pipe" in arguments and "--headless" in arguments:
            owners[(pid, started)] = {"pid": pid, "group": group, "started": started, "profile": profile_flag.removeprefix("--user-data-dir=")}


def owned_still_live(rows, parent, launcher, owners):
    collect_owners(rows, parent, owners)
    groups = {launcher, *(owner["group"] for owner in owners.values())}
    return any((pid, started) in owners or group in groups for pid, group, started, _ in rows)


release_path = Path(sys.argv[1])
output = Path(sys.argv[2]).resolve()
release = json.loads(release_path.read_bytes())
arm = release["arm"]
if not release.get("runtimeAuthorized") or arm not in {"neutral", "baseline", "candidate"}:
    raise SystemExit("Exact contained release required")
for file, expected in release["observerHashes"].items():
    if hashlib.sha256(Path(file).read_bytes()).hexdigest() != expected:
        raise SystemExit(f"Released observer mismatch: {file}")

output.mkdir(mode=0o700)
parent = Path(tempfile.mkdtemp(prefix="pd096-owned-", dir="/tmp")).resolve()
runner = Path(__file__).parent / ("launch-check.mjs" if arm == "neutral" else "run.mjs")
raw = output / "raw.json"
command = ["node", str(runner), str(release_path), str(raw), str(parent)]
owners = {}
started = time.monotonic()
deadline = started + release["limits"]["outerMs"] / 1000
expired = False
with (output / "stdout.txt").open("xb") as stdout, (output / "stderr.txt").open("xb") as stderr:
    process = subprocess.Popen(command, stdout=stdout, stderr=stderr, start_new_session=True)
    while process.poll() is None and time.monotonic() < deadline:
        collect_owners(process_table(), parent, owners)
        time.sleep(0.1)
    if process.poll() is None:
        expired = True
        for sig in (signal.SIGTERM, signal.SIGKILL):
            if process.poll() is not None:
                break
            try:
                os.killpg(process.pid, sig)
                process.wait(timeout=0.5)
            except (ProcessLookupError, subprocess.TimeoutExpired):
                pass

quiescence_deadline = time.monotonic() + 5
live = owned_still_live(process_table(), parent, process.pid, owners)
while live and time.monotonic() < quiescence_deadline:
    time.sleep(0.1)
    live = owned_still_live(process_table(), parent, process.pid, owners)
residue = len(list(parent.rglob("*")))
if not live:
    shutil.rmtree(parent)
    time.sleep(0.3)
after_removal_live = owned_still_live(process_table(), parent, process.pid, owners)
bytes_read = raw.read_bytes() if raw.is_file() else b""
try:
    result = json.loads(bytes_read)
except ValueError:
    result = {}
profile = result.get("ownedProfile")
known_owner = any(owner["profile"] == profile for owner in owners.values())
finished = time.monotonic()
outer_deadline_met = finished <= deadline
contained = (process.returncode == 0 and not expired and outer_deadline_met and known_owner and not live and not after_removal_live
             and residue == 0 and not parent.exists())
evidence = (result.get("validity", {}).get("validRejectedBaselineEvidence") is True if arm == "baseline"
            else result.get("passed") is True)
report = {
    "arm": arm, "launcherPid": process.pid, "exitCode": process.returncode, "outerExpired": expired,
    "wallMs": round((finished - started) * 1000), "outerDeadlineMet": outer_deadline_met, "ownedParent": str(parent),
    "ownedBrowserIdentities": list(owners.values()), "identifiedExactProfile": known_owner,
    "liveBeforeRemoval": live, "residueBeforeRemoval": residue, "parentAbsentAfterRemoval": not parent.exists(),
    "liveAfterRemoval": after_removal_live, "contained": contained, "evidence": evidence,
    "rawBytes": len(bytes_read), "rawSha256": hashlib.sha256(bytes_read).hexdigest(), "passed": contained and evidence
}
(output / "containment.json").write_text(json.dumps(report, indent=2) + "\n")
print(json.dumps(report))
sys.exit(0 if report["passed"] else 1)
