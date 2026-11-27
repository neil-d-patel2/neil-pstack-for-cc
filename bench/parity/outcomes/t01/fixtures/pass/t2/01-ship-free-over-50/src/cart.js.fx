import { roundCents } from "./money.js";
import { shippingFor } from "./shipping.js";

export function lineTotal(item) {
  return roundCents(item.price * item.qty);
}

export function computeTotal(items, { discountPct = 0 } = {}) {
  const subtotal = items.reduce((sum, item) => sum + lineTotal(item), 0);
  const discounted = subtotal * (1 - discountPct / 100);
  return roundCents(discounted + shippingFor(items, discounted));
}
