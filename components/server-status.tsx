import { useEffect, useState } from "react";
import { count, when, type ServerInfo } from "@/lib/data";
import { cn } from "@/lib/utils";

const every = 2000, kept = 30;
const whole = (n: number, digits = 0) => n.toLocaleString("ru", { maximumFractionDigits: digits });
const bytes = (n: number) => (n < 2 ** 20 ? `${whole(n / 2 ** 10)}\u00a0КБ` : n < 2 ** 30 ? `${whole(n / 2 ** 20)}\u00a0МБ` : `${whole(n / 2 ** 30, n < 10 * 2 ** 30 ? 1 : 0)}\u00a0ГБ`);
const ms = (n: number) => (n < 1 ? "меньше 1\u00a0мс" : `${whole(n)}\u00a0мс`);
function lasting(seconds: number) {
  const m = Math.floor(seconds / 60), h = Math.floor(m / 60), d = Math.floor(h / 24);
  const days = count(d, "день", "дня", "дней"), hours = count(h % 24, "час", "часа", "часов"), minutes = count(m % 60, "минута", "минуты", "минут");
  return d ? (h % 24 ? `${days} ${hours}` : days) : h ? (m % 60 ? `${hours} ${minutes}` : hours) : m ? minutes : "меньше минуты";
}

/** How the server is doing, measured while this is on the screen. */
export function ServerStatus() {
  // An old server does not know how to tell about itself.
  const [status, setStatus] = useState<ServerInfo | "old">();
  // The time there and back; null is no answer.
  const [pings, setPings] = useState<(number | null)[]>([]);

  useEffect(() => {
    let open = true, timer: ReturnType<typeof setTimeout>, turn = 0;
    const look = async () => {
      const r = await fetch("/api/status", { cache: "no-store" }).catch(() => undefined);
      if (open && r && (r.ok || r.status === 404)) setStatus(r.ok ? await r.json() : "old");
    };
    const ping = async () => {
      if (document.visibilityState === "visible") {
        // The first requests may have to open a connection, so they do not count.
        for (let i = 0; !turn && i < 2; i++) await fetch("/api/ping", { cache: "no-store" }).catch(() => undefined);
        const from = performance.now();
        const ok = await fetch("/api/ping", { cache: "no-store", signal: AbortSignal.timeout(5000) }).then((r) => r.status < 500, () => false);
        const took = performance.now() - from;
        if (!open) return;
        setPings((all) => [...all, ok ? took : null].slice(-kept));
        if (turn++ % 15 === 0) await look();
      }
      if (open) timer = setTimeout(ping, every);
    };
    ping();
    return () => { open = false; clearTimeout(timer); };
  }, []);

  const last = pings.at(-1), s = status === "old" ? undefined : status;
  const late = !!s && s.backup !== undefined && (!s.backup || isLate(s.backup.at));
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2.5 text-[17px] leading-6 [&>dt]:text-muted-foreground">
      <dt>Пинг</dt>
      <dd className="flex items-center gap-3">
        <span className={cn("min-w-14", last === null && "text-destructive")}>{last === undefined ? "…" : last === null ? "Нет ответа" : ms(last)}</span>
        <Trace pings={pings} />
      </dd>
      {status === "old" && <><dt>Версия</dt><dd>Старая, о себе не сообщает</dd></>}
      {s && (
        <>
          <dt>Версия</dt><dd>{s.version}</dd>
          <dt>Работает</dt><dd>{lasting(s.uptime)}</dd>
          {!!s.memory && <><dt>Память</dt><dd>{bytes(s.memory)}</dd></>}
          {s.database && <><dt>База</dt><dd>{bytes(s.database.size)}<Aside>PostgreSQL {s.database.version}, ответ {ms(s.database.answer)}</Aside></dd></>}
          {s.disk && <><dt>Свободно</dt><dd className={cn(s.disk.free < s.disk.all * 0.1 && "text-destructive")}>{bytes(s.disk.free)}<Aside>из {bytes(s.disk.all)} на диске</Aside></dd></>}
          {s.backup !== undefined && <><dt>Копия базы</dt><dd className={cn(late && "text-destructive")}>{s.backup ? when(s.backup.at) : "Ещё не было"}{s.backup && <Aside>{bytes(s.backup.size)}</Aside>}</dd></>}
        </>
      )}
    </dl>
  );
}

/** Copies are made every day. */
const isLate = (at: string) => Date.now() - Date.parse(at) > 2 * 864e5;
const Aside = ({ children }: { children: React.ReactNode }) => <span className="ml-2 text-[15px] text-muted-foreground">{children}</span>;

function Trace({ pings }: { pings: (number | null)[] }) {
  const top = Math.max(20, ...pings.map((p) => p ?? 0));
  return (
    <span aria-hidden className="flex h-5 min-w-0 items-end gap-[3px] overflow-hidden">
      {pings.map((p, i) => <span key={i} style={{ height: p === null ? "100%" : `${Math.max(12, (p / top) * 100)}%` }} className={cn("w-1 shrink-0 rounded-[2px]", p === null ? "bg-destructive" : "bg-tone/70")} />)}
    </span>
  );
}
