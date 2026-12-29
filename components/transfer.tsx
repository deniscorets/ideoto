"use client";

import { useRef, useState } from "react";
import { IconFileExport, IconFileImport } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { count, type Workspace } from "@/lib/data";
import { flush, refresh } from "@/lib/sync";
import { toFile, type ImportResult } from "@/lib/transfer";

const memos = (n: number) => count(n, "заметка", "заметки", "заметок");
const sum = (added: number, notes: number) => [added && records(added), notes && memos(notes)].filter(Boolean).join(", ");
const records = (n: number) => count(n, "запись", "записи", "записей");

/** Moves projects in and out as one file. */
export function Transfer({ onData }: { onData: (data: Workspace) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [plan, setPlan] = useState<{ body: string; projects: ImportResult }>();
  const [busy, setBusy] = useState(false);
  const total = plan?.projects.reduce((n, p) => n + p.added, 0) ?? 0;
  const notes = plan?.projects.reduce((n, p) => n + p.memos, 0) ?? 0;
  const fresh = !!notes || plan?.projects.some((p) => p.kind === "new");

  async function send(body: string, check: boolean): Promise<ImportResult | undefined> {
    setBusy(true);
    try {
      await flush();
      const r = await fetch("/api/import" + (check ? "?check" : ""), { method: "POST", headers: { "content-type": "application/json" }, body });
      if (r.ok) return await r.json();
      if (r.status === 401) location.replace("/login");
      else toast.error(r.status === 400 ? "Это не файл Ideoto или он повреждён" : r.status === 413 ? "Файл слишком большой" : "Не получилось загрузить файл");
    } catch {
      toast.error("Нет связи. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  }
  async function pick(file: File) {
    const body = await file.text();
    const projects = await send(body, true);
    if (projects) setPlan({ body, projects });
  }
  async function load() {
    if (!plan || !(await send(plan.body, false))) return;
    setPlan(undefined);
    const data = await refresh();
    if (data) onData(data);
    toast(`Добавлено: ${sum(total, notes) || records(0)}`);
  }
  async function save() {
    await flush();
    const data = await refresh();
    if (!data) return void toast.error("Нет связи. Попробуйте ещё раз.");
    const url = URL.createObjectURL(new Blob([JSON.stringify(toFile(data), null, 2)], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `ideoto-${new Date().toLocaleDateString("sv")}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  return (
    <>
      <p className="mb-4 text-[17px] leading-relaxed">Все проекты, записи и заметки одним файлом. При импорте они добавятся к тем, что уже есть, без повторов. Изображения в файл не входят.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={busy} onClick={() => input.current?.click()} className="h-11 px-4 text-[15px]"><IconFileImport className="size-5" /> Импорт</Button>
        <Button variant="secondary" disabled={busy} onClick={save} className="h-11 px-4 text-[15px]"><IconFileExport className="size-5" /> Экспорт</Button>
      </div>
      <input ref={input} type="file" accept=".json,application/json" hidden aria-label="Файл для импорта" onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (f) pick(f);
      }} />
      <Dialog open={!!plan} onOpenChange={(on) => !on && !busy && setPlan(undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Импорт</DialogTitle>
            <DialogDescription>{total || fresh ? "Вот что добавится в Ideoto." : "Всё из этого файла уже есть в Ideoto."}</DialogDescription>
          </DialogHeader>
          <ul className="max-h-[50dvh] overflow-y-auto">
            {plan?.projects.map((p, i) => (
              <li key={i} className="flex items-baseline justify-between gap-4 border-t border-border py-2.5 first:border-0">
                <span className="min-w-0"><span className="block truncate text-[17px]">{p.name}</span><span className="text-[14px] text-muted-foreground">{[{ new: "Новый проект", existing: "Проект уже есть", loose: "" }[p.kind], p.skipped && `повторов: ${p.skipped}`].filter(Boolean).join(", ")}</span></span>
                <span className="shrink-0 text-[15px] text-muted-foreground">{sum(p.added, p.memos) || "Ничего нового"}</span>
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-11 text-[15px]" disabled={busy} onClick={() => setPlan(undefined)}>Отмена</Button>
            <Button className="h-11 text-[15px]" disabled={busy || !(total || fresh)} onClick={load}>Добавить</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
