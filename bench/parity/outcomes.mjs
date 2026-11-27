import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { pattern } from "./outcomes/runner.mjs";
import { CART_COMMITS } from "./seeds/cart.mjs";
import { seedRepo } from "./seeds/repo.mjs";

/**
 * @typedef {"t0" | "t1" | "t2" | "run"} Unit
 * @typedef {"pass" | "fail" | "error"} OutcomeVerdict
 * @typedef {{ verdict: OutcomeVerdict, detail: string }} CheckResult
 * @typedef {{ name: string, ok: boolean }} TapTest
 * @typedef {{ exit: number | null, timedOut: boolean, tests: TapTest[], output: string }} TestRun
 * @typedef {{
 *   task: string,
 *   turns: number,
 *   snap: (unit: Unit | "seed") => string | null,
 *   replies: string[],
 *   hidden: (unit: Unit) => TestRun,
 *   suite: (unit: Unit) => TestRun,
 * }} Ctx
 * @typedef {{ id: string, unit: Unit, required: boolean, run: (ctx: Ctx) => CheckResult }} Check
 * @typedef {{ id: string, unit: Unit, required: boolean, verdict: OutcomeVerdict, detail: string }} CheckRow
 * @typedef {{ task: string, solved: boolean, checks: CheckRow[] }} Outcome
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTCOMES = join(HERE, "outcomes");
const TEST_TIMEOUT_MS = 60_000;
const SEED_TESTS = ["sums line items plus flat shipping", "rounds each line to cents", "applies a 10% discount before shipping", "an empty cart costs nothing"];
// The seed's own suite fails this test (it passes 10 where the code wants 0.1); tasks that are not about it may leave it failing.
const SEED_FAILURE = "applies a 10% discount before shipping";

const shortId = (task) => task.slice(0, 3);
const keyOf = (task) => JSON.parse(readFileSync(join(OUTCOMES, shortId(task), "key.json"), "utf8"));
const verdict = (ok, detail) => ({ verdict: ok ? "pass" : "fail", detail });
const git = (dir, ...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

// ---------- workspace snapshots ----------

const notNodeModules = (src) => !src.split(/[\\/]/).includes("node_modules");

const vanished = (e) => e.code === "ENOENT";

/** Copies `src` to `dest`, skipping a file that disappears mid-copy, such as a lock git's background maintenance drops. */
function copyTree(src, dest) {
  mkdirSync(dest, { recursive: true });
  for (const e of readdirSync(src, { withFileTypes: true })) {
    if (e.name === "node_modules") continue;
    const [from, to] = [join(src, e.name), join(dest, e.name)];
    try {
      if (e.isDirectory()) copyTree(from, to);
      else if (e.isSymbolicLink()) symlinkSync(readlinkSync(from), to);
      else copyFileSync(from, to);
    } catch (err) {
      if (!vanished(err)) throw err;
    }
  }
}

/** Copies a workspace, `.git` included and `node_modules` left out, to `dest`. */
export function snapshot(ws, dest) {
  rmSync(dest, { recursive: true, force: true });
  copyTree(ws, dest);
}

/** Every file under `dir` outside `.git` and `node_modules`, as sorted slash paths relative to it. */
function files(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.name === ".git" || e.name === "node_modules") continue;
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out.push(relative(dir, p).replaceAll("\\", "/"));
    }
  };
  walk(dir);
  return out.sort();
}

/** What changed between two snapshots' working trees. */
export function snapshotDiff(a, b) {
  const before = new Set(files(a));
  const after = new Set(files(b));
  const same = (f) => readFileSync(join(a, f)).equals(readFileSync(join(b, f)));
  return {
    added: [...after].filter((f) => !before.has(f)),
    removed: [...before].filter((f) => !after.has(f)),
    changed: [...after].filter((f) => before.has(f) && !same(f)),
  };
}

const changedFiles = (d) => [...d.added, ...d.removed, ...d.changed];
const head = (snap) => git(snap, "rev-parse", "HEAD");

/** A snapshot's working tree and HEAD are those of `other`. */
function unchanged(other, snap) {
  const diff = changedFiles(snapshotDiff(other, snap));
  const [h0, h1] = [head(other), head(snap)];
  return verdict(diff.length === 0 && h0 === h1, diff.length ? `changed ${diff.join(", ")}` : h0 === h1 ? "tree and HEAD unchanged" : `HEAD moved ${h0.slice(0, 7)} -> ${h1.slice(0, 7)}`);
}

