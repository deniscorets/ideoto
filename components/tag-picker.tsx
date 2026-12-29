"use client";

import { useState } from "react";
import { IconCheck, IconHash } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useTagTone } from "./tags";
import { toTag } from "@/lib/tags";
import { cn } from "@/lib/utils";

const item = "flex min-h-10 w-full items-center gap-2 rounded-md px-2.5 text-left text-[15px] hover:bg-accent focus-visible:bg-accent focus-visible:outline-none";

/** Adds and removes tags. `kept` are the ones written in comments: they can only be erased there. */
export function TagPicker({ all, own, kept = [], onAdd, onDrop, className }: { all: string[]; own: string[]; kept?: string[]; onAdd: (tag: string) => void; onDrop: (tag: string) => void; className?: string }) {
  const tone = useTagTone();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const tag = toTag(text), needle = tag ?? text.trim().toLowerCase();
  const list = [...new Set([...own, ...all])].filter((t) => t.includes(needle));
  const add = (t: string) => {
    if (!own.includes(t)) onAdd(t);
    setText("");
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={(on) => { setOpen(on); setText(""); }}>
      <PopoverTrigger asChild><Button variant="ghost" className={cn("h-10 gap-1 rounded-full px-3 text-[15px] font-normal text-muted-foreground min-[820px]:h-8 min-[820px]:text-[14px]", className)}><IconHash className="size-[18px]" /> Тег</Button></PopoverTrigger>
      {/* With a finger the keyboard would cover the list, so it waits for a tap on the field. */}
      <PopoverContent align="start" aria-label="Теги записи" className="w-64 gap-1 p-1.5" onOpenAutoFocus={(e) => { if (all.length && matchMedia("(pointer: coarse)").matches) e.preventDefault(); }}>
        <form onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); if (tag) add(tag); }}>
          <Input aria-label="Новый тег" placeholder={all.length ? "Найти или создать" : "Новый тег"} enterKeyHint="done" autoCapitalize="none" autoComplete="off" maxLength={40} value={text} onChange={(e) => setText(e.target.value)} className="h-10 text-[16px] md:text-[15px]" />
        </form>
        <ul className="max-h-60 overflow-y-auto">
          {tag && !list.includes(tag) && <li><button type="button" onClick={() => add(tag)} className={item}><span className="truncate">Создать <span {...tone(tag)} className="tag-ink">#{tag}</span></span></button></li>}
          {list.map((t) => (
            <li key={t}>
              <button type="button" aria-pressed={own.includes(t)} disabled={kept.includes(t)} onClick={() => (own.includes(t) ? onDrop(t) : add(t))} className={cn(item, "disabled:opacity-60")}>
                <span {...tone(t)} className="tag-ink min-w-0 flex-1 truncate">#{t}</span>
                {kept.includes(t) && <span className="text-[13px]">в комментарии</span>}
                {own.includes(t) && <IconCheck className="size-[18px] shrink-0 text-tone" />}
              </button>
            </li>
          ))}
        </ul>
        {!tag && !!text.trim() && !list.length && <p className="px-2.5 py-2 text-muted-foreground">Тег начинается с буквы</p>}
      </PopoverContent>
    </Popover>
  );
}
