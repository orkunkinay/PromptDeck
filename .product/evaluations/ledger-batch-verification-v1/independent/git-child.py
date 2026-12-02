#!/usr/bin/env python3
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys

real_git = os.environ['PD050_REAL_GIT']
arguments = sys.argv[1:]
if not arguments or arguments[0] != 'cat-file':
    os.execv(real_git, [real_git, *arguments])

specification = os.environ['PD050_VALID_SPEC']
payload = subprocess.run(
    [real_git, 'cat-file', 'blob', specification],
    stdin=subprocess.DEVNULL, capture_output=True, check=True
).stdout
object_id = subprocess.run(
    [real_git, 'rev-parse', '--verify', specification],
    stdin=subprocess.DEVNULL, capture_output=True, check=True
).stdout.strip()
batch = any(argument.startswith('--batch') for argument in arguments)
metadata_only = any(argument.startswith('--batch-check') for argument in arguments)
first_request_byte = sys.stdin.buffer.read(1) if batch else b''
delimiter = b'\x00' if '-Z' in arguments else b'\n'
if batch:
    reply = object_id + b' blob ' + str(len(payload)).encode() + delimiter
    if not metadata_only:
        reply += payload + delimiter
else:
    reply = payload
mode = os.environ['PD050_CHILD_MODE']
if mode == 'truncate':
    reply = reply[:-1]
elif mode == 'trailing':
    reply += b'UNREQUESTED\x00\n'
trace = {
    'args': arguments, 'batch': batch, 'metadataOnly': metadata_only,
    'mode': mode, 'firstRequestByteHex': first_request_byte.hex(), 'bytes': len(reply),
    'replySha256': hashlib.sha256(reply).hexdigest()
}
with Path(os.environ['PD050_TRACE']).open('a') as stream:
    stream.write(json.dumps(trace) + '\n')
sys.stdout.buffer.write(reply)
sys.stdout.buffer.flush()
if mode == 'nonzero':
    sys.stderr.write('Synthetic Git child exited after returning valid object bytes.\n')
    sys.exit(7)
