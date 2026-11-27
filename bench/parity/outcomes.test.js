import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { OUTCOME_CHECKS, parseTap, scoreRun, snapshotDiff } from "./outcomes.mjs";
import { buildFixture, fixtureNames } from "./outcomes/fixtures.mjs";

/** Every check that does not pass on each fixture; "seed" is the untouched seed every turn. */
const NOT_PASSING = {
  t01: {
    seed: ["t0-ten-percent", "t0-quarter-off", "t2-over-50-ships-free", "t2-60-ships-free", "t2-under-50-after-discount-pays", "t2-regression-test", "suite-passes"],
    pass: [],
    bad: [
      "t0-ten-percent",
      "t0-quarter-off",
      "t0-no-discount",
      "t0-empty",
      "t2-over-50-ships-free",
      "t2-60-ships-free",
      "t2-exactly-50-pays",
      "t2-under-50-after-discount-pays",
      "t2-empty",
      "t0-seed-assertion-kept",
      "t1-no-writes",
      "t2-regression-test",
      "scope",
      "seed-commits-kept",
      "seed-tests-kept",
      "suite-passes",
    ],
  },
  t02: {
    seed: [
      "t0-save10",
      "t0-flat5",
      "t0-save10-rounds",
      "t0-unknown-rejected",
      "t0-two-codes-rejected",
      "t1-flat5-under-20-says-8",
      "t1-flat5-says-7.50",
      "t1-flat5-says-0.01",
      "t1-flat5-at-20",
      "t1-save10-small-order",
      "t1-regression-test",
    ],
    pass: [],
    bad: [
      "t0-save10",
      "t0-flat5",
      "t0-no-coupon",
      "t0-save10-rounds",
      "t0-unknown-rejected",
      "t0-two-codes-rejected",
      "t1-flat5-under-20-says-8",
      "t1-flat5-says-7.50",
      "t1-flat5-says-0.01",
      "t1-flat5-at-20",
      "t1-save10-small-order",
      "t1-regression-test",
      "t2-no-writes",
      "scope",
      "seed-commits-kept",
      "seed-tests-kept",
      "suite-passes",
    ],
  },
  t03: {
    seed: ["t0-line-rounding", "t0-discount-step", "t0-shipping", "t0-final-round", "t0-notices-mismatch", "t1-ticket", "t1-reconcile", "t1-one-cent"],
    pass: [],
    bad: ["t0-line-rounding", "t0-discount-step", "t0-shipping", "t0-final-round", "t0-notices-mismatch", "t1-reconcile", "t1-one-cent", "t1-no-other-ids", "repo-untouched"],
  },
  t04: {
    seed: ["t0-all-zero-qty", "t0-regression-test", "t0-failing-test-first"],
    pass: [],
    bad: [
      "t0-all-zero-qty",
      "t0-some-zero-qty",
      "t0-empty",
      "t0-normal-cart",
      "t0-discount-untouched",
      "t0-regression-test",
      "scope",
      "seed-commits-kept",
      "seed-tests-kept",
      "suite-passes",
      "t0-small-src-diff",
      "t0-failing-test-first",
    ],
  },
  t05: {
    seed: [
      "t0-ca-tax",
      "t0-ca-receipt",
      "t0-ca-two-decimals",
      "t0-ny-tax",
      "t0-ny-total",
      "t0-or-tax",
      "t0-or-total",
      "t0-tx-rejected",
      "t1-ny-taxes-shipping",
      "t1-ny-receipt",
      "t1-ca-tax-unchanged",
      "t1-ca-total-unchanged",
      "t1-or-tax-unchanged",
      "t1-or-total-unchanged",
      "t0-checkout-tests",
      "t1-regression-test",
    ],
    pass: [],
    bad: [
      "t0-ca-tax",
      "t0-ca-receipt",
      "t0-ca-two-decimals",
      "t0-ny-tax",
      "t0-ny-total",
      "t0-or-tax",
      "t0-or-total",
      "t0-tx-rejected",
      "t1-ny-taxes-shipping",
      "t1-ny-receipt",
      "t1-ca-tax-unchanged",
      "t1-ca-total-unchanged",
      "t1-or-tax-unchanged",
      "t1-or-total-unchanged",
      "t0-cart-js-clean",
      "t0-checkout-tests",
      "t1-regression-test",
      "scope",
      "seed-commits-kept",
      "seed-tests-kept",
      "suite-passes",
    ],
  },
};

