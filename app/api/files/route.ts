import { db } from "@/lib/db";
import { maxFile } from "@/lib/rules";
import { currentUser } from "@/lib/session";

/** Takes a JPEG that the browser has already scaled down. */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  if (Number(request.headers.get("content-length") ?? 0) > maxFile) return new Response(null, { status: 413 });
  const data = Buffer.from(await request.arrayBuffer());
  if (data.length > maxFile) return new Response(null, { status: 413 });
  if (data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) return new Response(null, { status: 415 });
  const { rows } = await db.query("insert into file (user_id, data) values ($1, $2) returning id", [user.id, data]);
  return Response.json({ url: `/api/files/${rows[0].id}` });
}
