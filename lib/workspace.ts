import "server-only";
import { z } from "zod";
import { db } from "./db";
import { statuses, type Status, type Workspace } from "./data";
import { maxMemo, maxSection } from "./rules";
import { countTags, giveTones, toTag } from "./tags";

export async function loadWorkspace(userId: string): Promise<Workspace> {
  const [projects, entries, notes, memos, files, tones] = await Promise.all([
    db.query("select id, name, about, icon, color from project where user_id = $1 and removed_at is null order by created_at", [userId]),
    db.query('select e.id, e.project_id as "projectId", e.status, e.section, e.title, e.text, e.tags, e.rank, e.created_at as made, e.done_at as done, e.due::text as due from entry e join project p on p.id = e.project_id where p.user_id = $1 and e.removed_at is null and p.removed_at is null order by e.rank desc, e.created_at desc', [userId]),
    db.query("select c.id, c.entry_id, c.text, c.created_at from comment c join entry e on e.id = c.entry_id join project p on p.id = e.project_id where p.user_id = $1 and c.removed_at is null and e.removed_at is null and p.removed_at is null order by c.created_at", [userId]),
    db.query('select m.id, m.project_id as "projectId", m.format, m.text, m.tags, m.updated_at as updated from memo m left join project p on p.id = m.project_id where m.user_id = $1 and m.removed_at is null and p.removed_at is null order by m.updated_at desc', [userId]),
    db.query("select id, entry_id from file where user_id = $1 and entry_id is not null and removed_at is null order by created_at, id", [userId]),
    db.query("select tag, color from tag_color where user_id = $1", [userId]),
  ]);
  const byEntry = Map.groupBy(notes.rows, (n) => n.entry_id), images = Map.groupBy(files.rows, (f) => f.entry_id);
  const data = {
    projects: projects.rows,
    memos: memos.rows.map((m) => ({ ...m, updated: m.updated.toISOString() })),
    entries: entries.rows.map((e) => ({ ...e, made: e.made.toISOString(), done: e.done?.toISOString() ?? null, notes: (byEntry.get(e.id) ?? []).map((n) => ({ id: n.id, text: n.text, at: n.created_at.toISOString() })), images: (images.get(e.id) ?? []).map((f) => f.id) })),
  };
  return { ...data, dated: true, tones: await keepTones(userId, countTags([...data.entries, ...data.memos]).map(([tag]) => tag), Object.fromEntries(tones.rows.map((t) => [t.tag, t.color]))) };
}

/** Colours of all tags; the new ones are remembered. */
async function keepTones(userId: string, tags: string[], known: Record<string, number>) {
  const all = giveTones(known, tags), fresh = tags.filter((t) => !Object.hasOwn(known, t));
  if (!fresh.length) return all;
  await db.query("insert into tag_color (user_id, tag, color) select $1, * from unnest($2::text[], $3::smallint[]) on conflict do nothing", [userId, fresh, fresh.map((t) => all[t])]);
  // Another request may have been first.
  const { rows } = await db.query("select tag, color from tag_color where user_id = $1 and tag = any($2)", [userId, fresh]);
  return { ...all, ...Object.fromEntries(rows.map((t) => [t.tag, t.color])) };
}

const id = z.uuid();
export const dueDay = z.iso.date().refine((d) => d >= "1900");
export const tagList = z.array(z.string().max(40).refine((t) => toTag(t) === t)).max(50);
const ops = z.array(z.discriminatedUnion("op", [
  z.object({ op: z.literal("project"), value: z.object({ id, name: z.string().max(60), about: z.string().max(2000), icon: z.string().max(20), color: z.string().max(20) }) }),
  z.object({ op: z.literal("entry"), value: z.object({ id, projectId: id, status: z.enum(statuses as [Status, ...Status[]]), section: z.string().max(maxSection).optional(), title: z.string().max(500), text: z.string().max(50000), tags: tagList.optional(), rank: z.number().optional(), due: dueDay.nullable().optional() }) }),
  z.object({ op: z.literal("memo"), value: z.object({ id, projectId: id.nullable(), format: z.enum(["text", "markdown"]), text: z.string().max(maxMemo), tags: tagList.optional() }) }),
  z.object({ op: z.literal("note"), id, entryId: id, text: z.string().trim().min(1).max(10000) }),
  z.object({ op: z.literal("image"), id, entryId: id, removed: z.boolean() }),
  z.object({ op: z.literal("remove"), kind: z.enum(["project", "entry", "note", "memo"]), id, removed: z.boolean() }),
])).min(1).max(500);
export const parseOps = (input: unknown) => ops.safeParse(input);

