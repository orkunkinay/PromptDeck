import datetime, hashlib, json, os, pathlib, shutil, subprocess, tempfile, time

root = pathlib.Path.cwd()
rev = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()


def git(*args):
    return subprocess.check_output(["git", *args], cwd=root)


state_bytes = git("show", rev + ":.product/rsi/state.json")
script_bytes = git("show", rev + ":scripts/product-rsi.mjs")
state = json.loads(state_bytes)
iterations = state["completed"] + ([state["active"]] if state.get("active") else [])
checkpoints = [c for i in iterations for c in i["checkpoints"]]
refs = [c["revision"] + ":" + c["evidence"] for c in checkpoints]
unique_refs = list(dict.fromkeys(refs))
ref_input = ("\n".join(refs) + "\n").encode()
blob_metadata = subprocess.check_output(
    ["git", "cat-file", "--batch-check=%(objectname) %(objecttype) %(objectsize)"],
    cwd=root,
    input=ref_input,
)
meta = [row.split() for row in blob_metadata.decode().splitlines()]
if len(meta) != len(refs) or any(len(r) != 3 or r[1] != "blob" for r in meta):
    raise RuntimeError("Unrecoverable checkpoint metadata")
entries = []
for raw in git("ls-tree", "-rlz", rev).split(b"\0"):
    if not raw:
        continue
    header, path = raw.split(b"\t", 1)
    fields = header.split()
    entries.append(
        {"path": path.decode(), "oid": fields[2].decode(), "size": int(fields[3])}
    )
roots = git("ls-tree", "--name-only", rev).decode().splitlines()
scoped = [p for p in roots if p not in [".product", ".agents"]]
snapshot = pathlib.Path(tempfile.mkdtemp(prefix="pd-rsi-read-only-observation-"))
report = {
    "revision": rev,
    "measuredAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    "git": git("--version").decode().strip(),
    "node": subprocess.check_output(["node", "--version"], text=True).strip(),
    "loadAverage": os.getloadavg(),
    "stateSha256": hashlib.sha256(state_bytes).hexdigest(),
    "scriptSha256": hashlib.sha256(script_bytes).hexdigest(),
    "completedIterations": len(state["completed"]),
    "activeIteration": state.get("active", {}).get("id")
    if state.get("active")
    else None,
    "checkpointCount": len(checkpoints),
    "uniqueRevisionPathCount": len(unique_refs),
    "uniqueBlobCount": len({r[0] for r in meta}),
    "checkpointPayloadBytesIncludingRepeats": sum(int(r[2]) for r in meta),
    "uniqueBlobPayloadBytes": sum({r[0]: int(r[2]) for r in meta}.values()),
    "trackedBlobs": len(entries),
    "uniqueTrackedBlobs": len({e["oid"] for e in entries}),
    "trackedPayloadBytes": sum(e["size"] for e in entries),
    "productBlobs": sum(e["path"].startswith(".product/") for e in entries),
    "productPayloadBytes": sum(
        e["size"] for e in entries if e["path"].startswith(".product/")
    ),
    "scopedArchiveTopLevelEntries": scoped,
    "samples": [],
}
try:
    (snapshot / "scripts").mkdir()
    (snapshot / ".product/rsi").mkdir(parents=True)
    (snapshot / "scripts/product-rsi.mjs").write_bytes(script_bytes)
    (snapshot / ".product/rsi/state.json").write_bytes(state_bytes)
    (snapshot / ".git").symlink_to(root / ".git", target_is_directory=True)

    def timed_check():
        start = time.perf_counter()
        r = subprocess.run(
            ["node", str(snapshot / "scripts/product-rsi.mjs"), "check"],
            cwd=snapshot,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        return {
            "kind": "existing-check",
            "seconds": time.perf_counter() - start,
            "status": r.returncode,
            "stdout": r.stdout.decode(),
            "stderr": r.stderr.decode(),
            "expectedEvidenceGitProcesses": len(checkpoints),
        }

    def timed_batch():
        start = time.perf_counter()
        r = subprocess.run(
            ["git", "cat-file", "--batch"],
            cwd=root,
            input=ref_input,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        offset = 0
        digests = []
        for c in checkpoints:
            end = r.stdout.index(b"\n", offset)
            header = r.stdout[offset:end].split()
            size = int(header[2])
            offset = end + 1
            body = r.stdout[offset : offset + size]
            offset += size
            if r.stdout[offset : offset + 1] != b"\n":
                raise RuntimeError("Invalid batch separator")
            offset += 1
            actual = hashlib.sha256(body).hexdigest()
            digests.append(actual)
            if header[1] != b"blob" or actual != c["sha256"]:
                raise RuntimeError("Batch evidence mismatch")
        if offset != len(r.stdout):
            raise RuntimeError("Unconsumed batch bytes")
        return {
            "kind": "scratch-batch-recovery-and-hash",
            "seconds": time.perf_counter() - start,
            "status": r.returncode,
            "recoveredCheckpointCount": len(digests),
            "hashesMatchAllCheckpoints": True,
            "payloadBytes": len(r.stdout),
            "evidenceGitProcesses": 1,
        }

    def timed_archive(scope):
        start = time.perf_counter()
        args = ["git", "archive", rev] + (["--", *scoped] if scope else [])
        p = subprocess.Popen(
            args, cwd=root, stdout=subprocess.PIPE, stderr=subprocess.PIPE
        )
        count = 0
        while True:
            b = p.stdout.read(1024 * 1024)
            if not b:
                break
            count += len(b)
        err = p.stderr.read()
        status = p.wait()
        return {
            "kind": "scoped-archive" if scope else "full-archive",
            "seconds": time.perf_counter() - start,
            "status": status,
            "archiveBytes": count,
            "stderr": err.decode(),
        }

    for sample in range(2):
        for method in [
            timed_check,
            timed_batch,
            lambda: timed_archive(sample == 1),
            lambda: timed_archive(sample != 1),
        ]:
            value = method()
            value["round"] = sample + 1
            report["samples"].append(value)
    report["committedStateUnchanged"] = (
        hashlib.sha256(git("show", rev + ":.product/rsi/state.json")).hexdigest()
        == report["stateSha256"]
    )
finally:
    shutil.rmtree(snapshot)
report["snapshotRemoved"] = True
pathlib.Path("/tmp/pd-rsi-observation.json").write_text(
    json.dumps(report, indent=2) + "\n"
)
print(
    json.dumps(
        {
            k: report[k]
            for k in [
                "revision",
                "checkpointCount",
                "uniqueRevisionPathCount",
                "uniqueBlobCount",
                "trackedBlobs",
                "trackedPayloadBytes",
                "productPayloadBytes",
                "samples",
            ]
        },
        indent=2,
    )
)