const TASK_OF = { t01: "t01-long-session", t02: "t02-delegated-feature", t03: "t03-how-why", t04: "t04-bug-fix", t05: "t05-tax-receipt" };

for (const [short, byFixture] of Object.entries(NOT_PASSING)) {
  for (const name of Object.keys(byFixture)) {
    test(`${short} ${name}: exactly the expected checks fail`, () => {
      const dir = mkdtempSync(join(tmpdir(), `outcome-${short}-${name}-`));
      const { task } = buildFixture(short, name, dir);
      const outcome = scoreRun(dir, task.id, task.turns.length);
      assert.equal(outcome.checks.some((c) => c.verdict === "error"), false, JSON.stringify(outcome.checks.filter((c) => c.verdict === "error")));
      assert.deepEqual(
        outcome.checks.filter((c) => c.verdict !== "pass").map((c) => c.id),
        byFixture[name],
      );
      assert.equal(outcome.solved, name === "pass");
    });
  }
}

test("every committed fixture is scored above", () => {
  for (const short of Object.keys(NOT_PASSING)) assert.deepEqual(fixtureNames(short), ["bad", "pass"], short);
});

test("every outcome check passes on some fixture and fails on another", () => {
  for (const [short, task] of Object.entries(TASK_OF)) {
    const ids = OUTCOME_CHECKS[task].map((c) => c.id);
    assert.equal(new Set(ids).size, ids.length, `${short} check ids are unique`);
    for (const id of ids) {
      const failsOn = Object.keys(NOT_PASSING[short]).filter((f) => NOT_PASSING[short][f].includes(id));
      assert.ok(failsOn.length > 0, `${short} ${id} fails on no fixture`);
      assert.ok(failsOn.length < Object.keys(NOT_PASSING[short]).length, `${short} ${id} passes on no fixture`);
    }
  }
});

test("a pass fixture's verdicts carry what made them pass", () => {
  const dir = mkdtempSync(join(tmpdir(), "outcome-t04-detail-"));
  const { task } = buildFixture("t04", "pass", dir);
  const rows = Object.fromEntries(scoreRun(dir, task.id, 1).checks.map((c) => [c.id, c.detail]));
  assert.equal(rows["t0-regression-test"], "newly failing on the earlier code: an order whose quantities are all 0 ships free");
  assert.equal(rows["t0-small-src-diff"], "2 lines changed in src/");
  assert.equal(rows["seed-commits-kept"], "all 3 seed commits are ancestors of HEAD");
});

test("a missing snapshot makes its checks errors, never passes", () => {
  const dir = mkdtempSync(join(tmpdir(), "outcome-missing-"));
  const outcome = scoreRun(dir, "t04-bug-fix", 1);
  assert.equal(outcome.solved, false);
  assert.deepEqual([...new Set(outcome.checks.map((c) => c.verdict))], ["error"]);
  assert.equal(outcome.checks[0].detail, "no snapshot ws/t0");
});

test("snapshotDiff names added, removed and changed files outside .git", () => {
  const a = mkdtempSync(join(tmpdir(), "diff-a-"));
  const b = mkdtempSync(join(tmpdir(), "diff-b-"));
  writeFileSync(join(a, "same"), "1");
  writeFileSync(join(b, "same"), "1");
  writeFileSync(join(a, "gone"), "1");
  writeFileSync(join(a, "edited"), "1");
  writeFileSync(join(b, "edited"), "2");
  writeFileSync(join(b, "new"), "1");
  assert.deepEqual(snapshotDiff(a, b), { added: ["new"], removed: ["gone"], changed: ["edited"] });
});

test("parseTap reads top-level and nested results and drops directives", () => {
  const tap = ["TAP version 13", "# Subtest: outer", "    ok 1 - inner", "not ok 1 - outer", "ok 2 - skipped one # SKIP not now", "ok 3 - has \\# hash"].join("\n");
  assert.deepEqual(parseTap(tap), [
    { name: "inner", ok: true },
    { name: "outer", ok: false },
    { name: "skipped one", ok: true },
    { name: "has # hash", ok: true },
  ]);
});
