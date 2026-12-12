---
name: googlize
description: >-
  Run Googlize Anything CLI commands directly from chat via `/googlize ...` to transform
  Web sites or browser games into the Google AI-Era (2025-2026) Design System, customize
  palette shift colors (`-p #HEX`), enable Google Rainbow Wave (`-p`), preview diffs/palettes,
  check status, verify invariants, or revert safely. Use whenever the user invokes `/googlize`
  or asks to run Googlize on a path.
---

# `/googlize` Command Skill

This skill maps `/googlize <args...>` slash commands 1-to-1 to the `googlize` CLI so that every CLI command and option works identically from chat.

## Supported Command Grammar

### Core Direct Commands
- `/googlize "<PATH>"` — Safely Googlize the target directory or single HTML file (creates backup + runs automatic verification).
- `/googlize -p #COLOR "<PATH>"` — Override the palette's `shift` color with any `#RGB` / `#RRGGBB` HEX color and Googlize.
- `/googlize -p "<PATH>"` — Switch hue-shift-based dynamic components (input bars, energy animations, focal CTA press bloom) to the Google 4-color Rainbow Wave.

### Full Subcommands
- `/googlize scan "<PATH>" [--json] [--out <file>] [--no-embedded] [--exclude <glob>]`
- `/googlize plan "<PATH>" [-p [#HEX]] [-k <#HEX>] [-m utility|dialogue] [-c light|dark] [-t <theme>] [--json]`
- `/googlize diff "<PATH>" [-p [#HEX]] [-k <#HEX>] [-m utility|dialogue] [-c light|dark] [-t <theme>] [--json]`
- `/googlize palette "<PATH>" [-p [#HEX]] [-k <#HEX>] [-c light|dark] [-t <theme>] [--json]`
- `/googlize apply "<PATH>" [--dry-run] [--write] [-p [#HEX]] [-k <#HEX>] [--backup-dir <dir>] [--json]`
- `/googlize verify "<PATH>" [--strict] [--backup-dir <dir>] [--json]`
- `/googlize revert "<PATH>" [-y|--yes] [--backup-dir <dir>] [--json]`
- `/googlize status "<PATH>" [--backup-dir <dir>] [--json]`
- `/googlize init ["<PATH>"] [--force] [-p [#HEX]] [-k <#HEX>] [-m utility|dialogue] [-c light|dark] [--json]`
- `/googlize --help` / `/googlize --version`

## Execution Procedure

1. **Locate the `googlize` executable** in this priority order:
   1. `command -v googlize` (if installed globally via `npm install -g`)
   2. `$GOOGLIZE_BIN` (optional user-configured executable path)
   3. `./packages/cli/bin/googlize.mjs` or `./Drop/packages/cli/bin/googlize.mjs` in the current workspace
   4. If none found, instruct the user to install the CLI (`npm install -g github:AmaiHirugao/Googlize-Anything`) or run from a cloned Googlize-Anything repository.
2. **Preserve the user's exact arguments** after `/googlize` (keep quotes around paths with spaces, keep `-p #HEX` vs `-p` distinction intact) and run:
   ```bash
   GOOGLIZE_CMD="$(command -v googlize 2>/dev/null || true)"
   if [ -z "$GOOGLIZE_CMD" ] && [ -n "${GOOGLIZE_BIN:-}" ] && [ -f "$GOOGLIZE_BIN" ]; then
     GOOGLIZE_CMD="node \"$GOOGLIZE_BIN\""
   fi
   if [ -z "$GOOGLIZE_CMD" ]; then
     for cand in "./packages/cli/bin/googlize.mjs" "./Drop/packages/cli/bin/googlize.mjs"; do
       if [ -f "$cand" ]; then GOOGLIZE_CMD="node \"$cand\""; break; fi
     done
   fi
   eval "$GOOGLIZE_CMD <user arguments>"
   ```
3. **Verify & Report**:
   - Report the resulting `Plan ID`, `Palette / Wave` mode (`Hue-Shift`, `Custom Shift (#HEX)`, or `Google Rainbow Wave`), updated files, protected excluded count, backup path (for rollback via `/googlize revert "<PATH>" -y`), and `Verify` status.
   - Never manually patch `excluded` files (`<canvas>`, game loops, GLSL shaders, minified bundles).
   - If the command exits non-zero (e.g., invalid HEX color or missing path), surface the exact error and suggest the corrected `/googlize` syntax.
