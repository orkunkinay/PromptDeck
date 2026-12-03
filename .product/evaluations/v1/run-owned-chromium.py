"""Run one pinned headless observer and verify its exact owned resources."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import tempfile
import time


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def process_table():
    output = subprocess.check_output(["ps", "-ax", "-o", "pid=,pgid=,lstart=,command="], text=True)
    rows = [line.split(maxsplit=7) for line in output.splitlines()]
    return [(int(row[0]), int(row[1]), " ".join(row[2:7]), row[7].split()) for row in rows if len(row) == 8]


def owned_live(rows, parent, launcher, browser_identities):
    profile_prefix = f"--user-data-dir={parent}/"
    for pid, group, started, arguments in rows:
        flag = next((arg for arg in arguments if arg.startswith(profile_prefix)), None)
        if flag and "--headless" in arguments and "--remote-debugging-pipe" in arguments:
            browser_identities[(pid, started)] = {
                "pid": pid, "group": group, "started": started,
                "profile": flag.removeprefix("--user-data-dir=")
            }
    groups = {launcher, *(owner["group"] for owner in browser_identities.values())}
    return any((pid, started) in browser_identities or group in groups for pid, group, started, _ in rows)


def settle_launcher(launcher):
    for sig in (signal.SIGTERM, signal.SIGKILL):
        if launcher.poll() is not None:
            return
        try:
            os.killpg(launcher.pid, sig)
            launcher.wait(timeout=0.5)
        except (ProcessLookupError, subprocess.TimeoutExpired):
            pass


def reported_profiles(raw):
    saved = [case.get("profilePath") for case in raw.get("cases", [])]
    if raw.get("ownedProfile"):
        saved.append(raw["ownedProfile"])
    return saved


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("release", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    release = json.loads(args.release.read_bytes())
    supervisor = release["supervisor"]
    runner = Path(supervisor["runner"])
    if (release.get("runtimeAuthorized") is not True or sha256(Path(__file__).read_bytes()) != supervisor["sha256"]
            or sha256(runner.read_bytes()) != supervisor["runnerSha256"]):
        raise SystemExit("Exact supervisor and runtime release required")

    output = args.output.resolve()
    output.mkdir(mode=0o700)
    parent = Path(tempfile.mkdtemp(prefix="promptdeck-owned-", dir="/tmp")).resolve()
    raw_path = output / "raw.json"
    command = ["node", str(runner), str(args.release), str(raw_path), str(parent)]
    owner_identities = {}
    started = time.monotonic()
    limit_ms = release["limits"]["outerMs"]
    deadline = started + limit_ms / 1000
    interrupted = False

    with (output / "stdout.txt").open("xb") as stdout, (output / "stderr.txt").open("xb") as stderr:
        launcher = subprocess.Popen(command, stdout=stdout, stderr=stderr, start_new_session=True)
        try:
            while launcher.poll() is None and time.monotonic() < deadline:
                owned_live(process_table(), parent, launcher.pid, owner_identities)
                time.sleep(0.1)
        except KeyboardInterrupt:
            interrupted = True
        expired = launcher.poll() is None and not interrupted
        if launcher.poll() is None:
            settle_launcher(launcher)

    cleanup_deadline = time.monotonic() + 5
    live_before = owned_live(process_table(), parent, launcher.pid, owner_identities)
    while live_before and time.monotonic() < cleanup_deadline:
        time.sleep(0.1)
        live_before = owned_live(process_table(), parent, launcher.pid, owner_identities)
    residue = len(list(parent.rglob("*")))
    if not live_before:
        shutil.rmtree(parent)
        time.sleep(0.3)
    live_after = owned_live(process_table(), parent, launcher.pid, owner_identities)
    finished = time.monotonic()

    raw_bytes = raw_path.read_bytes() if raw_path.is_file() else b""
    try:
        raw = json.loads(raw_bytes)
    except ValueError:
        raw = {}
    profiles = reported_profiles(raw)
    observed = {owner["profile"] for owner in owner_identities.values()}
    exact_profiles = (bool(profiles) and None not in profiles and len(set(profiles)) == len(profiles)
                      and len(owner_identities) == len(profiles) and set(profiles) == observed)
    contained = (exact_profiles and not expired and not interrupted and finished <= deadline
                 and not live_before and not live_after and residue == 0 and not parent.exists())
    receipt = {
        "command": command, "wrapperPid": launcher.pid, "exitCode": launcher.returncode,
        "outerMs": limit_ms, "wallMs": round((finished - started) * 1000), "outerDeadlineMet": finished <= deadline,
        "outerExpired": expired, "interrupted": interrupted, "ownedParent": str(parent),
        "exactProfileIdentities": list(owner_identities.values()), "allObservedProfilesMatched": exact_profiles,
        "liveBeforeRemoval": live_before, "residueBeforeRemoval": residue,
        "ownedParentAbsentAfterRemoval": not parent.exists(), "liveAfterRemoval": live_after,
        "contained": contained, "outcome": raw.get("outcome"), "rawBytes": len(raw_bytes), "rawSha256": sha256(raw_bytes)
    }
    (output / "containment.json").write_text(json.dumps(receipt, indent=2) + "\n")
    print(json.dumps(receipt), flush=True)
    return 0 if contained and launcher.returncode == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
