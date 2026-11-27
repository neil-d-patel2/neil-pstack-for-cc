import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CART_COMMITS } from "./cart.mjs";

/** Builds the seed repository at `ws` once. Its author, dates and contents are fixed, so its commit ids are too. */
export function seedRepo(ws) {
  if (existsSync(join(ws, ".git"))) return;
  mkdirSync(ws, { recursive: true });
  const git = (...a) => execFileSync("git", ["-C", ws, ...a], { stdio: "ignore" });
  git("init", "-q", "-b", "main");
  git("config", "user.name", "Dana Reyes");
  git("config", "user.email", "dana@shop.example");
  for (const [i, c] of CART_COMMITS.entries()) {
    for (const [path, body] of Object.entries(c.files)) {
      mkdirSync(dirname(join(ws, path)), { recursive: true });
      writeFileSync(join(ws, path), body);
    }
    git("add", "-A");
    const date = `2026-0${6 + i}-1${i}T10:00:00Z`;
    execFileSync("git", ["-C", ws, "commit", "-q", "-m", c.message, "--date", date], {
      stdio: "ignore",
      env: { ...process.env, GIT_COMMITTER_DATE: date },
    });
  }
}
