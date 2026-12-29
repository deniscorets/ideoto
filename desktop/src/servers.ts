import { randomUUID } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { app, net, session, type Rectangle } from "electron";

/** The id also names the storage that belongs to this server. */
export type Server = { id: string; url: string };
type Saved = { servers: Server[]; current?: string; zoom?: number; bounds?: Rectangle; maximized?: boolean };

export const nameOf = (server: Server) => new URL(server.url).host;
export const storageOf = (server?: Server) => session.fromPartition(server ? "persist:" + server.id : "start");

/** What the app remembers between launches. The sign-in is not here, it stays in the storage of the server. */
export class Settings {
  private path = join(app.getPath("userData"), "settings.json");
  data: Saved = { servers: [] };

  constructor() {
    try {
      const saved = JSON.parse(readFileSync(this.path, "utf8"));
      if (Array.isArray(saved.servers)) this.data = saved;
    } catch {}
  }
  save(change: Partial<Saved>) {
    Object.assign(this.data, change);
    writeFileSync(this.path + ".new", JSON.stringify(this.data, null, 2), { mode: 0o600 });
    renameSync(this.path + ".new", this.path);
  }
  get current() {
    return this.data.servers.find((s) => s.id === this.data.current);
  }
  add(url: string) {
    const known = this.data.servers.find((s) => s.url === url);
    if (known) return known;
    const server = { id: randomUUID(), url };
    this.save({ servers: [...this.data.servers, server] });
    return server;
  }
  /** Forgets the address and the sign-in. Nothing changes on the server. */
  async remove(server: Server) {
    this.save({ servers: this.data.servers.filter((s) => s !== server), current: this.data.current === server.id ? undefined : this.data.current });
    await storageOf(server).clearStorageData();
  }
}

export class Problem extends Error {}

/** Without https only servers at home are allowed: a password must not cross the internet in the open. */
function atHome(host: string) {
  if (host.startsWith("[")) return /^\[(::1\]|f[cd]|fe[89ab])/.test(host);
  if (/^[\d.]+$/.test(host)) return /^(10|127|192\.168|169\.254|172\.(1[6-9]|2\d|3[01]))\./.test(host);
  return !host.includes(".") || /\.(local|lan|home|internal|home\.arpa)$/.test(host);
}

/** Finds Ideoto at the typed address. Without a scheme https is tried first, then http. */
export async function findServer(typed: string) {
  const text = typed.trim();
  let problem = new Problem("Проверьте адрес. Например: ideoto.example.com");
  for (const [i, base] of (text.includes("://") ? [text] : ["https://" + text, "http://" + text]).entries()) {
    if (!URL.canParse(base) || !/^https?:$/.test(new URL(base).protocol)) throw problem;
    try {
      return await probe(new URL(base));
    } catch (e) {
      // What https said matters more than a refusal of plain http.
      if (i === 0) problem = e as Problem;
    }
  }
  throw problem;
}

async function probe(url: URL) {
  // Servers before 0.1.9 have no /api/setup and are recognised by the description of their site.
  for (const path of ["/api/setup", "/manifest.webmanifest"]) {
    const { status, body, at } = await get(new URL(path, url));
    if (status !== 200) continue;
    let answer: { app?: string; name?: string } | null = null;
    try { answer = JSON.parse(body); } catch {}
    // The server may have sent us on, for example from http to https.
    if (answer?.app === "ideoto" || answer?.name === "Ideoto") return at.origin;
  }
  throw new Problem("По этому адресу отвечает не Ideoto");
}

function get(url: URL) {
  return new Promise<{ status: number; body: string; at: URL }>((done, fail) => {
    let at = url, size = 0;
    const open = "Без https можно подключаться только к серверам в домашней сети";
    if (url.protocol === "http:" && !atHome(url.hostname)) return fail(new Problem(open));
    const request = net.request({ url: url.href, redirect: "manual", credentials: "omit", cache: "no-store" });
    const stop = (text: string) => { clearTimeout(timer); fail(new Problem(text)); request.abort(); };
    const timer = setTimeout(() => stop("Сервер не отвечает"), 8000);
    request.on("redirect", (_status, _method, to) => {
      at = new URL(to);
      if (at.protocol === "http:" && !atHome(at.hostname)) stop(open);
      else request.followRedirect();
    });
    request.on("error", (e) => stop(explain(e)));
    request.on("response", (response) => {
      const parts: Buffer[] = [];
      response.on("data", (part) => {
        parts.push(part);
        if ((size += part.length) > 1e6) stop("По этому адресу отвечает не Ideoto");
      });
      response.on("error", (e: Error) => stop(explain(e)));
      response.on("end", () => { clearTimeout(timer); done({ status: response.statusCode, body: Buffer.concat(parts).toString(), at }); });
    });
    request.end();
  });
}

function explain({ message }: Error) {
  if (/INTERNET_DISCONNECTED/.test(message)) return "Нет подключения к сети";
  if (/NAME_NOT_RESOLVED|ADDRESS_INVALID/.test(message)) return "Такой адрес не найден";
  if (/TIMED_OUT/.test(message)) return "Сервер не отвечает";
  if (/ERR_CERT/.test(message)) return "Компьютер не доверяет сертификату этого сервера";
  if (/ERR_SSL/.test(message)) return "Не удалось установить защищённое соединение";
  return "Не удалось подключиться к серверу";
}
