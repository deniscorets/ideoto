// A real Ideoto server with an empty database of its own. Needs `npm run build` in the root and DATABASE_URL of a Postgres that may be written to.
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { join } from "node:path";

export const root = join(import.meta.dirname, "../..");
const { Client } = createRequire(join(root, "package.json"))("pg");
export const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export async function server(port) {
  const url = new URL(process.env.DATABASE_URL), name = "ideoto_desktop_" + port;
  const admin = async (...lines) => {
    const db = new Client({ connectionString: new URL("/postgres", url).href });
    await db.connect();
    for (const line of lines) await db.query(line);
    await db.end();
  };
  await admin(`drop database if exists ${name} with (force)`, `create database ${name}`);
  const base = "http://localhost:" + port;
  const env = { ...process.env, DATABASE_URL: new URL("/" + name, url).href, APP_URL: base, WEB: "off", BETTER_AUTH_SECRET: "only-for-the-tests-0123456789abcdef", SETUP_CODE: "" };
  execFileSync(process.execPath, [join(root, "scripts/migrate.mjs")], { cwd: root, env, stdio: "pipe" });
  let running;
  process.once("exit", () => running?.kill());
  const self = {
    base,
    async start() {
      running = spawn(process.execPath, [join(root, "node_modules/next/dist/bin/next"), "start", "-p", String(port)], { cwd: root, env, stdio: ["ignore", "ignore", "inherit"] });
      for (let i = 0; i < 120; i++) {
        if (await fetch(base + "/api/setup").then((r) => r.ok, () => false)) return;
        await wait(250);
      }
      throw new Error("The server did not start");
    },
    async stop() {
      if (!running) return;
      const gone = new Promise((done) => running.once("exit", done));
      running.kill();
      await gone;
      running = undefined;
    },
    async end() {
      await self.stop();
      await admin(`drop database if exists ${name} with (force)`);
    },
  };
  await self.start();
  return self;
}

/** Another device: talks to the same server on its own. */
export async function device(base, username, password) {
  const send = (path, body, cookie = "") => fetch(base + path, { method: body ? "POST" : "GET", headers: { Origin: base, Cookie: cookie, "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  const entered = await send("/api/auth/sign-in/username", { username, password });
  if (!entered.ok) throw new Error("Sign-in: " + entered.status);
  const cookie = entered.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  return {
    async save(...ops) {
      const r = await send("/api/data", ops, cookie);
      if (!r.ok) throw new Error("Save: " + r.status);
    },
    data: async () => (await send("/api/data", undefined, cookie)).json(),
  };
}

let failed = 0;
export function ok(what, value) {
  console.log((value ? "ok    " : "FAIL  ") + what);
  if (!value) failed++;
}
export function finish(error) {
  if (error) console.log("STOP  " + (error.stack ?? error));
  console.log(error || failed ? "FAILED" : "DONE");
  process.exit(error || failed ? 1 : 0);
}
