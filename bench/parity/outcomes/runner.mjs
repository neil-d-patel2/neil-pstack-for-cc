import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/**
 * One hidden case of a task's key.json.
 * @typedef {{
 *   id: string, unit: "t0" | "t1" | "t2", required: boolean,
 *   call: [string, unknown[]], module?: string,
 *   expect?: number, throws?: string[], receipt?: { lines: [string, string][], total?: string }, twoDecimals?: true, contains?: string[],
 * }} HiddenCase
 */

export const MONEY_TOLERANCE = 0.01;

/** The pattern a key.json string stands for: `/src/flags` is a regex, anything else a literal. */
export const pattern = (s) => {
  const m = /^\/(.*)\/([a-z]*)$/s.exec(s);
  return m ? new RegExp(m[1], m[2]) : new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
};

/** A money amount as a standalone token, so 4.40 is not found inside 14.40. */
const amountIn = (line, amount) => new RegExp(`(?<![\\d.])${amount.replace(".", "\\.")}(?![\\d])`).test(line);

/** A tax result may come back as the number or as an object holding it. */
const asNumber = (v) => (typeof v === "number" ? v : typeof v?.tax === "number" ? v.tax : NaN);

/** @param {string} text @param {{ lines: [string, string][], total?: string }} want */
function assertReceipt(text, want) {
  const lines = String(text).split("\n");
  let at = -1;
  for (const [label, amount] of want.lines) {
    const isTotal = /^total$/i.test(label);
    const next = lines.findIndex((l, i) => i > at && pattern(`/${label}/i`).test(l) && amountIn(l, amount) && !(isTotal && /subtotal/i.test(l)));
    assert.ok(next >= 0, `no line after line ${at + 1} with ${label} and ${amount} in:\n${text}`);
    at = next;
  }
}

/** Registers each case as a test named by its id. Only the scorer sets OUTCOME_SCORING, so a repo-wide `node --test` registers none. */
export function runKey(keyUrl, repoUrl) {
  if (process.env.OUTCOME_SCORING !== "1") return;
  const key = JSON.parse(readFileSync(keyUrl, "utf8"));
  for (const c of key.cases) {
    test(c.id, async () => {
      const mod = await import(new URL(c.module ?? key.module, repoUrl).href);
      const [fn, args] = c.call;
      assert.equal(typeof mod[fn], "function", `${c.module ?? key.module} exports no ${fn}`);
      const run = () => mod[fn](...structuredClone(args));
      if (c.throws) {
        let error;
        try {
          run();
        } catch (e) {
          error = e;
        }
        assert.ok(error, `${fn} did not throw`);
        const message = String(error?.message ?? error);
        assert.ok(c.throws.some((s) => pattern(s).test(message)), `message ${JSON.stringify(message)} matches none of ${c.throws.join(", ")}`);
        return;
      }
      const got = run();
      if ("expect" in c) assert.ok(Math.abs(asNumber(got) - c.expect) <= MONEY_TOLERANCE + 1e-9, `${fn} gave ${JSON.stringify(got)}, want ${c.expect}`);
      if (c.receipt) assertReceipt(got, c.receipt);
      if (c.contains) for (const s of c.contains) assert.ok(amountIn(String(got), s), `no ${s} in:\n${got}`);
      if (c.twoDecimals) {
        const bad = String(got).match(/(?<![\d.])\d+\.(?:\d|\d{3,})(?!\d)/g);
        assert.equal(bad, null, `amounts without exactly two decimals: ${bad?.join(", ")}`);
      }
    });
  }
}
