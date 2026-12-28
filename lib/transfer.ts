import type { Status, Workspace } from "./data";

/** What an export file holds. The same shape is accepted by the import. */
export type TransferFile = {
  ideoto: 1;
  projects: { name: string; about?: string; icon?: string; color?: string; entries: { title: string; text?: string; status?: Status; section?: string; notes?: { text: string; at?: string }[] }[] }[];
};
export type ImportResult = { name: string; existing: boolean; added: number; skipped: number }[];

export function toFile({ projects, entries }: Workspace): TransferFile {
  return {
    ideoto: 1,
    projects: projects.map((p) => ({
      name: p.name, about: p.about, icon: p.icon, color: p.color,
      entries: entries.filter((e) => e.projectId === p.id).map((e) => ({ title: e.title, text: e.text, status: e.status, section: e.section, notes: e.notes.map(({ text, at }) => ({ text, at })) })),
    })),
  };
}
