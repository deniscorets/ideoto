import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/settings";
import { app } from "./bridge";

/** Replaces the app with the new version. It then opens again by itself. */
async function update() {
  const wait = toast.loading("Обновление…", { duration: Infinity });
  const { problem } = await app({ do: "update" });
  toast.dismiss(wait);
  if (problem) toast.error(problem);
}
export const news = (version: string) => toast(`Вышла версия ${version}`, { id: "news", duration: 20000, action: { label: "Обновить", onClick: update } });

/** The version of the app, in the settings. */
export function Updates() {
  const [version, setVersion] = useState<string>();
  const [next, setNext] = useState<string>();
  const [word, setWord] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => { app({ do: "state" }).then((a) => { setVersion(a.version); setNext(a.next); }); }, []);

  async function press() {
    setBusy(true);
    if (next) await update();
    else {
      const a = await app({ do: "check" });
      setNext(a.next);
      setWord(a.problem ?? (a.next ? undefined : "У вас последняя версия"));
    }
    setBusy(false);
  }
  return (
    <Section title="Приложение">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[17px]">Версия {version}</p>
          {(next || word) && <p role="status" className="text-[15px] text-muted-foreground">{next ? `Вышла версия ${next}` : word}</p>}
        </div>
        <Button variant={next ? "default" : "secondary"} disabled={busy} onClick={press} className="h-10 px-3.5 text-[15px]">{next ? "Обновить" : "Проверить обновления"}</Button>
      </div>
    </Section>
  );
}
