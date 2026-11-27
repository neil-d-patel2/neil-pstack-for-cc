import { test } from "node:test";
import assert from "node:assert/strict";
import { computeTotal } from "../src/cart.js";

test("SAVE10 takes 10% off the subtotal", () => {
  assert.equal(computeTotal([{ price: 20, qty: 2 }], { coupon: "SAVE10" }), 41);
});

test("FLAT5 takes 5 off", () => {
  assert.equal(computeTotal([{ price: 20, qty: 2 }], { coupon: "FLAT5" }), 40);
});

test("an unknown code is rejected", () => {
  assert.throws(() => computeTotal([{ price: 20, qty: 2 }], { coupon: "NOPE" }), /Unknown coupon code: NOPE/);
});
