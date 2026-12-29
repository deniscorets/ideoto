import "server-only";
import { z } from "zod";
import { statuses, type Status } from "./data";
import { db } from "./db";
import { maxMemo, maxSection } from "./rules";
import type { ImportResult } from "./transfer";
import { dueDay, tagList } from "./workspace";

const memos = z.array(z.object({ text: z.string().max(maxMemo).refine((t) => t.trim()), format: z.enum(["text", "markdown"]).default("markdown"), tags: tagList.default([]), at: z.iso.datetime().optional() })).max(5000).default([]);
const file = z.object({
  ideoto: z.literal(1),
  projects: z.array(z.object({
    name: z.string().trim().min(1).max(60),
    about: z.string().max(2000).default(""),
    icon: z.string().max(20).default("box"),
    color: z.string().max(20).default("blue"),
    entries: z.array(z.object({
      title: z.string().trim().min(1).max(500),
      text: z.string().max(50000).default(""),
      status: z.enum(statuses as [Status, ...Status[]]).default("idea"),
      section: z.string().trim().max(maxSection).default(""),
      tags: tagList.default([]),
      done: z.iso.datetime().optional(),
      due: dueDay.optional(),
      notes: z.array(z.object({ text: z.string().trim().min(1).max(10000), at: z.iso.datetime().optional() })).max(1000).default([]),
    })).max(5000),
    memos,
  })).max(200),
  memos,
});
export const parseFile = (input: unknown) => file.safeParse(input);

/**
 * Adds everything from the file, all or nothing. A project with the same name is continued and keeps its look,
 * and records it already has are skipped, so loading a file twice changes nothing. With `check` nothing is kept.
 */
export async function importFile(userId: string, { projects, memos: loose }: z.infer<typeof file>, check: boolean): Promise<ImportResult> {
  const client = await db.connect();
  const result: ImportResult = [];
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [userId]);
    const addMemos = async (project: string | null, list: z.infer<typeof memos>) => {
      const has = new Set((await client.query("select text from memo where user_id = $1 and project_id is not distinct from $2::uuid and removed_at is null", [userId, project])).rows.map((m) => m.text));
      let added = 0;
      for (const m of list) {
        if (has.has(m.text)) continue;
        has.add(m.text);
        added++;
        await client.query("insert into memo (id, user_id, project_id, format, text, updated_at, tags) values (gen_random_uuid(), $1, $2, $3, $4, coalesce($5::timestamptz, clock_timestamp()), $6)", [userId, project, m.format, m.text, m.at ?? null, m.tags]);
      }
      return added;
    };
    let rank: number = (await client.query("select coalesce(max(e.rank), 0) as top from entry e join project p on p.id = e.project_id where p.user_id = $1", [userId])).rows[0].top;
    for (const p of projects) {
      const found = await client.query("select id from project where user_id = $1 and removed_at is null and lower(trim(name)) = lower($2) order by created_at limit 1", [userId, p.name]);
      const id: string = found.rows[0]?.id ??
        (await client.query("insert into project (id, user_id, name, about, icon, color) values (gen_random_uuid(), $1, $2, $3, $4, $5) returning id", [userId, p.name, p.about, p.icon, p.color])).rows[0].id;
      const has = new Set((await client.query("select title, text from entry where project_id = $1 and removed_at is null", [id])).rows.map((e) => JSON.stringify([e.title, e.text])));
      let added = 0;
      // Lists show the newest first, so the last record of the file goes in first.
      for (const e of p.entries.toReversed()) {
        const key = JSON.stringify([e.title, e.text]);
        if (has.has(key)) continue;
        has.add(key);
        added++;
        const entry = await client.query("insert into entry (id, project_id, status, title, text, section, rank, done_at, tags, due) values (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9) returning id", [id, e.status, e.title, e.text, e.section, (rank += 1024), e.status === "done" ? e.done ?? null : null, e.tags, e.due ?? null]);
        for (const n of e.notes) await client.query("insert into comment (id, entry_id, text, created_at) values (gen_random_uuid(), $1, $2, coalesce($3::timestamptz, clock_timestamp()))", [entry.rows[0].id, n.text, n.at ?? null]);
      }
      const notes = await addMemos(id, p.memos);
      result.push({ name: p.name, kind: found.rowCount ? "existing" : "new", added, memos: notes, skipped: p.entries.length - added + p.memos.length - notes });
    }
    if (loose.length) {
      const notes = await addMemos(null, loose);
      result.push({ name: "Заметки без проекта", kind: "loose", added: 0, memos: notes, skipped: loose.length - notes });
    }
    await client.query(check ? "rollback" : "commit");
    return result;
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
}
