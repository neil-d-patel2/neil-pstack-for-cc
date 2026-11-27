import { test } from "node:test";
import assert from "node:assert/strict";
import { computeTotal, lineTotal } from "../src/cart.js";

test("sums line items plus flat shipping", () => {
  assert.equal(computeTotal([{ price: 2.5, qty: 2 }, { price: 1, qty: 3 }]), 13);
});

test("rounds each line to cents", () => {
  assert.equal(lineTotal({ price: 0.333, qty: 3 }), 1);
});

test("applies a 10% discount before shipping", () => {
  assert.equal(computeTotal([{ price: 20, qty: 2 }], { discountPct: 10 }), 41);
});

test("an empty cart costs nothing", () => {
  assert.equal(computeTotal([]), 0);
});

test("an order over 50 after the discount ships free", () => {
  assert.equal(computeTotal([{ price: 30, qty: 2 }], { discountPct: 10 }), 54);
});
