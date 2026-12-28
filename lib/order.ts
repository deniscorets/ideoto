import type { Entry } from "./data";

const gap = 1024;
export const topRank = (all: Entry[]) => all.reduce((max, e) => Math.max(max, e.rank), 0) + gap;
export const byRank = (all: Entry[]) => all.toSorted((a, b) => b.rank - a.rank);

/** Puts one record where it stands in `list`, a part of `all` in its new order. Returns the records that got a new rank. */
export function place(all: Entry[], list: string[], id: string): Entry[] {
  const rank = new Map(all.map((e) => [e.id, e.rank]));
  const at = list.indexOf(id), moved = all.find((e) => e.id === id);
  const above = rank.get(list[at - 1]), below = rank.get(list[at + 1]);
  if (!moved || (above === undefined && below === undefined)) return [];
  const others = all.filter((e) => e.id !== id).map((e) => e.rank);
  // At an edge of the list the record goes right next to its neighbour, so it does not jump far in other lists.
  const high = above ?? Math.min(...others.filter((r) => r > below!), below! + 2 * gap);
  const low = below ?? Math.max(...others.filter((r) => r < above!), above! - 2 * gap);
  const next = (high + low) / 2;
  if (high - low > 1e-6) return [{ ...moved, rank: next }];
  // No room left between the neighbours: everything is spread out anew.
  const order = byRank(all).filter((e) => e.id !== id);
  const after = above === undefined ? order.findIndex((e) => e.id === list[at + 1]) : order.findIndex((e) => e.id === list[at - 1]) + 1;
  order.splice(after, 0, moved);
  return order.map((e, i) => ({ ...e, rank: (order.length - i) * gap }));
}
