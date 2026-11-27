export const FLAT_SHIPPING = 5;
export const FREE_SHIPPING_OVER = 50;

export function shippingFor(items, discounted = Infinity) {
  if (items.length === 0 || discounted > FREE_SHIPPING_OVER) return 0;
  return FLAT_SHIPPING;
}
