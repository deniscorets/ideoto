import { readdir, stat, statfs } from "node:fs/promises";
import { join } from "node:path";
import type { ServerInfo } from "@/lib/data";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { version } from "@/package.json";

/** What the server tells about itself. The inner workings are only for administrators. */
export async function GET() {
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  const status: ServerInfo = { version, uptime: Math.round(process.uptime()) };
  if (user.admin) {
    const client = await db.connect();
    try {
      const from = performance.now();
      await client.query("select 1");
      const answer = performance.now() - from;
      const { rows: [r] } = await client.query("select pg_database_size(current_database())::float8 as size, split_part(current_setting('server_version'), ' ', 1) as version");
      status.database = { ...r, answer };
    } finally {
      client.release();
    }
    status.memory = process.memoryUsage.rss();
    // In a container this is the disk where Docker keeps its data, the database included.
    const disk = await statfs("/").catch(() => undefined);
    if (disk) status.disk = { free: disk.bavail * disk.bsize, all: disk.blocks * disk.bsize };
    status.backup = await lastBackup();
  }
  return Response.json(status, { headers: { "cache-control": "private, no-store" } });
}

/** Known only where the folder with copies is given to the app, see deploy/compose.yaml. */
async function lastBackup(): Promise<ServerInfo["backup"]> {
  const folder = process.env.BACKUPS;
  if (!folder) return undefined;
  try {
    const name = (await readdir(/* turbopackIgnore: true */ folder)).filter((f) => /^ideoto-[\d-]+\.dump$/.test(f)).sort().at(-1);
    if (!name) return null;
    const { mtime, size } = await stat(/* turbopackIgnore: true */ join(folder, name));
    return { at: mtime.toISOString(), size };
  } catch {
    return undefined;
  }
}
