# Keyboard recovery v1

This synthetic probe loads the actual unpacked extension in a fresh Chromium profile and serves a local fixture containing a previous control, textarea and next control. It verifies focus position, preserved text, palette visibility and host Enter submissions separately. Baseline source is c231d5c. The candidate changes empty-result Tab navigation and recovery hint.

Build a selected revision in an isolated checkout, then run the same probe against each dist directory.

```sh
node .product/evaluations/keyboard-recovery-v1/run.mjs /path/to/dist /tmp/keyboard-result.json "$PWD"
```

The final argument locates installed Playwright modules and defaults to the current directory. The runner removes its profile and closes the local server. It avoids system clipboard operations. Recorded before and after files cover loaded misses with Tab, Shift+Tab, Enter, Escape, and matching Tab insertion. A synthetic host Enter counter reveals accidental submission. Unit scenarios separately cover active composition and pending first load. Other host focus policies and native IMEs need further evaluation.
