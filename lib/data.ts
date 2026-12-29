export type Status = "idea" | "planned" | "doing" | "fix" | "done" | "someday";
export const statusNames: Record<Status, string> = { idea: "Идея", planned: "В планах", doing: "В работе", fix: "Правки", done: "Готово", someday: "Когда-нибудь" };
export const statuses = Object.keys(statusNames) as Status[];

export type Note = { id: string; text: string; at: string };
export type Entry = { id: string; projectId: string; status: Status; section: string; title: string; text: string; /** Put on with the button. Others are written in the text, see `tagsOf`. */ tags: string[]; rank: number; made: string; /** When it was finished, if that is known. */ done: string | null; /** The day it should be finished by, "2026-12-31". */ due: string | null; notes: Note[]; /** Ids of files. */ images: string[] };
export type Project = { id: string; name: string; about: string; icon: string; color: string };
export type User = { id: string; name: string; username: string; image?: string; admin: boolean };
/** What the app needs from an account of the sign-in library. */
export const toUser = ({ id, name, username, image, role }: { id: string; name: string; username?: string | null; image?: string | null; role?: string | null }): User => ({ id, name, username: username ?? "", image: image ?? undefined, admin: role === "admin" });

/** A note of its own, unlike `Note`, which is a comment on an entry. */
export type Memo = { id: string; projectId: string | null; format: "text" | "markdown"; text: string; tags: string[]; updated: string };
export type Workspace = { projects: Project[]; entries: Entry[]; memos: Memo[]; /** Colours of tags. Servers before 0.2.3 do not send them, and know neither pictures of records nor the status "fix". */ tones?: Record<string, number>; /** The server keeps dates of records. Those before 0.2.6 do not. */ dated?: boolean };

/** What the server tells about itself. Sizes are in bytes, times in seconds and milliseconds. */
export type ServerInfo = {
  version: string; uptime: number; memory?: number; disk?: { free: number; all: number };
  database?: { size: number; version: string; answer: number };
  /** The latest copy of the database: null if there is none yet, nothing if the server cannot know. */
  backup?: { at: string; size: number } | null;
};

/** One change sent to the server. */
export type Op =
  | { op: "project"; value: Project }
  | { op: "entry"; value: Omit<Entry, "notes" | "made" | "done" | "images"> }
  | { op: "memo"; value: Omit<Memo, "updated"> }
  | { op: "note"; entryId: string; id: string; text: string }
  | { op: "image"; entryId: string; id: string; removed: boolean }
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

/** How much of what was decided on is finished. Ideas and what is put aside do not count. */
export function progress(entries: Entry[]) {
  const own = entries.filter((e) => e.status !== "idea" && e.status !== "someday");
  return { done: own.filter((e) => e.status === "done").length, all: own.length };
}

export function doneThisWeek(entries: Entry[]) {
  const from = new Date(Date.now() - 7 * 864e5).toISOString();
  return entries.filter((e) => e.done && e.done > from).length;
}

/** Finished records by the time they were finished: today, yesterday, then by month. Expects the latest first. */
export function journal(entries: Entry[]) {
  const day = (d: Date) => new Date(d).setHours(0, 0, 0, 0), now = new Date();
  const groups = new Map<string, { entry: Entry; date?: string }[]>();
  for (const entry of entries) {
    let name = "Раньше", date: string | undefined;
    if (entry.done) {
      const at = new Date(entry.done), days = Math.round((day(now) - day(at)) / 864e5);
      if (days < 2) name = days < 1 ? "Сегодня" : "Вчера";
      else {
        name = at.toLocaleDateString("ru", { month: "long", year: at.getFullYear() === now.getFullYear() ? undefined : "numeric" }).replace(" г.", "");
        name = name[0].toUpperCase() + name.slice(1);
        date = at.toLocaleDateString("ru", { day: "numeric", month: "long" });
      }
    }
    groups.set(name, [...(groups.get(name) ?? []), { entry, date }]);
  }
  return [...groups];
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
