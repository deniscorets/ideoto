import { useRef, useState, useSyncExternalStore } from "react";
import { IconArrowRight, IconArrowUp, IconBulb, IconNote, IconPlus } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { count, doneThisWeek, memoTitle, progress, when, type Entry, type Memo, type Project } from "@/lib/data";
import { ProjectMark, toneOf } from "./project-look";
import { Tagged } from "./tags";

const never = () => () => {};
const place = "idea-project";
const most = 4;

/** The first page: a line for a new idea, every project with what is going on in it, and the latest notes. */
export function Overview({ projects, entries, memos, idea, onIdea, onSave, onOpen, onMemo, onNotes, onDone }: {
  projects: Project[]; entries: Entry[]; memos: Memo[]; idea: string; onIdea: (text: string) => void; onSave: (projectId: string, title: string) => void;
  onOpen: (projectId: string, entryId?: string) => void; onMemo: (id: string) => void; onNotes: () => void; onDone: (e: Entry) => void;
}) {
  const doing = entries.filter((e) => e.status === "doing"), week = doneThisWeek(entries);
  // Projects with something in work go first.
  const busy = new Set(doing.map((e) => e.projectId));
  const order = [...projects.filter((p) => busy.has(p.id)), ...projects.filter((p) => !busy.has(p.id))];
  return (
    <>
      <h2 className="text-[30px] font-bold leading-tight tracking-tight">Обзор</h2>
      <p className="mt-1 text-[17px] text-muted-foreground">{[doing.length ? `В работе ${doing.length}` : "Сейчас ничего не в работе", week && `за неделю готово ${week}`].filter(Boolean).join(", ")}</p>
      <Capture projects={projects} text={idea} onText={onIdea} onSave={onSave} />
      <div className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-5">
        {order.map((p) => <ProjectCard key={p.id} project={p} entries={entries.filter((e) => e.projectId === p.id)} onOpen={(id) => onOpen(p.id, id)} onDone={onDone} />)}
        {!!memos.length && <Notes memos={memos} onMemo={onMemo} onNotes={onNotes} />}
      </div>
    </>
  );
}

function Capture({ projects, text, onText, onSave }: { projects: Project[]; text: string; onText: (text: string) => void; onSave: (projectId: string, title: string) => void }) {
  const [chosen, setChosen] = useState<string>();
  const line = useRef<HTMLInputElement>(null);
  const last = useSyncExternalStore(never, () => localStorage.getItem(place), () => null);
  const target = projects.find((p) => p.id === chosen) ?? projects.find((p) => p.id === last) ?? projects[0], title = text.trim();
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (title) onSave(target.id, title); }} className="mt-6 flex h-12 items-center rounded-xl bg-secondary pl-3.5 pr-1 focus-within:ring-3 focus-within:ring-ring/50">
      <IconPlus aria-hidden className="size-5 shrink-0 text-tone" />
      <input ref={line} aria-label="Новая идея" placeholder="Записать идею" enterKeyHint="done" autoComplete="off" value={text} onChange={(e) => onText(e.target.value)} className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-[17px] outline-none placeholder:text-muted-foreground" />
      {title && <Button type="submit" size="icon" aria-label="Записать" className="order-last size-10 shrink-0 rounded-[10px]"><IconArrowUp className="size-5" /></Button>}
      <Select value={target.id} onValueChange={(id) => { setChosen(id); localStorage.setItem(place, id); }}>
        <SelectTrigger aria-label="Проект для идеи" className="h-10! min-w-0 max-w-[40%] shrink-0 border-transparent text-[15px] dark:bg-transparent"><SelectValue /></SelectTrigger>
        <SelectContent position="popper" align="end" onCloseAutoFocus={(e) => { e.preventDefault(); line.current?.focus(); }}>
          {projects.map((p) => <SelectItem key={p.id} value={p.id} className="min-h-10 px-2.5 text-[15px]">{p.name || "Новый проект"}</SelectItem>)}
        </SelectContent>
      </Select>
    </form>
  );
}

