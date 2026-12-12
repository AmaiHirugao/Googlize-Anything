# Googlize Anything Safety Rules

- When applying Google Design System transformations via `/googlize` or `googlize` CLI, never manually edit files or embedded elements classified as `excluded` (`<canvas>`, WebGL/Three.js loops, procedural generators, `.glsl` shaders, `dist/**`, minified bundles).
- Always rely on `googlize` CLI's deterministic planner (`@googlize/core`) so CLI executions and `/googlize` plugin executions produce identical plans, palettes, and diffs.
- After modifying files, verify that `zeroExcludedModified`, `convergenceBound`, `syntaxValid`, `idempotent`, and `reducedMotionSupported` all pass.
