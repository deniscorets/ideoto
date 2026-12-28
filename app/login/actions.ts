"use server";

import { createHash, timingSafeEqual } from "node:crypto";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { loginPattern, minPassword } from "@/lib/rules";
import { hasUsers } from "@/lib/session";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Creates the first account, an administrator. Works only while there are no accounts at all, and needs SETUP_CODE if it is set. */
export async function createFirstUser(input: { name: string; username: string; password: string; code: string }): Promise<string | undefined> {
  const name = String(input.name).trim(), username = String(input.username).trim(), password = String(input.password);
  if (!name || name.length > 60 || !loginPattern.test(username) || password.length < minPassword || password.length > 128) return "Проверьте имя, логин и пароль";
  const code = process.env.SETUP_CODE;
  if (code && !timingSafeEqual(digest(code), digest(String(input.code).trim()))) return "Неверный код установки";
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
