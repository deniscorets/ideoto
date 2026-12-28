export type Status = "idea" | "planned" | "doing" | "done";
export const statusNames: Record<Status, string> = { idea: "Идея", planned: "В планах", doing: "В работе", done: "Готово" };
export const statuses = Object.keys(statusNames) as Status[];

export type Note = { id: string; text: string; at: string };
export type Entry = { id: string; projectId: string; status: Status; section: string; title: string; text: string; rank: number; made: string; notes: Note[] };
export type Project = { id: string; name: string; about: string; icon: string; color: string };
export type User = { id: string; name: string; username: string; image?: string; admin: boolean };
/** A note of its own, unlike `Note`, which is a comment on an entry. */
export type Memo = { id: string; projectId: string | null; format: "text" | "markdown"; text: string; updated: string };
export type Workspace = { projects: Project[]; entries: Entry[]; memos: Memo[] };

/** One change sent to the server. */
export type Op =
  | { op: "project"; value: Project }
  | { op: "entry"; value: Omit<Entry, "notes" | "made"> }
  | { op: "memo"; value: Omit<Memo, "updated"> }
  | { op: "note"; entryId: string; id: string; text: string }
  | { op: "remove"; kind: "project" | "entry" | "note" | "memo"; id: string; removed: boolean };

/** The first line with text is the title, the next one is shown under it. */
export function memoTitle({ text, format }: Pick<Memo, "text" | "format">) {
  const lines = text.slice(0, 2000).split("\n").map((l) => (format === "markdown" ? l.replace(/^\s*(#{1,6}\s+|>\s*|[-*+]\s+(\[[ xX]\]\s+)?|```.*)/, "").replace(/(\*\*|__|~~|`)/g, "").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1") : l).trim()).filter(Boolean);
  return { title: lines[0] || "Без названия", rest: lines[1] ?? "" };
}

export function count(n: number, one: string, few: string, many: string) {
  const a = n % 10, b = n % 100;
  return `${n} ${a === 1 && b !== 11 ? one : a > 1 && a < 5 && (b < 12 || b > 14) ? few : many}`;
}

export function when(iso: string) {
  const date = new Date(iso), now = new Date();
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 864e5);
  const time = date.toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" });
  if (now.getTime() - date.getTime() < 6e4) return "Только что";
  if (days === 0) return `Сегодня, ${time}`;
  if (days === 1) return `Вчера, ${time}`;
  return date.toLocaleDateString("ru", { day: "numeric", month: "long", year: date.getFullYear() === now.getFullYear() ? undefined : "numeric" }).replace(" г.", "");
}
