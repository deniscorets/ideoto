import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { app, protocol, type Session } from "electron";
import type { Server } from "./servers";

export const home = "ideoto://app/";
const system = process.platform === "win32" ? "Windows" : process.platform === "darwin" ? "Macintosh" : "Linux";
const types: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const policy = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";

/** Must be called before the app is ready. */
export const declare = () => protocol.registerSchemesAsPrivileged([{ scheme: "ideoto", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

/**
 * Serves the page: its files come from the app itself, and everything under /api from the chosen server.
 * The sign-in is kept in the storage of that server and is never visible to the page.
 */
export function serve(storage: Session, server?: Server) {
  if (storage.protocol.isProtocolHandled("ideoto")) return;
  storage.protocol.handle("ideoto", async (request) => {
    const url = new URL(request.url);
    try {
      return url.pathname.startsWith("/api/") ? await ask(storage, server, request, url) : await file(url.pathname);
    } catch {
      return Response.error();
    }
  });
}

async function ask(storage: Session, server: Server | undefined, request: Request, url: URL) {
  if (!server) return Response.error();
  const headers = new Headers({ Origin: server.url, "User-Agent": `Ideoto (${system})` });
  for (const name of ["Content-Type", "Accept", "If-None-Match"]) if (request.headers.has(name)) headers.set(name, request.headers.get(name)!);
  const body = ["GET", "HEAD"].includes(request.method) ? undefined : await request.arrayBuffer();
  // Not tied to the page: a save must arrive even if the page is closing. A redirect fails, the sign-in never goes to another address.
  const answer = await storage.fetch(server.url + url.pathname + url.search, { method: request.method, headers, body, credentials: "include", redirect: "manual", cache: "no-store", bypassCustomProtocolHandlers: true, signal: AbortSignal.timeout(body?.byteLength ? 60000 : 20000) });
  const data = [204, 304].includes(answer.status) ? null : await answer.arrayBuffer();
  if (url.pathname.startsWith("/api/auth/")) await storage.cookies.flushStore();
  const out = new Headers();
  for (const name of ["Content-Type", "ETag", "Retry-After", "X-Retry-After"]) if (answer.headers.has(name)) out.set(name, answer.headers.get(name)!);
  return new Response(data, { status: answer.status, headers: out });
}

async function file(path: string) {
  const root = join(app.getAppPath(), "web");
  // Addresses like /login are the page itself.
  const at = normalize(join(root, extname(path) ? decodeURIComponent(path) : "index.html"));
  if (!at.startsWith(root + sep)) return Response.error();
  const type = types[extname(at)] ?? "application/octet-stream";
  return new Response(new Uint8Array(await readFile(at)), { headers: { "Content-Type": type, ...(type.startsWith("text/html") && { "Content-Security-Policy": policy }) } });
}

