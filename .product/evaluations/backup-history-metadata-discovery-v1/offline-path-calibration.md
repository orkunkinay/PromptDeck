# Offline archive path calibration

The original preflight stopped building the inert handler because its exact dependency map used `/tmp` while esbuild resolved the same source archive to `/private/tmp`. The original observer and fixture remain in `a5b9652`; first stderr and exit-1 containment are preserved. No fixture File parsing, handler invocation, browser or packaged CLI ran before this fault.

The corrected observer canonicalizes only the already-verified source archive via realpath before constructing source/dependency maps. Exact Git/archive comparison, exactly two inert substitutions, original fixtures and outcomes remain required. A report now persists a caught offline error as well as successful cases. This is an observer setup correction, not a product modification or relaxed validation rule. The coordinator authorized one separately named corrected offline attempt; browser and packaged CLI remain unreleased.
