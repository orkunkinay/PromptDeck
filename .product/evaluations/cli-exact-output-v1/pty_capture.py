import base64
import errno
import json
import os
import pty
import select
import subprocess
import sys
import termios
import time

request = json.load(sys.stdin)
master, slave = pty.openpty()
attributes = termios.tcgetattr(slave)
attributes[1] &= ~termios.OPOST
attributes[3] &= ~(termios.ECHO | termios.ECHONL)
termios.tcsetattr(slave, termios.TCSANOW, attributes)
configuration = {
    "stdoutIsTty": os.isatty(slave),
    "outputPostProcessing": bool(termios.tcgetattr(slave)[1] & termios.OPOST),
}
process = subprocess.Popen(request["argv"], stdin=slave, stdout=slave, stderr=subprocess.PIPE)
os.close(slave)
output = bytearray()
deadline = time.monotonic() + 10
try:
    while True:
        if time.monotonic() > deadline:
            process.kill()
            raise TimeoutError("Isolated CLI PTY process did not exit")
        ready, _, _ = select.select([master], [], [], 0.2)
        if not ready:
            if process.poll() is not None:
                break
            continue
        try:
            chunk = os.read(master, 65536)
        except OSError as error:
            if error.errno == errno.EIO:
                break
            raise
        if not chunk:
            break
        output.extend(chunk)
    status = process.wait(timeout=5)
    errors = process.stderr.read()
    print(json.dumps({
        **configuration,
        "status": status,
        "stdoutBase64": base64.b64encode(output).decode("ascii"),
        "stderrBase64": base64.b64encode(errors).decode("ascii"),
    }))
finally:
    os.close(master)
    if process.poll() is None:
        process.kill()
        process.wait()
