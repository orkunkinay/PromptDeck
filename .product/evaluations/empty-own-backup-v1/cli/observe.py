"""Observe CLI previews of the two exact browser-exported O105 files."""

import base64
import hashlib
import json
import os
from pathlib import Path
import selectors
import signal
import subprocess
import sys
import tempfile
import time


def sha(data):
    return hashlib.sha256(data).hexdigest()


def encoded(data):
    return base64.b64encode(data).decode("ascii")


def snapshot(root):
    entries = {}
    for item in sorted(root.rglob("*")):
        entry = {"kind": "directory" if item.is_dir() else "file"}
        if item.is_symlink():
            raise ValueError("Unexpected symlink in owned CLI scope")
        if item.is_file():
            stat = item.stat()
            entry.update(size=stat.st_size, mtimeNs=stat.st_mtime_ns, sha256=sha(item.read_bytes()))
        entries[str(item.relative_to(root))] = entry
    return entries


def run_cli(arguments, env, root, record):
    started = time.monotonic()
    deadline = started + 5
    byte_cap = 65536
    with subprocess.Popen(arguments, cwd=root, env=env, stdin=subprocess.DEVNULL,
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True) as child:
        record.update(pid=child.pid, arguments=arguments)
        streams = {"stdout": bytearray(), "stderr": bytearray()}
        with selectors.DefaultSelector() as ready:
            ready.register(child.stdout, selectors.EVENT_READ, "stdout")
            ready.register(child.stderr, selectors.EVENT_READ, "stderr")
            while ready.get_map():
                interval = deadline - time.monotonic()
                if interval <= 0:
                    record["fault"] = "subprocess deadline"
                    break
                for key, _ in ready.select(interval):
                    stream = streams[key.data]
                    data = os.read(key.fd, min(4096, byte_cap + 1 - len(stream)))
                    stream.extend(data)
                    if not data:
                        ready.unregister(key.fileobj)
                    if len(stream) > byte_cap:
                        record["fault"] = key.data + " cap"
                        break
                if record.get("fault"):
                    break
        if not record.get("fault"):
            try:
                child.wait(timeout=max(0, deadline - time.monotonic()))
            except subprocess.TimeoutExpired:
                record["fault"] = "subprocess deadline"
        if record.get("fault"):
            try:
                os.killpg(child.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            child.wait(timeout=1)
        out, err = (bytes(streams[name]) for name in ("stdout", "stderr"))
        record.update(exit=child.returncode, stdout=encoded(out), stderr=encoded(err),
                      elapsedMs=round((time.monotonic() - started) * 1000))
        if record.get("fault"):
            raise ValueError("CLI subprocess observation stopped: " + record["fault"])
    return out, err


def observe(release, raw):
    node = Path(release["node"]).resolve(strict=True)
    bundle = Path(release["bundle"]).resolve(strict=True)
    if (release.get("runtimeAuthorized") is not True or sha(node.read_bytes()) != release["nodeSha256"]
            or sha(bundle.read_bytes()) != release["bundleSha256"]
            or sha(Path(__file__).read_bytes()) != release["observerSha256"]):
        raise ValueError("Exact executable, package and observer release required")

    inputs = []
    for kind in ("populated", "empty"):
        item = release["exports"][kind]
        data = Path(item["path"]).read_bytes()
        if len(data) > 262144 or sha(data) != item["sha256"]:
            raise ValueError("Exact bounded browser export required")
        parsed = json.loads(data)
        prompts, settings = parsed["data"]["prompts"], parsed["data"]["settings"]
        if (parsed["kind"] != "promptdeck.backup" or parsed["schemaVersion"] != 1 or
                not isinstance(prompts, list) or (bool(prompts) != (kind == "populated")) or
                settings.get("trigger") != item["savedTrigger"]):
            raise ValueError("Unexpected browser export envelope")
        inputs.append((kind, data, len(prompts), settings))

    scope = tempfile.TemporaryDirectory(prefix="promptdeck-o105-owned-", dir="/tmp")
    try:
        root = Path(scope.name).resolve()
        raw["ownedRoot"] = str(root)
        for name in ("home", "tmp", "store"):
            (root / name).mkdir(mode=0o700)
        for kind, data, _, _ in inputs:
            (root / (kind + ".json")).write_bytes(data)
        env = {"HOME": str(root / "home"), "TMPDIR": str(root / "tmp"), "PATH": str(node.parent),
               "LANG": "C", "TZ": "UTC", "NO_COLOR": "1"}
        library = root / "store/library.json"
        command = [str(node), str(bundle), "--library", str(library)]
        setup = raw["setup"] = {}
        out, err = run_cli([*command, "list", "--json"], env, root, setup)
        if setup["exit"] != 0 or err or not json.loads(out) or not library.is_file():
            raise ValueError("Owned seeded destination could not be confirmed")
        stored = library.read_bytes()
        raw["libraryBefore"] = encoded(stored)
        before = snapshot(root)
        for kind, data, count, settings in inputs:
            case = {"id": kind, "sourceSha256": sha(data), "sourcePromptCount": count,
                    "sourceSettings": settings, "destinationBefore": before, "process": {}}
            raw["cases"].append(case)
            out, err = run_cli([*command, "import", str(root / (kind + ".json")), "--mode", "merge-update",
                                "--dry-run", "--json"], env, root, case["process"])
            case["destinationAfter"] = snapshot(root)
            case["storeExact"] = case["destinationAfter"] == before and library.read_bytes() == stored
            case["summary"] = json.loads(out) if case["process"]["exit"] == 0 and out else None
            case["exactRefusal"] = case["process"]["exit"] == 1 and out == b"" and err == b"This backup is empty.\n"
            preview = case["summary"]
            case["validPreview"] = (case["process"]["exit"] == 0 and not err and isinstance(preview, dict) and
                                    preview.get("mode") == "merge-update" and preview.get("promptCount") == count and
                                    preview.get("settingsIncluded") is True and preview.get("settingsChangeCount", 0) >= 1)
            if not case["storeExact"] or (kind == "populated" and not case["validPreview"]):
                raise ValueError("CLI destination changed or populated preview control failed")
        empty = raw["cases"][-1]
        raw["outcome"] = ("exact-empty-refusal" if empty["exactRefusal"] else
                          "empty-preview" if empty["validPreview"] else "other-observed-outcome")
    finally:
        scope.cleanup()
        raw["ownedRootAbsent"] = not Path(scope.name).exists()


def main():
    release_path, output_path = map(Path, sys.argv[1:])
    release = json.loads(release_path.read_bytes())
    raw = {"kind": "Exact browser exports through the CLI dry-run", "cases": [],
           "releaseSha256": sha(release_path.read_bytes()), "outcome": "incomplete"}
    try:
        observe(release, raw)
    except (OSError, ValueError, KeyError, TypeError, subprocess.TimeoutExpired) as error:
        raw["fault"] = str(error)
    payload = (json.dumps(raw, indent=2) + "\n").encode()
    if len(payload) > 1048576:
        raw = {"outcome": "incomplete", "fault": "raw byte cap", "rawBytes": len(payload),
               "unwrittenSha256": sha(payload), "ownedRoot": raw.get("ownedRoot"),
               "ownedRootAbsent": raw.get("ownedRootAbsent"), "releaseSha256": raw["releaseSha256"]}
        payload = (json.dumps(raw, indent=2) + "\n").encode()
    with output_path.open("xb") as output:
        output.write(payload)
    return 0 if raw["outcome"] != "incomplete" and raw["ownedRootAbsent"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
