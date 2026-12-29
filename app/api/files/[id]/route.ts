import { db } from "@/lib/db";
import { imageType } from "@/lib/rules";
import { currentUser } from "@/lib/session";

/** Pictures are private to their owner; an avatar is visible to everyone who is signed in. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const { rows } = await db.query(`select data from file where id::text = $1 and (user_id = $2 or exists (select 1 from "user" where image = '/api/files/' || $1))`, [id, user.id]);
  if (!rows[0]) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(rows[0].data), { headers: { "content-type": imageType(rows[0].data) ?? "application/octet-stream", "x-content-type-options": "nosniff", "cache-control": "private, max-age=31536000, immutable" } });
}
