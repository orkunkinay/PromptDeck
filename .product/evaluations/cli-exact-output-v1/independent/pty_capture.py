"""Capture native terminal output without terminal newline translation."""

import base64
import json
import os
import pty
import subprocess
import sys
import termios
import threading

node, cli, library = sys.argv[1:]
results = []

for exact in [False, True]:
    master, slave = pty.openpty()
    attributes = termios.tcgetattr(slave)
    attributes[1] &= ~termios.OPOST
    termios.tcsetattr(slave, termios.TCSANOW, attributes)

    process = subprocess.Popen(
        [node, cli, "--library", library, "print", "/bytes"]
        + (["--exact"] if exact else []),
        stdin=slave,
        stdout=slave,
        stderr=subprocess.PIPE,
    )
    os.close(slave)
    chunks = []

    def read_output():
        # Drain while the child runs: reading only after exit can lose queued
        # terminal output on macOS when the final slave handle closes.
        while True:
            try:
                chunk = os.read(master, 65536)
                if not chunk:
                    break
                chunks.append(chunk)
            except OSError:
                break

    reader = threading.Thread(target=read_output)
    reader.start()
    try:
        _, stderr = process.communicate(timeout=3)
        reader.join(timeout=1)
        results.append(
            {
                "exact": exact,
                "status": process.returncode,
                "stdoutBase64": base64.b64encode(b"".join(chunks)).decode(),
                "stderr": stderr.decode(),
            }
        )
    except subprocess.TimeoutExpired:
        process.kill()
        process.communicate()
        results.append({"timeout": True})
    finally:
        os.close(master)

print(json.dumps(results))
