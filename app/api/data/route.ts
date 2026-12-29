import { createHash } from "node:crypto";
import { after } from "next/server";
import { currentUser } from "@/lib/session";
import { applyOps, Denied, loadWorkspace, parseOps, purge } from "@/lib/workspace";

/** The answer has a fingerprint: whoever already has the same data gets only "nothing new". */
export async function GET(request: Request) {
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  const body = JSON.stringify(await loadWorkspace(user.id));
  const print = createHash("sha256").update(body).digest("hex").slice(0, 32), headers = { etag: `"${print}"`, "cache-control": "private, no-store" };
  // A proxy may add its own marks around the fingerprint.
  if (request.headers.get("if-none-match")?.includes(print)) return new Response(null, { status: 304, headers });
  return new Response(body, { headers: { ...headers, "content-type": "application/json" } });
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
