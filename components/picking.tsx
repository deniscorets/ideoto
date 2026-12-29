"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { IconCircle, IconCircleCheckFilled, IconCopy, IconCopyCheck, IconX } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/** Choosing several records or notes on a page. `picked` is empty until it starts. */
export type Picking = { picked?: string[]; onPick: (id: string, range: boolean) => void };

/** Everything on the page that can be chosen, from top to bottom. */
const onPage = () => [...document.querySelectorAll<HTMLElement>("main [data-pick]")].map((e) => e.dataset.pick!);

export function usePicking() {
  const [picked, setPicked] = useState<string[]>();
  const last = useRef<string>(undefined);
  const stop = useCallback(() => setPicked(undefined), []);
  return {
    picked,
    start: () => { last.current = undefined; setPicked([]); },
    stop,
    all: () => setPicked((now) => { const all = onPage(); return all.every((id) => now?.includes(id)) ? [] : all; }),
    /** With `range` takes everything between this one and the one before it. */
    pick(id: string, range: boolean) {
      const all = onPage(), from = range && last.current ? all.indexOf(last.current) : -1, to = all.indexOf(id);
      last.current = id;
      setPicked((now = []) => (from >= 0 ? [...new Set([...now, ...all.slice(Math.min(from, to), Math.max(from, to) + 1)])] : now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));
    },
  };
}
/** A click that starts choosing or goes on with it. */
export const isPick = (e: React.MouseEvent, picked?: string[]) => !!picked || e.metaKey || e.ctrlKey;

export function PickMark({ on }: { on: boolean }) {
  return <span className="grid size-11 shrink-0 place-items-center">{on ? <IconCircleCheckFilled aria-hidden size={23} className="text-tone" /> : <IconCircle aria-hidden size={23} stroke={1.6} className="text-muted-foreground" />}</span>;
}

export function PickButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return <Button variant="ghost" size="icon" onClick={onClick} aria-label="Выбрать несколько" title="Выбрать несколько" className={"size-11 shrink-0 rounded-full text-muted-foreground " + (className ?? "")}><IconCopyCheck className="size-[22px]" /></Button>;
}

/** What to do with the chosen ones. */
export function PickBar({ picked, titleOf, onAll, onDone }: { picked: string[]; titleOf: (id: string) => string | undefined; onAll: () => void; onDone: () => void }) {
  const chosen = picked.filter((id) => titleOf(id));
  const list = () => {
    const order = onPage(), at = (id: string) => (order.indexOf(id) + 1 || Infinity);
    return chosen.toSorted((a, b) => at(a) - at(b) || 0).map((id) => "- " + titleOf(id)).join("\n");
  };
  const done = () => {
    toast(`Скопировано: ${chosen.length}`, { duration: 2500 });
    onDone();
  };
  async function copy() {
    try {
      await navigator.clipboard.writeText(list());
      done();
    } catch {
      // Without https there is only the old way, it is answered by the listener below.
      if (!document.execCommand("copy")) toast.error("Не удалось скопировать");
    }
  }
  useEffect(() => {
    const onCopy = (e: ClipboardEvent) => {
      if (!chosen.length || getSelection()?.toString() || (e.target as HTMLElement).closest?.("input, textarea")) return;
      e.preventDefault();
      e.clipboardData?.setData("text/plain", list());
      done();
    };
    document.addEventListener("copy", onCopy);
    return () => document.removeEventListener("copy", onCopy);
  });
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-30 flex justify-center px-3 min-[820px]:left-(--sidebar-width)">
      <motion.div role="toolbar" aria-label="Выбранное" initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="pointer-events-auto flex items-center gap-1 rounded-2xl bg-card p-1.5 shadow-[0_0_0_1px_var(--border),0_10px_32px_#00000033]">
        <Button variant="ghost" size="icon" aria-label="Отмена" title="Отмена" onClick={onDone} className="size-11 text-muted-foreground"><IconX className="size-5" /></Button>
        <span role="status" className="min-w-26 px-1 text-[15px]">Выбрано: {chosen.length}</span>
        <Button variant="ghost" onClick={onAll} className="h-11 px-3 text-[15px] font-normal text-tone hover:text-tone">Все</Button>
        <Button disabled={!chosen.length} onClick={copy} className="h-11 px-4 text-[15px] font-semibold"><IconCopy className="size-5" /> Копировать</Button>
      </motion.div>
    </div>
  );
}
