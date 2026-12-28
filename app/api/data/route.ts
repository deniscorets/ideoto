import { after } from "next/server";
import { currentUser } from "@/lib/session";
import { applyOps, Denied, loadWorkspace, parseOps, purge } from "@/lib/workspace";

export async function GET() {
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  return Response.json(await loadWorkspace(user.id));
}

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  const ops = parseOps(await request.json().catch(() => undefined));
  if (!ops.success) return new Response(null, { status: 400 });
  try {
    await applyOps(user.id, ops.data);
  } catch (e) {
    if (e instanceof Denied) return new Response(null, { status: 403 });
    throw e;
  }
  if (ops.data.some((o) => o.op === "remove")) after(purge);
  return new Response(null, { status: 204 });
}
