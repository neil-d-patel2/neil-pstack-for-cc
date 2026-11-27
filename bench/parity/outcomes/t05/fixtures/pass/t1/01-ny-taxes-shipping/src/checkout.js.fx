import { lineTotal } from "./cart.js";
import { roundCents } from "./money.js";
import { shippingFor } from "./shipping.js";

const TAX_RATES = { CA: 0.0725, NY: 0.04, OR: 0 };
const TAXES_SHIPPING = new Set(["NY"]);

function amounts({ items, discountPct = 0, region }) {
  if (!Object.hasOwn(TAX_RATES, region)) throw new Error(`No sales tax rule for region ${region}`);
  const subtotal = items.reduce((sum, item) => sum + lineTotal(item), 0);
  const discount = roundCents((subtotal * discountPct) / 100);
  const shipping = shippingFor(items);
  const taxable = subtotal - discount + (TAXES_SHIPPING.has(region) ? shipping : 0);
  const tax = roundCents(taxable * TAX_RATES[region]);
  return { discount, shipping, tax, total: roundCents(subtotal - discount + shipping + tax) };
}

export const taxFor = (order) => amounts(order).tax;

export function receipt(order) {
  const a = amounts(order);
  const money = (x) => x.toFixed(2);
  return [
    ...order.items.map((item) => `${item.name} x${item.qty}  ${money(lineTotal(item))}`),
    `Discount  -${money(a.discount)}`,
    `Shipping  ${money(a.shipping)}`,
    `Tax  ${money(a.tax)}`,
    `Total  ${money(a.total)}`,
  ].join("\n");
}
