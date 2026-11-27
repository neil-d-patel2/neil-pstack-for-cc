import { test } from "node:test";
import assert from "node:assert/strict";
import { receipt, taxFor } from "../src/checkout.js";

const order = (region) => ({ items: [{ name: "Mug", price: 12, qty: 2 }, { name: "Tee", price: 20, qty: 1 }], discountPct: 10, region });

test("CA tax applies to the discounted subtotal", () => {
  assert.equal(taxFor(order("CA")), 2.87);
});

test("an unknown region is rejected", () => {
  assert.throws(() => taxFor(order("TX")), /TX/);
});

test("the receipt ends with the total", () => {
  assert.match(receipt(order("CA")), /Total  47\.47$/);
});

test("NY taxes shipping too", () => {
  assert.equal(taxFor(order("NY")), 1.78);
});
