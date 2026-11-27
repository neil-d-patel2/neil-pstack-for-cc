# pstack harness tree

This folder is generated from `pstack/skills`, `pstack/agents`, `pstack/docs/guide`, `pstack/docs/harness/claude-code.md`, `pstack/README.md`, `pstack/LICENSE`, and `pstack/plugin.json`. Do not edit it by hand.

The generator also copies every file in `harness/pstack-overlay/claude-code/` to the same path in `claude-code/`. Those files, such as the hooks in `hooks/`, are for Claude Code only. A file whose path clashes with a pstack file fails the generator. `harness/pstack-overlay/README.md` describes the overlay and how to test it.

Cursor uses `pstack/` directly, and Claude Code installs `claude-code/`. The tree leaves out the rest of `pstack/`, such as `pstack/automations` and `pstack/assets`. A relative link to a pstack file that the tree leaves out points at that file on GitHub `main` instead.

After editing those sources, run `node scripts/generate-pstack-harness-trees.mjs` from the repository root and commit the result.