function ProjectCard({ project: p, entries, onOpen, onDone }: { project: Project; entries: Entry[]; onOpen: (id?: string) => void; onDone: (e: Entry) => void }) {
  const doing = entries.filter((e) => e.status === "doing"), planned = entries.filter((e) => e.status === "planned"), ideas = entries.filter((e) => e.status === "idea").length;
  const { done, all } = progress(entries), next = planned[0];
  return (
    <section aria-label={p.name || "Новый проект"} style={toneOf(p)} className="flex flex-col rounded-[14px] bg-card px-2 pb-2 pt-2.5 shadow-[0_0_0_1px_var(--border),0_3px_10px_#0000000d]">
      <button onClick={() => onOpen()} className="flex items-center gap-3 rounded-[10px] p-2 text-left hover:bg-muted/60">
        <ProjectMark project={p} part={all ? done / all : 0} size={44} />
        <span className="min-w-0 flex-1">
          <span role="heading" aria-level={3} className="block truncate text-[19px] font-bold leading-6 text-tone">{p.name || "Новый проект"}</span>
          <span className="block text-[14px] leading-5 text-muted-foreground">{all ? `Готово ${done} из ${all}` : ideas ? count(ideas, "идея", "идеи", "идей") : "Пока пусто"}</span>
        </span>
      </button>
      {doing.length ? (
        <ul>
          {doing.slice(0, most).map((e) => (
            <li key={e.id} className="flex items-start rounded-[10px] hover:bg-muted/60">
              <Checkbox checked={false} aria-label={"Готово: " + e.title} onCheckedChange={() => onDone(e)} className="mx-2.5 my-3 size-5 rounded-[6px] border-[1.6px] after:-inset-x-2.5 dark:bg-transparent" />
              <button onClick={() => onOpen(e.id)} className="min-h-11 min-w-0 flex-1 break-words py-2.5 pr-2 text-left text-[17px] leading-6"><Tagged text={e.title || "Без названия"} /></button>
            </li>
          ))}
          {doing.length > most && <li><button onClick={() => onOpen()} className="min-h-11 w-full rounded-[10px] pl-10 text-left text-[15px] text-muted-foreground hover:bg-muted/60">Ещё {doing.length - most} в работе</button></li>}
        </ul>
      ) : (!!all || !!ideas) && <p className="px-2.5 py-2.5 text-[17px] leading-6 text-muted-foreground">Сейчас ничего не в работе</p>}
      {next ? (
        <button onClick={() => onOpen(next.id)} className="mt-auto flex min-h-11 items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[15px] text-muted-foreground hover:bg-muted/60">
          <IconArrowRight aria-hidden className="size-[18px] shrink-0 text-tone" />
          <span className="min-w-0 flex-1 truncate">Дальше: {next.title || "Без названия"}</span>
          {planned.length > 1 && <span className="shrink-0">ещё {planned.length - 1}</span>}
        </button>
      ) : !!ideas && !!all && (
        <button onClick={() => onOpen()} className="mt-auto flex min-h-11 items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[15px] text-muted-foreground hover:bg-muted/60">
          <IconBulb aria-hidden className="size-[18px] shrink-0 text-tone" /> {count(ideas, "идея", "идеи", "идей")}
        </button>
      )}
    </section>
  );
}

function Notes({ memos, onMemo, onNotes }: { memos: Memo[]; onMemo: (id: string) => void; onNotes: () => void }) {
  // The server does not know the time zone of the reader.
  const here = useSyncExternalStore(never, () => true, () => false);
  return (
    <section aria-label="Недавние заметки" className="rounded-[14px] bg-sidebar px-2 pb-2 pt-2.5">
      <button onClick={onNotes} className="flex w-full items-center rounded-[10px] p-2 text-left hover:bg-muted">
        <span role="heading" aria-level={3} className="flex-1 text-[17px] font-bold text-tone">Недавние заметки</span>
        {memos.length > 3 && <span className="text-[15px] text-muted-foreground">все {memos.length}</span>}
      </button>
      <ul>
        {memos.slice(0, 3).map((m) => (
          <li key={m.id}>
            <button onClick={() => onMemo(m.id)} className="flex min-h-11 w-full items-center gap-2.5 rounded-[10px] px-2 text-left hover:bg-muted">
              <IconNote aria-hidden className="size-5 shrink-0 text-[#8a63d2]" />
              <span className="min-w-0 flex-1 truncate text-[17px]"><Tagged text={memoTitle(m).title} /></span>
              <span className="shrink-0 text-[14px] text-muted-foreground">{here && when(m.updated)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
