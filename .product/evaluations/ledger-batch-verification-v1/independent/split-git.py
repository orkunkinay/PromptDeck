#!/usr/bin/env python3
import json
import os
from pathlib import Path
import subprocess
import sys

real_git = os.environ['PD050_REAL_GIT']
arguments = sys.argv[1:]
if not arguments or arguments[0] != 'cat-file':
    os.execv(real_git, [real_git, *arguments])
requests = sys.stdin.buffer.read()
result = subprocess.run([real_git, *arguments], input=requests, capture_output=True)
terminator = b'\x00' if '-z' in arguments or '-Z' in arguments else b'\n'
trace = {'args': arguments, 'requestCount': requests.count(terminator),
         'stdoutBytes': len(result.stdout), 'status': result.returncode}
with Path(os.environ['PD050_TRACE']).open('a') as stream:
    stream.write(json.dumps(trace) + '\n')
try:
    sys.stdout.buffer.write(result.stdout)
    sys.stdout.buffer.flush()
    sys.stderr.buffer.write(result.stderr)
    sys.stderr.buffer.flush()
except BrokenPipeError:
    os._exit(1)
sys.exit(result.returncode)
