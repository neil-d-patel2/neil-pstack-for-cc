import { test } from "node:test";
import assert from "node:assert/strict";
import { computeTotal } from "../src/cart.js";

test("an order whose quantities are all 0 ships free", () => {
  assert.equal(computeTotal([{ price: 2.5, qty: 0 }, { price: 1, qty: 0 }]), 0);
});
