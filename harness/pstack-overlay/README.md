# pstack Claude Code overlay

Files under `claude-code/` are additions to the generated `harness/pstack/claude-code/` tree that only Claude Code uses. `node scripts/generate-pstack-harness-trees.mjs` copies each file to the same path in the tree and fails when a path clashes with a pstack file. Cursor ships `pstack/`, so nothing here belongs there.

- `claude-code/hooks/` holds the pstack hooks. Claude Code registers them from `hooks/hooks.json` in the plugin root.
- `claude-code/agents/pstack-reader.md` is the read-only delegate that the hooks guard.
- `claude-code/skills/` holds `control-cli`, `control-ui`, `deslop`, and `verify-this`, copied from `cursor-team-kit/skills`.
- `tests/` holds the hook tests. The tree does not ship them. After you regenerate the tree, run `node --test harness/pstack-overlay/tests` and `bash harness/pstack-overlay/tests/smoke.sh`.

A plugin cannot set environment variables. The `TaskCreate` and `TaskUpdate` tools that the reminders name need `CLAUDE_CODE_ENABLE_TODO_TOOLS=1` in the user's environment or settings. Without it, the reminders tell the agent to use `TodoWrite` instead.

NOTICE. The hooks are adapted from Evan Batten's pstack-for-cc (https://github.com/EvanBatten/pstack-for-cc), under the MIT License.
