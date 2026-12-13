export function swipeCategory(
  current: string,
  order: readonly string[],
  dx: number,
  dy: number,
) {
  if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy) * 1.25) return current;
  const index = order.indexOf(current);
  if (index < 0) return current;
  return order[
    Math.max(0, Math.min(order.length - 1, index + (dx < 0 ? 1 : -1)))
  ];
}
