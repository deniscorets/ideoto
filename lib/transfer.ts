import type { Memo, Status, Workspace } from "./data";

type MemoItem = { text: string; format?: Memo["format"]; tags?: string[]; at?: string };
/** What an export file holds. The same shape is accepted by the import. */
export type TransferFile = {
  ideoto: 1;
  projects: { name: string; about?: string; icon?: string; color?: string; entries: { title: string; text?: string; status?: Status; section?: string; tags?: string[]; done?: string; due?: string; notes?: { text: string; at?: string }[] }[]; memos?: MemoItem[] }[];
  /** Notes outside projects. */
  memos?: MemoItem[];
};
export type ImportResult = { name: string; kind: "new" | "existing" | "loose"; added: number; memos: number; skipped: number }[];

export function toFile({ projects, entries, memos }: Workspace): TransferFile {
  const of = (id: string | null) => memos.filter((m) => m.projectId === id).map(({ text, format, tags, updated }) => ({ text, format, tags, at: updated }));
  return {
    ideoto: 1,
    projects: projects.map((p) => ({
      name: p.name, about: p.about, icon: p.icon, color: p.color,
      entries: entries.filter((e) => e.projectId === p.id).map((e) => ({ title: e.title, text: e.text, status: e.status, section: e.section, tags: e.tags, done: e.done ?? undefined, due: e.due ?? undefined, notes: e.notes.map(({ text, at }) => ({ text, at })) })),
      memos: of(p.id),
    })),
    memos: of(null),
  };
}
