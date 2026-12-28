import "server-only";
import { z } from "zod";
import { db } from "./db";
import { statuses, type Status, type Workspace } from "./data";
import { maxSection } from "./rules";

export async function loadWorkspace(userId: string): Promise<Workspace> {
  const [projects, entries, notes] = await Promise.all([
    db.query("select id, name, about, icon, color from project where user_id = $1 and removed_at is null order by created_at", [userId]),
    db.query('select e.id, e.project_id as "projectId", e.status, e.section, e.title, e.text, e.rank, e.created_at as made from entry e join project p on p.id = e.project_id where p.user_id = $1 and e.removed_at is null and p.removed_at is null order by e.rank desc, e.created_at desc', [userId]),
    db.query("select c.id, c.entry_id, c.text, c.created_at from comment c join entry e on e.id = c.entry_id join project p on p.id = e.project_id where p.user_id = $1 and c.removed_at is null and e.removed_at is null and p.removed_at is null order by c.created_at", [userId]),
  ]);
  const byEntry = Map.groupBy(notes.rows, (n) => n.entry_id);
  return {
    projects: projects.rows,
    entries: entries.rows.map((e) => ({ ...e, made: e.made.toISOString(), notes: (byEntry.get(e.id) ?? []).map((n) => ({ id: n.id, text: n.text, at: n.created_at.toISOString() })) })),
  };
}

const id = z.uuid();
const ops = z.array(z.discriminatedUnion("op", [
  z.object({ op: z.literal("project"), value: z.object({ id, name: z.string().max(60), about: z.string().max(2000), icon: z.string().max(20), color: z.string().max(20) }) }),
  z.object({ op: z.literal("entry"), value: z.object({ id, projectId: id, status: z.enum(statuses as [Status, ...Status[]]), section: z.string().max(maxSection).optional(), title: z.string().max(500), text: z.string().max(50000), rank: z.number().optional() }) }),
  z.object({ op: z.literal("note"), id, entryId: id, text: z.string().trim().min(1).max(10000) }),
  z.object({ op: z.literal("remove"), kind: z.enum(["project", "entry", "note"]), id, removed: z.boolean() }),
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
                `insert into entry (id, project_id, status, title, text, section, rank) select $2::uuid, id, $4, $5, $6, coalesce($7, ''),
                   coalesce($8, (select coalesce(max(e.rank), 0) + 1024 from entry e join project p on p.id = e.project_id where p.user_id = $1)) from project where id = $3 and user_id = $1
                 on conflict (id) do update set project_id = excluded.project_id, status = $4, title = $5, text = $6, section = coalesce($7, entry.section), rank = coalesce($8, entry.rank) where ${own}`,
                [userId, o.value.id, o.value.projectId, o.value.status, o.value.title, o.value.text, o.value.section ?? null, o.value.rank ?? null])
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
  await db.query("delete from project where removed_at < now() - interval '30 days'");
  await db.query(`delete from file f where created_at < now() - interval '1 day'
    and not exists (select 1 from "user" where image = '/api/files/' || f.id)`);
}