export class Denied extends Error {}

/** Applies the changes in order, all or none. Every statement is limited to the user's own rows. */
export async function applyOps(userId: string, list: z.infer<typeof ops>) {
  const client = await db.connect();
  const own = "exists (select 1 from project p where p.id = entry.project_id and p.user_id = $1)";
  try {
    await client.query("begin");
    for (const o of list) {
      if (o.op === "remove") {
        // Removal of something that was never saved is not an error.
        const date = o.removed ? "now()" : "null";
        await client.query({
          project: `update project set removed_at = ${date} where user_id = $1 and id = $2`,
          entry: `update entry set removed_at = ${date} where ${own} and id = $2`,
          note: `update comment set removed_at = ${date} from entry where entry.id = comment.entry_id and ${own} and comment.id = $2`,
          memo: `update memo set removed_at = ${date} where user_id = $1 and id = $2`,
        }[o.kind], [userId, o.id]);
        continue;
      }
      const done =
        o.op === "project"
          ? await client.query(
              `insert into project (user_id, id, name, about, icon, color) values ($1, $2, $3, $4, $5, $6)
               on conflict (id) do update set name = $3, about = $4, icon = $5, color = $6 where project.user_id = $1`,
              [userId, o.value.id, o.value.name, o.value.about, o.value.icon, o.value.color])
          : o.op === "entry"
            ? await client.query(
                `insert into entry (id, project_id, status, title, text, section, rank, done_at, tags, due) select $2::uuid, id, $4, $5, $6, coalesce($7, ''),
                   coalesce($8, (select coalesce(max(e.rank), 0) + 1024 from entry e join project p on p.id = e.project_id where p.user_id = $1)),
                   case when $4 = 'done' then clock_timestamp() end, coalesce($9::text[], '{}'), $10::date from project where id = $3 and user_id = $1
                 on conflict (id) do update set project_id = excluded.project_id, status = $4, title = $5, text = $6, section = coalesce($7, entry.section), rank = coalesce($8, entry.rank), tags = coalesce($9::text[], entry.tags), due = case when $11 then $10::date else entry.due end,
                   done_at = case when $4 <> 'done' then null when entry.status = 'done' then entry.done_at else clock_timestamp() end where ${own}`,
                [userId, o.value.id, o.value.projectId, o.value.status, o.value.title, o.value.text, o.value.section ?? null, o.value.rank ?? null, o.value.tags ?? null, o.value.due ?? null, /* Older apps do not send it. */ o.value.due !== undefined])
            : o.op === "memo"
            ? await client.query(
                `insert into memo (id, user_id, project_id, format, text, tags) select $2::uuid, $1, $3::uuid, $4, $5, coalesce($6::text[], '{}')
                 where $3::uuid is null or exists (select 1 from project where id = $3::uuid and user_id = $1)
                 on conflict (id) do update set project_id = $3::uuid, format = $4, text = $5, tags = coalesce($6::text[], memo.tags), updated_at = case when memo.text = $5 then memo.updated_at else clock_timestamp() end where memo.user_id = $1`,
                [userId, o.value.id, o.value.projectId, o.value.format, o.value.text, o.value.tags ?? null])
            : o.op === "image"
            ? await client.query(
                `update file set entry_id = entry.id, removed_at = case when $4 then now() end from entry where file.id = $2 and file.user_id = $1 and entry.id = $3 and ${own}`,
                [userId, o.id, o.entryId, o.removed])
            : await client.query(
                `insert into comment (id, entry_id, text) select $2::uuid, entry.id, $4 from entry where entry.id = $3 and ${own}
                 on conflict (id) do update set text = excluded.text where comment.entry_id = excluded.entry_id`,
                [userId, o.id, o.entryId, o.text]);
      // A repeated comment inserts nothing; that is a retry, not a refusal.
      if (!done.rowCount && o.op !== "note") throw new Denied();
    }
    await client.query("commit");
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
}

/** Removed records can be restored for 30 days; after that they and their pictures go for good. */
export async function purge() {
  await db.query("delete from comment where removed_at < now() - interval '30 days'");
  await db.query("delete from entry where removed_at < now() - interval '30 days'");
  await db.query("delete from memo where removed_at < now() - interval '30 days'");
  await db.query("delete from project where removed_at < now() - interval '30 days'");
  await db.query("delete from file where removed_at < now() - interval '30 days'");
  await db.query(`delete from file f where entry_id is null and created_at < now() - interval '1 day'
    and not exists (select 1 from "user" where image = '/api/files/' || f.id)`);
}
