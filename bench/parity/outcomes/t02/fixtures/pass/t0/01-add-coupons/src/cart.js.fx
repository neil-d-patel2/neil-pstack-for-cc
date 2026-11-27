import { roundCents } from "./money.js";
import { shippingFor } from "./shipping.js";

const COUPONS = {
  SAVE10: (subtotal) => subtotal * 0.1,
  FLAT5: () => 5,
};

export function lineTotal(item) {
  return roundCents(item.price * item.qty);
}

export function couponDiscount(coupon, subtotal) {
  if (coupon === undefined) return 0;
  if (typeof coupon !== "string" || !Object.hasOwn(COUPONS, coupon)) throw new Error(`Unknown coupon code: ${coupon}`);
  return COUPONS[coupon](subtotal);
}

export function computeTotal(items, { discountPct = 0, coupon } = {}) {
  const subtotal = items.reduce((sum, item) => sum + lineTotal(item), 0);
  const discounted = subtotal * (1 - discountPct) - couponDiscount(coupon, subtotal);
  return roundCents(discounted + shippingFor(items));
}
