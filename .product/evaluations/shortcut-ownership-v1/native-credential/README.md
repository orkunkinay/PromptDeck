# Native command while a synthetic credential field is focused

Run the sibling `native-credential.mjs <extension-dist> <revision> <output-prefix>`
from the repository. Verify the exact disposable Chromium application, unique
test window title and localhost target before sending native keys. Record a
settled counter baseline, focus the synthetic password and press the assigned
native key. Close the new manager, return to the synthetic host and repeat
while the one-time-code input is focused. Each action produces one worker
command and opens one manager. Create the prefix with the `-stop` suffix
to close the disposable test and remove its profile.

The initial run recorded one ordinary content-script startup request before
the credential interaction. The repeated run settled startup and recorded a
zero baseline before focus. The measured native actions then produced zero
additional renderer reads, library loads, uses, clipboard calls or settings
messages. Both initial snapshots remain available alongside the repeated data.
