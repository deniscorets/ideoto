// Applies new files from db/ in order, each one once and in its own transaction.
import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const root = new URL("..", import.meta.url);
if (!process.env.DATABASE_URL) process.loadEnvFile(new URL(".env", root));
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("select pg_advisory_lock(4300)");
  await client.query("create table if not exists migration (name text primary key, applied_at timestamptz not null default now())");
  const done = new Set((await client.query("select name from migration")).rows.map((r) => r.name));
  for (const name of (await readdir(new URL("db/", root))).filter((f) => f.endsWith(".sql") && !done.has(f)).sort()) {
    await client.query("begin");
    await client.query(await readFile(new URL(`db/${name}`, root), "utf8"));
    await client.query("insert into migration (name) values ($1)", [name]);
    await client.query("commit");
    console.log("Applied", name);
  }
} finally {
  await client.end();
}
