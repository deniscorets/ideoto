import { toast } from "sonner";
import type { Op, Workspace } from "./data";

// Changes show on screen at once and are saved in the background. Each key holds only the latest state of a record.
const queue = new Map<string, Op>();
let timer: ReturnType<typeof setTimeout> | undefined;
let sending: Promise<void> | undefined;
let version = 0;

const keyOf = (o: Op) => (o.op === "project" || o.op === "entry" ? o.op + o.value.id : o.op + o.id);
// A record must exist before anything that refers to it.
const rank = { project: 0, entry: 1, note: 2, remove: 3 };

export function save(...ops: Op[]) {
  version++;
  for (const o of ops) queue.set(keyOf(o), o);
  schedule(500);
}

function schedule(delay: number) {
  clearTimeout(timer);
  timer = setTimeout(flush, delay);
}

function post(keepalive = false) {
  const ops = [...queue.values()].sort((a, b) => rank[a.op] - rank[b.op]);
  return fetch("/api/data", { method: "POST", keepalive, headers: { "content-type": "application/json" }, body: JSON.stringify(ops) });
}

export function flush(): Promise<void> {
  clearTimeout(timer);
  if (sending) return sending.then(flush);
  if (!queue.size) return Promise.resolve();
  const batch = [...queue];
  sending = post()
    .then((r) => {
      if (r.status === 401) return location.replace("/login");
      if (r.status >= 500) throw new Error();
      for (const [key, op] of batch) if (queue.get(key) === op) queue.delete(key);
      if (!r.ok) toast.error("Последнее изменение не сохранилось. Обновите страницу.", { id: "sync", duration: Infinity });
      else toast.dismiss("sync");
      if (queue.size) schedule(300);
    })
    .catch(() => {
      toast.error("Нет связи. Изменения сохранятся, когда она появится.", { id: "sync", duration: Infinity });
      schedule(4000);
    })
    .finally(() => { sending = undefined; });
  return sending;
}

/** Sends what is left when the page is being hidden or closed. */
export function flushOnHide() {
  if (queue.size) post(true).catch(() => {});
}

/** Fresh data from the server, or nothing if local changes are still on their way. */
export async function refresh(): Promise<Workspace | undefined> {
  if (queue.size || sending) return;
  const before = version;
  const r = await fetch("/api/data").catch(() => undefined);
  if (r?.status === 401) location.replace("/login");
  if (r?.ok) {
    const data = await r.json();
    if (before === version) return data;
  }
}
