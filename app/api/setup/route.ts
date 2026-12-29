import { createHash, timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { loginPattern, minPassword } from "@/lib/rules";
import { hasUsers } from "@/lib/session";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Tells an app that this is Ideoto and whether the first account is still to be created. */
export async function GET() {
  await connection();
  return Response.json({ app: "ideoto", first: !(await hasUsers()), needsCode: !!process.env.SETUP_CODE });
}

/** Creates the first account, an administrator. Works only while there are no accounts at all, and needs SETUP_CODE if it is set. */
export async function POST(request: Request) {
  // Other sites cannot send this type without permission.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return new Response(null, { status: 415 });
  const problem = await createFirstUser((await request.json().catch(() => null)) ?? {});
  return problem ? Response.json({ problem }, { status: 400 }) : new Response(null, { status: 204 });
}

async function createFirstUser(input: Record<string, unknown>): Promise<string | undefined> {
  const text = (key: string) => String(input[key] ?? "");
  const name = text("name").trim(), username = text("username").trim(), password = text("password");
  if (!name || name.length > 60 || !loginPattern.test(username) || password.length < minPassword || password.length > 128) return "Проверьте имя, логин и пароль";
  const code = process.env.SETUP_CODE;
  if (code && !timingSafeEqual(digest(code), digest(text("code").trim()))) return "Неверный код установки";
  const client = await db.connect();
  try {
    await client.query("select pg_advisory_lock(4301)");
    if (await hasUsers()) return "Аккаунт уже создан. Обновите страницу и войдите.";
    await auth.api.createUser({ body: { email: `${crypto.randomUUID()}@ideoto.local`, name, password, role: "admin", data: { username } } });
  } finally {
    await client.query("select pg_advisory_unlock(4301)");
    client.release();
  }
}