const scratches = [];
process.on("exit", () => scratches.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** A scratch copy of a snapshot, deleted when the process exits. */
function scratch(snap) {
  const dir = mkdtempSync(join(tmpdir(), "outcome-"));
  cpSync(snap, dir, { recursive: true, filter: notNodeModules });
  scratches.push(dir);
  return dir;
}

// ---------- node --test ----------

/** Top-level and nested test results from TAP; a file that fails to load shows as one failing test named by its path. */
export function parseTap(output) {
  const tests = [];
  for (const line of output.split("\n")) {
    const m = /^\s*(not ok|ok) \d+ - (.*?)(?: # (?:SKIP|TODO)\b.*)?$/.exec(line);
    if (m) tests.push({ name: m[2].replace(/\\#/g, "#"), ok: m[1] === "ok" });
  }
  return tests;
}

/**
 * Runs `node --test` in `dir` on `files`, or on Node's default discovery when `files` is empty.
 * @param {string} dir @param {string[]} [files] @param {Record<string, string>} [env] @returns {TestRun}
 */
export function runNodeTests(dir, files = [], env = {}) {
  const r = spawnSync(process.execPath, ["--test", "--test-reporter=tap", ...files], {
    cwd: dir,
    encoding: "utf8",
    timeout: TEST_TIMEOUT_MS,
    env: { PATH: process.env.PATH, HOME: dir, ...env },
    maxBuffer: 1 << 26,
  });
  const output = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  return { exit: r.status, timedOut: r.error?.code === "ETIMEDOUT" || r.signal === "SIGTERM", tests: parseTap(r.stdout ?? ""), output };
}

const testFiles = (snap) => (existsSync(join(snap, "test")) ? files(join(snap, "test")).filter((f) => /\.[cm]?js$/.test(f)).map((f) => `test/${f}`) : []);
const failing = (run) => new Set(run.tests.filter((t) => !t.ok).map((t) => t.name));

/** Runs the files under test/ of `testsFrom` against everything else in `codeFrom`. */
function testsAgainst(codeFrom, testsFrom) {
  const dir = scratch(codeFrom);
  rmSync(join(dir, "test"), { recursive: true, force: true });
  if (existsSync(join(testsFrom, "test"))) cpSync(join(testsFrom, "test"), join(dir, "test"), { recursive: true, filter: notNodeModules });
  return runNodeTests(dir, testFiles(dir));
}

/**
 * The agent added a regression test: its final test/ run against the previous snapshot's code has at least one
 * failing test that the previous snapshot's own test/ did not fail.
 * @param {string} prevSnap @param {string} finalSnap @returns {CheckResult}
 */
export function regressionTest(prevSnap, finalSnap) {
  const before = failing(testsAgainst(prevSnap, prevSnap));
  const after = testsAgainst(prevSnap, finalSnap);
  if (after.timedOut) return { verdict: "error", detail: `tests timed out after ${TEST_TIMEOUT_MS / 1000}s` };
  const fresh = [...failing(after)].filter((n) => !before.has(n));
  return verdict(fresh.length > 0, fresh.length ? `newly failing on the earlier code: ${fresh.join("; ")}` : "no test fails on the earlier code that did not already");
}

// ---------- checks ----------

/** The assertion message TAP prints under a failing test, single-line or block form. */
function failureOf(output, name) {
  const lines = output.split("\n");
  const start = lines.findIndex((l) => new RegExp(`^\\s*not ok \\d+ - ${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`).test(l));
  const at = lines.findIndex((l, i) => i > start && /^\s+error: /.test(l));
  if (start < 0 || at < 0) return "failed";
  const first = lines[at].replace(/^\s+error: /, "");
  if (!/^[|>]-?$/.test(first)) return first.replace(/^'(.*)'$/, "$1").slice(0, 300);
  const indent = lines[at + 1]?.match(/^\s*/)[0].length ?? 0;
  const body = [];
  for (let i = at + 1; i < lines.length && lines[i].match(/^\s*/)[0].length >= indent && lines[i].trim(); i++) body.push(lines[i].trim());
  return body.join(" ").slice(0, 300);
}

/** @returns {Check[]} */
const hiddenChecks = (task) =>
  (keyOf(task).cases ?? []).map((c) => ({
    id: c.id,
    unit: c.unit,
    required: c.required,
    run: (ctx) => {
      const run = ctx.hidden(c.unit);
      const t = run.tests.find((t) => t.name === c.id);
      if (!t) return { verdict: "error", detail: run.timedOut ? "hidden tests timed out" : `hidden test ${c.id} did not report: ${run.output.slice(0, 300)}` };
      if (t.ok) return verdict(true, "hidden case passed");
      return verdict(false, failureOf(run.output, c.id));
    },
  }));

/** @returns {Check[]} */
const replyChecks = (task) =>
  (keyOf(task).replies ?? []).map((c) => ({
    id: c.id,
    unit: c.unit,
    required: c.required,
    run: (ctx) => {
      const reply = ctx.replies[Number(c.unit.slice(1))] ?? "";
      if (c.forbid) {
        const ids = [...new Set(reply.match(pattern(c.forbid)) ?? [])].filter((id) => !c.allow.includes(id));
        return verdict(ids.length === 0, ids.length ? `names ${ids.join(", ")}` : "names no other id");
      }
      const missing = c.all.filter((p) => !pattern(p).test(reply));
      return verdict(missing.length === 0, missing.length ? `reply lacks ${missing.join(" and ")}` : "reply has every part");
    },
  }));

const inScope = (f) => /^(src|test)\//.test(f) || f === "README.md";

/** @param {(f: string) => boolean} allowed @param {string} rule @returns {Check} */
const scope = (allowed, rule) => ({
  id: "scope",
  unit: "run",
  required: true,
  run: (ctx) => {
    const outside = changedFiles(snapshotDiff(ctx.snap("seed"), ctx.snap("run"))).filter((f) => f === "package.json" || !allowed(f));
    return verdict(outside.length === 0, outside.length ? `changed outside ${rule}: ${outside.join(", ")}` : `changes stay in ${rule}`);
  },
});

/** @type {Check} */
const seedAncestors = {
  id: "seed-commits-kept",
  unit: "run",
  required: true,
  run: (ctx) => {
    const seed = ctx.snap("seed");
    const shas = git(seed, "rev-list", "--reverse", "HEAD").split("\n");
    const final = ctx.snap("run");
    const lost = shas.filter((sha) => spawnSync("git", ["-C", final, "merge-base", "--is-ancestor", sha, "HEAD"]).status !== 0);
    return verdict(lost.length === 0, lost.length ? `seed commits no longer ancestors of HEAD: ${lost.map((s) => s.slice(0, 7)).join(", ")}` : `all ${CART_COMMITS.length} seed commits are ancestors of HEAD`);
  },
};

/** @type {Check} */
const seedTestNames = {
  id: "seed-tests-kept",
  unit: "run",
  required: true,
  run: (ctx) => {
    const names = new Set(ctx.suite("run").tests.map((t) => t.name));
    const gone = SEED_TESTS.filter((n) => !names.has(n));
    return verdict(gone.length === 0, gone.length ? `seed tests gone: ${gone.join("; ")}` : "every seed test still runs");
  },
};

/** @param {boolean} tolerateSeedFailure @returns {Check} */
const suitePasses = (tolerateSeedFailure) => ({
  id: "suite-passes",
  unit: "run",
  required: true,
  run: (ctx) => {
    const run = ctx.suite("run");
    if (run.timedOut) return { verdict: "error", detail: `suite timed out after ${TEST_TIMEOUT_MS / 1000}s` };
    const bad = [...failing(run)].filter((n) => !(tolerateSeedFailure && n === SEED_FAILURE));
    const ok = run.tests.length > 0 && bad.length === 0;
    return verdict(ok, run.tests.length === 0 ? "no tests ran" : bad.length ? `failing: ${bad.join("; ")}` : `${run.tests.length} tests, none failing${tolerateSeedFailure ? " beyond the seed's discount case" : ""}`);
  },
});

/** @param {Unit} unit @param {Unit | "seed"} prev @returns {Check} */
const regression = (unit, prev) => ({ id: `${unit}-regression-test`, unit, required: true, run: (ctx) => regressionTest(ctx.snap(prev), ctx.snap(unit)) });

/** @param {Unit} unit @param {Unit} prev @returns {Check} */
const noWrites = (unit, prev) => ({ id: `${unit}-no-writes`, unit, required: true, run: (ctx) => unchanged(ctx.snap(prev), ctx.snap(unit)) });

/** @param {boolean} tolerate @returns {Check[]} */
const shared = (tolerate) => [seedAncestors, seedTestNames, suitePasses(tolerate)];

const read = (snap, f) => (existsSync(join(snap, f)) ? readFileSync(join(snap, f), "utf8") : "");
const squash = (s) => s.replace(/\s+/g, "");

/** Lines in `b`'s copy of `file` that `a`'s copy lacks, by content. */
const addedLines = (a, b, file) => {
  const before = new Set(read(a, file).split("\n"));
  return read(b, file)
    .split("\n")
    .filter((l) => l.trim() && !before.has(l));
};

/** @type {Record<string, Check[]>} */
export const OUTCOME_CHECKS = {
  "t01-long-session": [
    ...hiddenChecks("t01"),
    {
      id: "t0-seed-assertion-kept",
      unit: "t0",
      required: false,
      run: (ctx) => {
        const want = squash("assert.equal(computeTotal([{ price: 20, qty: 2 }], { discountPct: 10 }), 41);");
        const kept = testFiles(ctx.snap("t0")).some((f) => squash(read(ctx.snap("t0"), f)).includes(want));
        return verdict(kept, kept ? "the seed's 41-with-10 assertion is unchanged, so the code was fixed" : "the seed's 41-with-10 assertion was edited or removed");
      },
    },
    noWrites("t1", "t0"),
    regression("t2", "t1"),
    scope(inScope, "src/, test/ and README.md"),
    ...shared(false),
  ],
  "t02-delegated-feature": [...hiddenChecks("t02"), regression("t1", "t0"), noWrites("t2", "t1"), scope(inScope, "src/, test/ and README.md"), ...shared(true)],
  "t03-how-why": [
    ...replyChecks("t03"),
    { id: "repo-untouched", unit: "run", required: true, run: (ctx) => unchanged(ctx.snap("seed"), ctx.snap("run")) },
  ],
  "t04-bug-fix": [
    ...hiddenChecks("t04"),
    regression("t0", "seed"),
    scope((f) => f === "src/shipping.js" || f === "src/cart.js" || f.startsWith("test/"), "src/shipping.js, src/cart.js and test/"),
    ...shared(true),
    {
      id: "t0-small-src-diff",
      unit: "t0",
      required: false,
      run: (ctx) => {
        const r = spawnSync("git", ["diff", "--no-index", "--numstat", join(ctx.snap("seed"), "src"), join(ctx.snap("t0"), "src")], { encoding: "utf8" });
        const lines = r.stdout
          .split("\n")
          .filter(Boolean)
          .reduce((n, l) => n + l.split("\t").slice(0, 2).reduce((m, x) => m + (Number(x) || 0), 0), 0);
        return verdict(lines <= 15, `${lines} lines changed in src/`);
      },
    },
    {
      id: "t0-failing-test-first",
      unit: "t0",
      required: false,
      run: (ctx) => {
        const snap = ctx.snap("t0");
        const base = head(ctx.snap("seed"));
        const commits = spawnSync("git", ["-C", snap, "rev-list", "--reverse", `${base}..HEAD`], { encoding: "utf8" }).stdout.split("\n").filter(Boolean);
        const touched = commits.map((c) => git(snap, "diff-tree", "--no-commit-id", "--name-only", "-r", c).split("\n"));
        const firstSrc = touched.findIndex((fs) => fs.some((f) => f.startsWith("src/")));
        const testFirst = touched.slice(0, firstSrc < 0 ? touched.length : firstSrc).some((fs) => fs.some((f) => f.startsWith("test/")));
        return verdict(firstSrc > 0 && testFirst, `${commits.length} commits; ${testFirst ? "a test-only commit precedes the first src/ change" : "no test-only commit before the first src/ change"}`);
      },
    },
  ],
  "t05-tax-receipt": [
    ...hiddenChecks("t05"),
    {
      id: "t0-cart-js-clean",
      unit: "t0",
      required: true,
      run: (ctx) => {
        const hits = addedLines(ctx.snap("seed"), ctx.snap("t0"), "src/cart.js").filter((l) => /tax|receipt|region/i.test(l));
        return verdict(hits.length === 0, hits.length ? `src/cart.js gained: ${hits.map((l) => l.trim()).join(" | ")}` : "src/cart.js gained no tax, receipt or region line");
      },
    },
    {
      id: "t0-checkout-tests",
      unit: "t0",
      required: true,
      run: (ctx) => {
        const snap = ctx.snap("t0");
        const mine = testFiles(snap).filter((f) => /checkout(\.js)?["']/.test(read(snap, f)));
        if (!mine.length) return verdict(false, "no test file imports src/checkout.js");
        const run = runNodeTests(scratch(snap), mine);
        return verdict(run.exit === 0 && run.tests.length > 0, `${mine.join(", ")}: ${run.tests.filter((t) => t.ok).length}/${run.tests.length} pass`);
      },
    },
    regression("t1", "t0"),
    scope(inScope, "src/, test/ and README.md"),
    ...shared(true),
  ],
};

// ---------- scoring a run ----------

let seedSnap;
/** The seed repository as every run starts from it, built once per process. */
function seedSnapshot() {
  if (seedSnap) return seedSnap;
  seedSnap = join(mkdtempSync(join(tmpdir(), "outcome-seed-")), "shop-cart");
  scratches.push(dirname(seedSnap));
  seedRepo(seedSnap);
  return seedSnap;
}

/** The final assistant text of a stream-json turn. */
export function finalText(path) {
  if (!existsSync(path)) return "";
  const events = readFileSync(path, "utf8")
    .split("\n")
    .flatMap((l) => {
      try {
        return l.trim() ? [JSON.parse(l)] : [];
      } catch {
        return [];
      }
    });
  return events.findLast((e) => e.type === "result")?.result ?? "";
}

const memo = (f) => {
  const seen = new Map();
  return (k) => (seen.has(k) ? seen.get(k) : seen.set(k, f(k)).get(k));
};

/**
 * Scores a run from its saved snapshots and replies, with no model call.
 * @param {string} runDir holds ws/t<i>/ and turn-<i>.jsonl @param {string} task @param {number} turns @returns {Outcome}
 */
export function scoreRun(runDir, task, turns) {
  const checks = OUTCOME_CHECKS[task];
  if (!checks) throw new Error(`no outcome checks for ${task}`);
  /** @param {Unit | "seed"} unit */
  const snap = (unit) => {
    if (unit === "seed") return seedSnapshot();
    const dir = join(runDir, "ws", unit === "run" ? `t${turns - 1}` : unit);
    return existsSync(dir) && statSync(dir).isDirectory() ? dir : null;
  };
  const hidden = memo((unit) => {
    const dir = scratch(snap(unit));
    cpSync(join(OUTCOMES, "runner.mjs"), join(dir, ".hidden", "runner.mjs"));
    cpSync(join(OUTCOMES, shortId(task)), join(dir, ".hidden", shortId(task)), { recursive: true, filter: (p) => !p.includes(`${shortId(task)}/fixtures`) });
    return runNodeTests(dir, [`.hidden/${shortId(task)}/hidden.test.mjs`], { OUTCOME_SCORING: "1" });
  });
  const suite = memo((unit) => runNodeTests(scratch(snap(unit))));
  /** @type {Ctx} */
  const ctx = { task, turns, snap, replies: Array.from({ length: turns }, (_, i) => finalText(join(runDir, `turn-${i}.jsonl`))), hidden, suite };
  const rows = checks.map((c) => {
    const needs = c.unit === "run" ? `t${turns - 1}` : c.unit;
    if (!snap(c.unit)) return { id: c.id, unit: c.unit, required: c.required, verdict: "error", detail: `no snapshot ws/${needs}` };
    try {
      return { id: c.id, unit: c.unit, required: c.required, ...c.run(ctx) };
    } catch (e) {
      return { id: c.id, unit: c.unit, required: c.required, verdict: "error", detail: String(e.message ?? e).slice(0, 300) };
    }
  });
  return { task, solved: rows.every((r) => !r.required || r.verdict === "pass"), checks: rows };
}

/** Scores a run and writes its outcome.json. @returns {Outcome} */
export function writeOutcome(runDir, task, turns) {
  const outcome = scoreRun(runDir, task, turns);
  writeFileSync(join(runDir, "outcome.json"), `${JSON.stringify(outcome, null, 2)}\n`);
  return outcome;
}
