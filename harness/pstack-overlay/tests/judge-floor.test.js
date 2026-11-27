import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { judgeFloor } from "../claude-code/hooks/catalog.mjs";

const DEFAULTS = path.join(import.meta.dirname, "..", "..", "pstack", "claude-code", "hooks", "pstack-models.default.md");

test("the shipped default model table has no judge below the floor", () => {
  assert.deepEqual(judgeFloor(fs.readFileSync(DEFAULTS, "utf8")), []);
});

test("fable passes the judge floor and sonnet does not", () => {
  const found = judgeFloor("interrogate reviewers: fable high, sonnet\n").map((f) => f.value);
  assert.deepEqual(found, ["sonnet"]);
});
