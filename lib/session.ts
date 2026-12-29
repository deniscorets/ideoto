import "server-only";
import { headers } from "next/headers";
import { auth } from "./auth";
import { db } from "./db";
import { toUser, type User } from "./data";

/** The signed-in user, checked against the database on every call. */
export async function currentUser(): Promise<User | undefined> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return;
  return toUser(session.user);
}

export async function hasUsers() {
  return (await db.query('select 1 from "user" limit 1')).rowCount !== 0;
}
