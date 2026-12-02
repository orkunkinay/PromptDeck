#!/usr/bin/env python3
import hashlib
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import time

arguments = sys.argv[1:]
real_git = os.environ['PD066_REAL_GIT']
if not arguments or arguments[0] != 'cat-file' or 'blob' not in arguments:
    os.execv(real_git, [real_git, *arguments])

specification = os.environ['PD066_VALID_SPEC']
payload = subprocess.run([real_git, 'cat-file', 'blob', specification],
                         stdin=subprocess.DEVNULL, capture_output=True, check=True).stdout
mode = os.environ['PD066_CHILD_MODE']
trace_path = Path(os.environ['PD066_TRACE'])
receipt = {'pid': os.getpid(), 'args': arguments, 'mode': mode,
           'validBytes': len(payload), 'validSha256': hashlib.sha256(payload).hexdigest()}
trace_path.write_text(json.dumps(receipt) + '\n')
if mode == 'nonzero':
    sys.stdout.buffer.write(payload)
    sys.stdout.buffer.flush()
    receipt.update({'writtenBytes': len(payload), 'exitStatus': 7})
    trace_path.write_text(json.dumps(receipt) + '\n')
    sys.stderr.write('Synthetic Git failure after complete valid stdout.\n')
    sys.exit(7)
if mode == 'oversized':
    remaining = 4 * 1024 * 1024 + 1
    written = 0
    try:
        while remaining:
            chunk = b'X' * min(65536, remaining)
            sys.stdout.buffer.write(chunk)
            sys.stdout.buffer.flush()
            written += len(chunk)
            remaining -= len(chunk)
    except BrokenPipeError:
        receipt['brokenPipe'] = True
    receipt['writtenBytes'] = written
    trace_path.write_text(json.dumps(receipt) + '\n')
    os._exit(0)
if mode == 'timeout':
    sys.stdout.buffer.write(payload[:4096])
    sys.stdout.buffer.flush()
    receipt['writtenBytes'] = 4096
    trace_path.write_text(json.dumps(receipt) + '\n')
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    time.sleep(10)
    receipt['unexpectedSleepCompletion'] = True
    trace_path.write_text(json.dumps(receipt) + '\n')
    sys.exit(0)
raise RuntimeError('Unknown synthetic Git mode')
