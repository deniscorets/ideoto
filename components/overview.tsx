import { useContext, useRef, useState, useSyncExternalStore } from "react";
import { IconArrowUp, IconNote, IconPlus } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { count, doneThisWeek, memoTitle, progress, when, type Entry, type Memo, type Project, type Status } from "@/lib/data";
import { plus, withDue } from "@/lib/due";
import { Due, Today } from "./due";
import { ProjectObject, toneOf } from "./project-look";
import { Tagged } from "./tags";
import { cn } from "@/lib/utils";

const never = () => () => {};
const place = "idea-project";
const most = { soon: 6, doing: 8, fix: 5, next: 5 };

/** The first page: a line for a new idea, a shelf with the projects, what must be finished soon, what is going on in all of them, and the latest notes. */
export function Overview({ projects, entries, memos, idea, onIdea, onSave, onOpen, onMemo, onDone }: {
  projects: Project[]; entries: Entry[]; memos: Memo[]; idea: string; onIdea: (text: string) => void; onSave: (projectId: string, title: string) => void;
  /** Opens a project or one of the lists, and a record in it. */
  onOpen: (page: string, entryId?: string) => void; onMemo: (id: string) => void; onDone: (e: Entry) => void;
}) {
  const of = (status: Status) => entries.filter((e) => e.status === status), doing = of("doing"), fixes = of("fix"), planned = of("planned"), week = doneThisWeek(entries);
  const today = useContext(Today), due = withDue(entries), soon = due.filter((e) => e.due! <= plus(today, 1)).slice(0, most.soon);
  // What is under "Скоро" is not repeated below.
  const rest = (list: Entry[]) => list.filter((e) => !soon.includes(e)), doingRest = rest(doing), fixesRest = rest(fixes);
  // One from every project, otherwise the project planned last would take all the places.
  const next = projects.flatMap((p) => rest(planned).find((e) => e.projectId === p.id) ?? []).slice(0, most.next);
  const rows = { projects, onOpen, onDone };
  return (
    <>
      <h2 className="text-[30px] font-bold leading-tight tracking-tight">Обзор</h2>
      <p className="mt-1 text-[17px] text-muted-foreground">{[doing.length ? `В работе ${doing.length}` : "Сейчас ничего не в работе", !!fixes.length && `правок ${fixes.length}`, !!week && `за неделю готово ${week}`].filter(Boolean).join(", ")}</p>
      <Capture projects={projects} text={idea} onText={onIdea} onSave={onSave} />
      {/* A full row takes the whole width, a few projects stay together. */}
      <ul aria-label="Проекты" style={{ maxWidth: projects.length * 190 }} className="mt-7 grid grid-cols-[repeat(auto-fill,minmax(100px,1fr))] gap-x-1 gap-y-5 min-[820px]:grid-cols-[repeat(auto-fit,minmax(140px,1fr))] min-[820px]:gap-x-2">
        {projects.map((p) => <li key={p.id}><Shelved project={p} entries={entries.filter((e) => e.projectId === p.id)} onOpen={() => onOpen(p.id)} /></li>)}
      </ul>
      {!!soon.length && (
        <div className="mt-9">
          <Section title="Скоро" count={due.length} shown={soon.length} onAll={() => onOpen("due")}><Records wide entries={soon} {...rows} /></Section>
        </div>
      )}
      <div className="mt-9 grid grid-cols-[repeat(auto-fit,minmax(min(100%,320px),1fr))] items-start gap-x-10 gap-y-9">
        <div className="grid gap-9">
          <Section title="В работе" count={doing.length} shown={doingRest.length} onAll={() => onOpen("now")}>
            {doingRest.length ? <Records entries={doingRest.slice(0, most.doing)} {...rows} /> : <p className="py-2.5 text-[17px] leading-6 text-muted-foreground">{doing.length ? "Всё, что в работе, уже выше" : "Сейчас ничего не в работе"}</p>}
            <More n={doingRest.length - most.doing} onClick={() => onOpen("now")} />
          </Section>
          {!!fixesRest.length && (
            <Section title="Правки" count={fixes.length} shown={fixesRest.length} onAll={() => onOpen("fixes")}>
              <Records entries={fixesRest.slice(0, most.fix)} {...rows} />
              <More n={fixesRest.length - most.fix} onClick={() => onOpen("fixes")} />
            </Section>
          )}
        </div>
        {(!!next.length || !!memos.length) && (
          <div className="grid gap-9">
            {!!next.length && <Section title="Дальше" count={planned.length} onAll={() => onOpen("planned")}><Records entries={next} {...rows} /></Section>}
            {!!memos.length && <Notes memos={memos} onMemo={onMemo} onNotes={() => onOpen("notes")} />}
          </div>
        )}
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

function Shelved({ project: p, entries, onOpen }: { project: Project; entries: Entry[]; onOpen: () => void }) {
  const { done, all } = progress(entries), ideas = entries.filter((e) => e.status === "idea").length;
  return (
    <button onClick={onOpen} style={toneOf(p)} className="group flex w-full flex-col items-center rounded-[14px] px-1 py-2.5 text-center hover:bg-muted/60">
      <ProjectObject project={p} className="size-[72px] transition-transform group-active:scale-95 min-[820px]:size-[84px]" />
      <span className="mt-3 line-clamp-2 max-w-full text-[16px] font-semibold leading-5 [overflow-wrap:anywhere]">{p.name || "Новый проект"}</span>
      {!!all && <span aria-hidden className="mt-2 h-[5px] w-[72px] overflow-hidden rounded-full bg-primary/20"><span style={{ width: `${(done / all) * 100}%` }} className="block h-full rounded-full bg-primary" /></span>}
      <span className="mt-1.5 text-[14px] leading-5 text-muted-foreground">{all ? <><span className="sr-only">Готово </span>{done} из {all}</> : ideas ? count(ideas, "идея", "идеи", "идей") : "Пока пусто"}</span>
    </button>
  );
}

function Section({ title, count: n, shown = n, onAll, children }: { title: string; count: number; /** Fewer if some are shown elsewhere. */ shown?: number; onAll: () => void; children: React.ReactNode }) {
  return (
    <section aria-label={title}>
      <h3 className="mb-1 border-b border-border"><button onClick={onAll} className="flex min-h-11 w-full items-center text-left text-[17px]"><span className="flex-1 font-bold text-tone">{title}</span> <span className="text-[15px] text-muted-foreground">{shown < n ? "все " + n : n}</span></button></h3>
      {children}
    </section>
  );
}

const More = ({ n, onClick }: { n: number; onClick: () => void }) => n > 0 && <button onClick={onClick} className="min-h-11 w-full rounded-[10px] pl-8 text-left text-[15px] text-muted-foreground hover:bg-muted/60">Ещё {n}</button>;

function Records({ entries, projects, onOpen, onDone, wide }: { /** In two columns if there is room. */ wide?: boolean; entries: Entry[]; projects: Project[]; onOpen: (page: string, entryId?: string) => void; onDone: (e: Entry) => void }) {
  return (
    <ul className={cn("-mx-2", wide && "grid gap-x-10 min-[1100px]:grid-cols-2")}>
      {entries.map((e) => {
        const p = projects.find((x) => x.id === e.projectId);
        return (
          <li key={e.id} style={toneOf(p)} className="flex items-start rounded-[10px] hover:bg-muted/60">
            <Checkbox checked={false} aria-label={"Готово: " + e.title} onCheckedChange={() => onDone(e)} className="mx-2 my-2.5 size-5 rounded-[6px] border-[1.6px] after:-inset-x-2 dark:bg-transparent" />
            <button onClick={() => onOpen(e.projectId, e.id)} className="min-w-0 flex-1 break-words py-2 pl-1 pr-2 text-left">
              <span className="block text-[17px] leading-6"><Tagged text={e.title || "Без названия"} /></span>
              <span className="block truncate text-[14px] leading-5 text-tone">{p?.name || "Новый проект"}</span>
            </button>
            <Due entry={e} className="py-2 pr-2" />
          </li>
        );
      })}
    </ul>
  );
}

function Notes({ memos, onMemo, onNotes }: { memos: Memo[]; onMemo: (id: string) => void; onNotes: () => void }) {
  // The server does not know the time zone of the reader.
  const here = useSyncExternalStore(never, () => true, () => false);
  return (
    <Section title="Недавние заметки" count={memos.length} onAll={onNotes}>
      <ul className="-mx-2">
        {memos.slice(0, 3).map((m) => (
          <li key={m.id}>
            <button onClick={() => onMemo(m.id)} className="flex min-h-11 w-full items-center gap-2.5 rounded-[10px] px-2 text-left hover:bg-muted/60">
              <IconNote aria-hidden className="size-5 shrink-0 text-[#8a63d2]" />
              <span className="min-w-0 flex-1 truncate text-[17px]"><Tagged text={memoTitle(m).title} /></span>
              <span className="shrink-0 text-[14px] text-muted-foreground">{here && when(m.updated)}</span>
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}
