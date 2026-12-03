"""Verify an approved CLI observer's owned process group and cleanup."""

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


def digest(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def live(pid, group=False):
    try:
        (os.killpg if group else os.kill)(pid, 0)
    except ProcessLookupError:
        return False
    return True


def recorded_pids(raw):
    records = []
    for case in raw.get("cases", []):
        records.extend(case.get("processes", []))
        records.extend(case.get("editorInvocations", []))
        records.append(case.get("activeEditorProcess", {}))
    return sorted({p["pid"] for p in records if isinstance(p.get("pid"), int) and p["pid"] > 0})


def execute(release_file, output):
    release = json.loads(release_file.read_bytes())
    pin = release["supervisor"]
    runner = Path(pin["runner"])
    node = Path(pin["node"])
    if (release.get("runtimeAuthorized") is not True or release["limits"]["outerMs"] != 105000
            or digest(Path(__file__)) != pin["sha256"] or digest(runner) != pin["runnerSha256"]
            or digest(node) != release["nodeSha256"]):
        raise SystemExit("Exact runtime release and supervisor required")

    output.mkdir(mode=0o700)
    home = output / "home"
    home.mkdir(mode=0o700)
    root = Path(tempfile.mkdtemp(prefix="promptdeck-owned-", dir="/tmp")).resolve()
    raw_path = output / "raw.json"
    command = [str(node), str(runner), str(release_file), str(raw_path), str(root)]
    started = time.monotonic()
    limit = release["limits"]["outerMs"] / 1000
    expired = False
    interrupted = False
    with (output / "stdout.txt").open("xb") as stdout, (output / "stderr.txt").open("xb") as stderr:
        child = subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=stdout, stderr=stderr,
                                 env={"HOME": str(home), "TMPDIR": str(home), "PATH": "/usr/bin:/bin", "LANG": "C.UTF-8"},
                                 start_new_session=True)
        try:
            child.wait(timeout=limit)
        except subprocess.TimeoutExpired:
            expired = True
        except KeyboardInterrupt:
            interrupted = True
        if expired or interrupted:
            for sig in (signal.SIGTERM, signal.SIGKILL):
                try:
                    os.killpg(child.pid, sig)
                    child.wait(timeout=1)
                except (ProcessLookupError, subprocess.TimeoutExpired):
                    pass
                if not live(child.pid, group=True):
                    break

    raw_bytes = raw_path.read_bytes() if raw_path.is_file() else b""
    try:
        raw = json.loads(raw_bytes)
    except ValueError:
        raw = {}
    pids = recorded_pids(raw)
    group_live = live(child.pid, group=True)
    live_pids = [pid for pid in pids if live(pid)]
    root_reported = raw.get("ownedRoot") == str(root)
    if not group_live and not live_pids:
        shutil.rmtree(root)
    group_after = live(child.pid, group=True)
    pids_after = [pid for pid in pids if live(pid)]
    elapsed = time.monotonic() - started
    contained = (root_reported and not group_live and not group_after and not live_pids and not pids_after
                 and not root.exists() and not expired and not interrupted and elapsed <= limit)
    receipt = {"command": command, "pid": child.pid, "exitCode": child.returncode, "wallMs": round(elapsed * 1000),
               "outerDeadlineMet": elapsed <= limit, "outerExpired": expired, "interrupted": interrupted,
               "ownedRoot": str(root), "exactRootReported": root_reported, "recordedPids": pids,
               "groupLiveBeforeRemoval": group_live, "livePidsBeforeRemoval": live_pids,
               "ownedRootAbsentAfterRemoval": not root.exists(), "groupLiveAfterRemoval": group_after,
               "livePidsAfterRemoval": pids_after, "contained": contained, "rawBytes": len(raw_bytes),
               "rawSha256": hashlib.sha256(raw_bytes).hexdigest()}
    (output / "containment.json").write_text(json.dumps(receipt, indent=2) + "\n")
    print(json.dumps(receipt), flush=True)
    return 0 if contained and child.returncode == 0 else 1


if __name__ == "__main__":
    raise SystemExit(execute(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()))
