"use client";

import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { IconCalendarEvent, IconChevronLeft, IconChevronRight, IconX } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Entry } from "@/lib/data";
import { dateOf, dayOf, dueName, isLate, plus, plusMonths, weeksOf } from "@/lib/due";
import { cn } from "@/lib/utils";

/** The present day where the reader is. */
export const Today = createContext("");
const everyMinute = (tell: () => void) => { const t = setInterval(tell, 60e3); addEventListener("focus", tell); return () => { clearInterval(t); removeEventListener("focus", tell); }; };
/** The server does not know the time zone of the reader, so the first picture is drawn with its own day. */
export const useToday = (server = "") => useSyncExternalStore(everyMinute, () => dayOf(new Date()), () => server);

/** The date of a record in a list. Finished ones do not show it. */
export function Due({ entry: e, className }: { entry: Entry; className?: string }) {
  const today = useContext(Today), late = isLate(e, today);
  if (!e.due || e.status === "done" || !today) return null;
  return (
    <span className={cn("flex shrink-0 items-center gap-1 whitespace-nowrap text-[15px] leading-6", late ? "font-semibold text-destructive" : "text-muted-foreground", className)}>
      <IconCalendarEvent aria-hidden size={17} /> <span className="sr-only">{late ? "Просрочено, срок" : "Срок"}: </span>{dueName(e.due, today)}
    </span>
  );
}

const line = "flex min-h-10 w-full items-center gap-2 rounded-md px-2.5 text-left text-[15px] hover:bg-accent focus-visible:bg-accent focus-visible:outline-none";
const weekdays = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];

export function DuePicker({ entry: e, onChange, className }: { entry: Entry; onChange: (due: string | null) => void; className?: string }) {
  const today = useContext(Today), late = isLate(e, today);
  const [open, setOpen] = useState(false);
  const put = (due: string | null) => { onChange(due); setOpen(false); };
  const short = (day: string) => dateOf(day).toLocaleDateString("ru", { weekday: "short" });
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" aria-label={e.due ? "Срок: " + dueName(e.due, today) : "Срок"} className={cn("h-10 gap-1 rounded-full px-3 text-[15px] font-normal text-muted-foreground min-[820px]:h-8 min-[820px]:text-[14px]", e.due && "bg-tone/12 font-semibold text-tone hover:bg-tone/20 hover:text-tone", late && "bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive", className)}>
          <IconCalendarEvent className="size-[18px]" /> {e.due ? dueName(e.due, today) : "Срок"}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={8} aria-label="Срок записи" className="max-h-(--radix-popover-content-available-height) w-[300px] gap-0 overflow-y-auto p-1.5">
        {([["Сегодня", today, short(today)], ["Завтра", plus(today, 1), short(plus(today, 1))], ["Через неделю", plus(today, 7), dateOf(plus(today, 7)).toLocaleDateString("ru", { day: "numeric", month: "short" })]] as const).map(([name, day, note]) => (
          <button key={name} type="button" aria-pressed={e.due === day} onClick={() => put(day)} className={line}><span className="flex-1">{name}</span><span className="text-[14px] text-muted-foreground">{note}</span></button>
        ))}
        {e.due && <button type="button" onClick={() => put(null)} className={cn(line, "text-destructive")}><IconX className="size-[18px]" /> Убрать срок</button>}
        <hr className="my-1.5 border-border" />
        <Calendar value={e.due} today={today} onPick={put} />
      </PopoverContent>
    </Popover>
  );
}

function Calendar({ value, today, onPick }: { value: string | null; today: string; onPick: (day: string) => void }) {
  // The day the arrow keys stand on; its month is the one shown.
  const [at, setAt] = useState(value ?? today);
  const byKeys = useRef(false), chosen = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (byKeys.current) chosen.current?.focus(); byKeys.current = false; }, [at]);
  const title = dateOf(at).toLocaleDateString("ru", { month: "long", year: "numeric" }).replace(" г.", "");
  const keys = (e: KeyboardEvent) => {
    const next = { ArrowLeft: () => plus(at, -1), ArrowRight: () => plus(at, 1), ArrowUp: () => plus(at, -7), ArrowDown: () => plus(at, 7), PageUp: () => plusMonths(at, -1), PageDown: () => plusMonths(at, 1) }[e.key];
    if (!next) return;
    e.preventDefault();
    byKeys.current = true;
    setAt(next());
  };
  return (
    <div>
      <div className="flex items-center pl-2.5">
        <span aria-live="polite" className="flex-1 text-[15px] font-semibold first-letter:uppercase">{title}</span>
        <Button variant="ghost" size="icon" aria-label="Предыдущий месяц" onClick={() => setAt(plusMonths(at, -1))} className="size-10 text-muted-foreground"><IconChevronLeft className="size-5" /></Button>
        <Button variant="ghost" size="icon" aria-label="Следующий месяц" onClick={() => setAt(plusMonths(at, 1))} className="size-10 text-muted-foreground"><IconChevronRight className="size-5" /></Button>
      </div>
      <table onKeyDown={keys} className="w-full table-fixed border-collapse">
        <thead><tr>{weekdays.map((d) => <th key={d} scope="col" className="h-7 text-[13px] font-normal text-muted-foreground">{d}</th>)}</tr></thead>
        <tbody>
          {weeksOf(at).map((week) => (
            <tr key={week[0]}>
              {week.map((day) => (
                <td key={day} className="p-px">
                  <button type="button" ref={day === at ? chosen : undefined} tabIndex={day === at ? 0 : -1} aria-pressed={day === value} aria-current={day === today ? "date" : undefined} aria-label={dateOf(day).toLocaleDateString("ru", { day: "numeric", month: "long", weekday: "long" })} onClick={() => onPick(day)}
                    className={cn("grid h-9 w-full place-items-center rounded-[9px] text-[15px] outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring", (day < today || day.slice(0, 7) !== at.slice(0, 7)) && "text-muted-foreground", day === today && "font-bold ring-[1.5px] ring-tone ring-inset", day === value && "bg-primary font-semibold text-primary-foreground hover:bg-primary")}>
                    {Number(day.slice(8))}
                  </button>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
