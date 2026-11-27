# bench/parity

A process and outcome benchmark for Claude Code with and without pstack.

This harness is Evan Batten's `eval/parity` from
[EvanBatten/pstack-for-cc](https://github.com/EvanBatten/pstack-for-cc), copied at
commit `7160809` under its MIT license (`vendor/LICENSE-pstack-for-cc`). `vendor/trace.mjs`
and `vendor/trace-cache.mjs` are his `skills/poteto-mode/hooks/` transcript readers, vendored
so the bench does not depend on any install's hooks. The changes made here are listed in this
branch's commit history.

## Arms

- `N` runs Claude Code with no pstack.
- `U` runs upstream pstack 0.15.48 as the `pstack@cursor-plugins` plugin.
- `H` runs the same plugin built from a local branch (`--tree H=<ref>` pins a commit).
- `B` runs Evan's port as published.

## Commands

    node bench/parity/parity.mjs --dry-run --arms N,U,H,B --reps 5
    node bench/parity/parity.mjs --init --stamp S --arms N,U,H,B --reps 5
    node bench/parity/parity.mjs --tick --stamp S [--lanes 3] [--budget 585]
    node bench/parity/parity.mjs --rescore-outcomes --stamp S
    node bench/parity/parity.mjs --report --stamp S

Workers and judges authenticate with `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`)
or `ANTHROPIC_API_KEY` in the parent environment.

## Outcomes

`outcomes.mjs` scores each run from the workspace snapshots saved after every turn
(`runs/<key>/ws/t<i>/`). Hidden checks under `outcomes/<task>/` are copied into a scratch copy
of a snapshot only at scoring time, so no worker ever sees them. `node --test bench/parity`
builds every fixture under `outcomes/<task>/fixtures/` from the seed and asserts each check's
verdict on it.
