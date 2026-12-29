import { toast } from "sonner";
import type { Op, Workspace } from "./data";

// Changes show on screen at once and are saved in the background. Each key holds only the latest state of a record.
const queue = new Map<string, Op>();
let timer: ReturnType<typeof setTimeout> | undefined;
let sending: Promise<void> | undefined;
let version = 0;
let failed = false;

const keyOf = (o: Op) => (o.op === "project" || o.op === "entry" || o.op === "memo" ? o.op + o.value.id : o.op + o.id);
// A record must exist before anything that refers to it.
// The server takes a limited number of changes at once.
const most = 400;
const rank = { project: 0, entry: 1, memo: 1, note: 2, image: 2, remove: 3 };

export function save(...ops: Op[]) {
  version++;
  for (const o of ops) queue.set(keyOf(o), o);
  schedule(500);
}

function schedule(delay: number) {
  clearTimeout(timer);
  timer = setTimeout(flush, delay);
}

const pending = () => [...queue].sort(([, a], [, b]) => rank[a.op] - rank[b.op]).slice(0, most);
function post(ops: Op[], keepalive = false) {
  const body = JSON.stringify(ops);
  // Browsers refuse a request that outlives the page if it is over 64 KB.
  return fetch("/api/data", { method: "POST", keepalive: keepalive && new Blob([body]).size < 60_000, headers: { "content-type": "application/json" }, body });
}

export function flush(): Promise<void> {
  clearTimeout(timer);
  if (sending) return sending.then(flush);
  if (!queue.size) return Promise.resolve();
  const batch = pending(), more = queue.size > batch.length;
  sending = post(batch.map(([, op]) => op))
    .then((r) => {
      if (r.status === 401) return location.replace("/login");
      if (r.status >= 500) throw new Error();
      failed = false;
      for (const [key, op] of batch) if (queue.get(key) === op) queue.delete(key);
      if (!r.ok) toast.error("Последнее изменение не сохранилось. Обновите страницу.", { id: "sync", duration: Infinity });
      else toast.dismiss("sync");
      if (queue.size) schedule(300);
    })
    .catch(() => {
      failed = true;
      toast.error("Нет связи. Изменения сохранятся, когда она появится.", { id: "sync", duration: Infinity });
      schedule(4000);
    })
    .finally(() => { sending = undefined; });
  return more ? sending.then(() => (queue.size && !failed ? flush() : undefined)) : sending;
}

/** True while some changes have not reached the server. */
export const unsaved = () => queue.size > 0;

/** Sends what is left when the page is being hidden or closed. */
export function flushOnHide() {
  if (queue.size) post(pending().map(([, op]) => op), true).catch(() => {});
}

let seen: string | null = null;
/**
 * Fresh data from the server, or nothing if local changes are still on their way.
 * With `news` also nothing if the server has the same as last time.
 */
export async function refresh(news = false): Promise<Workspace | undefined> {
  if (queue.size || sending) return;
  const before = version;
  const r = await fetch("/api/data", { cache: "no-store", headers: news && seen ? { "if-none-match": seen } : {} }).catch(() => undefined);
  if (r?.status === 401) location.replace("/login");
  if (r?.status !== 200) return;
  const data = await r.json();
  if (before !== version) return;
  seen = r.headers.get("etag");
  return data;
}
