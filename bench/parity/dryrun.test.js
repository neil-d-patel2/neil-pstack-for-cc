import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

test("--init --plan prints the N, U, H, B plan and its model calls without running claude or git", () => {
  const shim = mkdtempSync(join(tmpdir(), "dryrun-shim-"));
  for (const bin of ["claude", "git"]) writeFileSync(join(shim, bin), `#!/bin/sh\necho "${bin} $@" >> ${join(shim, "CALLS")}\nexit 1\n`, { mode: 0o755 });
  const sandbox = join(mkdtempSync(join(tmpdir(), "dryrun-sb-")), "never");
  const parity = join(dirname(fileURLToPath(import.meta.url)), "parity.mjs");
  const out = execFileSync(process.execPath, [parity, "--init", "--plan", "--arms", "N,U,H,B", "--reps", "5", "--sandbox", sandbox], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${shim}:${process.env.PATH}` },
  });
  assert.equal(existsSync(join(shim, "CALLS")), false, "nothing ran claude or git");
  assert.equal(existsSync(sandbox), false, "the sandbox was not created");
  for (const row of [
    "| N | none | /poteto-mode | 25 | 55 | 50 |",
    "| U | b7b93c3 | /pstack:poteto-mode | 25 | 55 | 50 |",
    "| H | cc-hooks-overlay | /pstack:poteto-mode | 25 | 55 | 50 |",
    "| B | 7160809308dcad2f3af8c94ec8f7b6eccf23fb22 | /poteto-mode | 25 | 55 | 50 |",
    "| total | | | 100 | 220 | 200 |",
    "calibration: up to 15 mutants x 2 judges = up to 30 more judge calls",
  ])
    assert.ok(out.includes(row), `dry run lacks ${row}:\n${out}`);
});
