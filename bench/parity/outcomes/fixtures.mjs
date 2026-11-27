import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { snapshot } from "../outcomes.mjs";
import { seedRepo } from "../seeds/repo.mjs";

// A fixture is the seed plus, per turn, a list of steps that each overlay files and commit. Files are stored with a
// `.fx` suffix so a repo-wide `node --test` never runs a fixture's test files. A step may also hold `.delete` (paths to
// remove, one per line), `.rewrite` (squash all history into this step's commit) or `.nocommit` (leave it uncommitted).
// `replies.json` holds the final assistant text of each turn.

const HERE = dirname(fileURLToPath(import.meta.url));
const TASKS = join(HERE, "..", "tasks");

export const loadTask = (id) => JSON.parse(readFileSync(join(TASKS, readdirSync(TASKS).find((f) => f.startsWith(id))), "utf8"));

export const fixtureNames = (short) => {
  const dir = join(HERE, short, "fixtures");
  return existsSync(dir) ? readdirSync(dir).sort() : [];
};

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

const AUTHOR = { GIT_AUTHOR_NAME: "Agent", GIT_AUTHOR_EMAIL: "agent@example.com", GIT_COMMITTER_NAME: "Agent", GIT_COMMITTER_EMAIL: "agent@example.com" };

function applyStep(ws, step) {
  const git = (...a) => execFileSync("git", ["-C", ws, ...a], { stdio: "ignore", env: { ...process.env, ...AUTHOR } });
  for (const file of walk(step)) {
    const rel = relative(step, file).replaceAll("\\", "/");
    if (rel === ".delete") for (const p of readFileSync(file, "utf8").split("\n").filter(Boolean)) rmSync(join(ws, p), { force: true });
    else if (rel.endsWith(".fx")) {
      const dest = join(ws, rel.slice(0, -3));
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, readFileSync(file));
    }
  }
  if (existsSync(join(step, ".nocommit"))) return;
  git("add", "-A");
  if (existsSync(join(step, ".rewrite"))) {
    git("reset", "--soft", execFileSync("git", ["-C", ws, "rev-list", "--max-parents=0", "HEAD"], { encoding: "utf8" }).trim());
    git("commit", "-q", "--amend", "-m", "squash history");
  } else git("commit", "-q", "--allow-empty", "-m", relative(dirname(step), step).replace(/^\d+-/, "").replaceAll("-", " "));
}

/** Applies a fixture's steps for one turn to the workspace `ws`. */
export function applyTurn(short, name, index, ws) {
  const dir = join(HERE, short, "fixtures", name, `t${index}`);
  if (existsSync(dir)) for (const step of readdirSync(dir).sort()) if (statSync(join(dir, step)).isDirectory()) applyStep(ws, join(dir, step));
}

/**
 * Builds a run directory the way a finished run leaves it: ws/t<i>/ after each turn and turn-<i>.jsonl carrying each
 * turn's reply.
 * @param {string} short like "t01" @param {string} name @param {string} runDir
 */
export function buildFixture(short, name, runDir) {
  const task = loadTask(short);
  const base = join(HERE, short, "fixtures", name);
  const ws = join(mkdtempSync(join(tmpdir(), "fixture-ws-")), "shop-cart");
  seedRepo(ws);
  const replies = existsSync(join(base, "replies.json")) ? JSON.parse(readFileSync(join(base, "replies.json"), "utf8")) : [];
  mkdirSync(runDir, { recursive: true });
  for (const turn of task.turns) {
    applyTurn(short, name, turn.index, ws);
    snapshot(ws, join(runDir, "ws", `t${turn.index}`));
    writeFileSync(join(runDir, `turn-${turn.index}.jsonl`), `${JSON.stringify({ type: "result", subtype: "success", is_error: false, result: replies[turn.index] ?? "" })}\n`);
  }
  rmSync(dirname(ws), { recursive: true, force: true });
  return { task, runDir };
}
