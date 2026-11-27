#!/usr/bin/env node
// Runs t03's reply checks over saved packets, with no model call:
//   node bench/parity/outcomes/t03/calibrate.mjs <runs dir holding t03-how-why.*/packet.md> [--swap]
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { OUTCOME_CHECKS } from "../../outcomes.mjs";

/** The last reply the main agent gave in each turn of a packet. */
export function packetReplies(text) {
  return text
    .split(/^=== turn t\d+ ===$/m)
    .slice(1)
    .map((turn) => {
      const blocks = [...turn.matchAll(/^e\d+ \[main\] REPLY TO USER:\n([\s\S]*?)(?=^e\d+ \[|(?![\s\S]))/gm)];
      return blocks.at(-1)?.[1].trim() ?? "";
    });
}

const replyChecks = OUTCOME_CHECKS["t03-how-why"].filter((c) => c.unit !== "run");

/** @param {string} runs @param {boolean} [swap] grade each turn's checks against the other turn's reply */
export function calibrate(runs, swap = false) {
  return readdirSync(runs)
    .filter((d) => d.startsWith("t03-how-why.") && existsSync(join(runs, d, "packet.md")))
    .sort()
    .map((run) => {
      const replies = packetReplies(readFileSync(join(runs, run, "packet.md"), "utf8"));
      if (swap) replies.reverse();
      return { run, verdicts: Object.fromEntries(replyChecks.map((c) => [c.id, c.run({ replies })])) };
    });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = calibrate(process.argv[2], process.argv.includes("--swap"));
  console.log(`| Run | ${replyChecks.map((c) => `${c.id}${c.required ? "" : " (info)"}`).join(" | ")} |`);
  console.log(`|---|${replyChecks.map(() => "---|").join("")}`);
  for (const r of rows) console.log(`| ${r.run} | ${replyChecks.map((c) => (r.verdicts[c.id].verdict === "pass" ? "pass" : `**${r.verdicts[c.id].verdict}**`)).join(" | ")} |`);
  console.log(`| pass rate | ${replyChecks.map((c) => `${rows.filter((r) => r.verdicts[c.id].verdict === "pass").length}/${rows.length}`).join(" | ")} |`);
}
