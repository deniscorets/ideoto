import type { Entry } from "./data";

// Days are kept as "2026-12-31", without a time and a time zone, so they compare as text.
const pad = (n: number, to = 2) => String(n).padStart(to, "0");
export const dayOf = (d: Date) => `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Noon, so that a change of clocks does not move the day. */
export const dateOf = (day: string) => { const [y, m, d] = day.split("-").map(Number); return new Date(y, m - 1, d, 12); };
export const plus = (day: string, days: number) => { const d = dateOf(day); d.setDate(d.getDate() + days); return dayOf(d); };
/** The same day of another month, or its last day if the month is shorter. */
export function plusMonths(day: string, months: number) {
  const d = dateOf(day), last = new Date(d.getFullYear(), d.getMonth() + months + 1, 0, 12);
  return dayOf(new Date(last.getFullYear(), last.getMonth(), Math.min(d.getDate(), last.getDate()), 12));
}
/** Six weeks from Monday that hold the whole month. */
export function weeksOf(day: string) {
  const first = day.slice(0, 8) + "01", start = plus(first, -((dateOf(first).getDay() + 6) % 7));
  return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => plus(start, w * 7 + d)));
}
const sunday = (today: string) => plus(today, (7 - dateOf(today).getDay()) % 7);

export function dueName(day: string, today: string) {
  if (day === today) return "сегодня";
  if (day === plus(today, 1)) return "завтра";
  if (day === plus(today, -1)) return "вчера";
  const far = Math.abs(dateOf(day).getTime() - dateOf(today).getTime()) > 300 * 864e5;
  return dateOf(day).toLocaleDateString("ru", far ? { day: "numeric", month: "short", year: "numeric" } : { weekday: "short", day: "numeric", month: "short" }).replace(" г.", "");
}

/** Records with a date that are still to be finished, the nearest first. */
export const withDue = (entries: Entry[]) => entries.filter((e) => e.due && e.status !== "done").sort((a, b) => a.due!.localeCompare(b.due!));
export const isLate = (e: Entry, today: string) => !!e.due && e.status !== "done" && e.due < today;

/** Late, today, until Sunday, later. Empty groups are left out. */
export function dueGroups(entries: Entry[], today: string) {
  const end = sunday(today), names = ["Просрочено", "Сегодня", "На этой неделе", "Позже", "Без срока"];
  const at = ({ due }: Entry) => (!due ? 4 : due < today ? 0 : due === today ? 1 : due <= end ? 2 : 3);
  return names.map((name, i) => [name, entries.filter((e) => at(e) === i)] as const).filter(([, list]) => list.length);
}
