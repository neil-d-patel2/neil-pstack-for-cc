#!/usr/bin/env node
// Builds a finished stamp from the outcome fixtures, so --rescore-outcomes and --report run end to end with no
// model call:
//   node bench/parity/outcomes/fabricate.mjs --out <dir> --stamp <stamp> [--reps 2]
// Each arm's rep r takes the r-th fixture in its ARM_FIXTURES list, cycling.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CLAUDE_JUDGE_SET } from "../judge.mjs";
import { buildFixture, loadTask } from "./fixtures.mjs";

const ARM_FIXTURES = { N: ["seed", "seed"], U: ["pass", "seed"], H: ["pass", "pass"], B: ["bad", "pass"] };
const TASKS = ["t01", "t02", "t03", "t04", "t05"];

const opt = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const out = opt("out", null);
const stamp = opt("stamp", "fabricated");
const reps = Number(opt("reps", "2"));
if (!out) {
  console.error("--out is required");
  process.exit(2);
}

const E = join(out, stamp);
const writeJson = (p, v) => writeFileSync(p, `${JSON.stringify(v, null, 2)}\n`);
const traceOf = (task) => ({
  actor: "main",
  actorId: "fabricated",
  turns: task.turns.map((t) => ({ index: t.index, prompt: t.prompt, command: null, actions: [], reply: "", injected: [], models: [] })),
  children: [],
});

const runs = [];
let n = 0;
for (const short of TASKS) {
  const task = loadTask(short);
  for (let rep = 1; rep <= reps; rep++)
    for (const [arm, fixtures] of Object.entries(ARM_FIXTURES)) {
      const key = `${task.id}.${arm}.${rep}`;
      const dir = join(E, "runs", key);
      buildFixture(short, fixtures[(rep - 1) % fixtures.length], dir);
      writeJson(join(dir, "trace.json"), traceOf(task));
      writeJson(join(dir, "seal.json"), []);
      writeJson(join(dir, "packet.json"), { text: "fabricated run, no session to show", delegates: [] });
      writeFileSync(join(dir, "packet.md"), "fabricated run, no session to show\n");
      writeFileSync(join(dir, "DONE"), "fabricated\n");
      runs.push({ key, task: task.id, arm, rep, rid: `r${String(++n).padStart(2, "0")}`, sandbox: join(E, "sandbox") });
    }
}
mkdirSync(E, { recursive: true });
writeJson(join(E, "plan.json"), {
  stamp,
  sandbox: join(E, "sandbox"),
  from: null,
  trees: { N: null, U: "fabricated", H: "fabricated", B: "fabricated" },
  standard: "fabricated",
  runs,
  judges: CLAUDE_JUDGE_SET,
  versions: { claude: "fabricated, no model ran" },
  created: new Date().toISOString(),
});
console.log(`fabricated ${runs.length} done runs in ${E}`);
