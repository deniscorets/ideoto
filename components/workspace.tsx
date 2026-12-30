"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, MotionConfig, motion, Reorder, useDragControls } from "motion/react";
import { IconArchive, IconArrowUp, IconBulb, IconCalendarEvent, IconChevronDown, IconChevronLeft, IconCircleCheck, IconListCheck, IconMessageCircle, IconNote, IconFilePlus, IconHash, IconLayoutDashboard, IconPalette, IconPhoto, IconPlus, IconSearch, IconSettings, IconStarFilled, IconTool, IconTrash, type Icon as TablerIcon } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { count, journal, memoTitle, progress, statuses, statusNames, type Entry, type Memo, type Note, type Project, type Status, type User, type Workspace as Data } from "@/lib/data";
import { dueGroups, isLate, withDue } from "@/lib/due";
import { holdKeyboard } from "@/lib/keyboard";
import { uploadPicture } from "@/lib/image";
import { byRank, place, topRank } from "@/lib/order";
import { flushOnHide, refresh, save } from "@/lib/sync";
import { countTags, dropTag, giveTones, looseTags, splitTags, tagsOf, writtenTags } from "@/lib/tags";
import { cn } from "@/lib/utils";
import { Due, DuePicker, Today, useToday } from "./due";
import { Logo } from "./logo";
import { MemoPage, MemoRows } from "./memos";
import { NoteRow } from "./note-row";
import { Overview } from "./overview";
import { isPick, PickBar, PickButton, PickMark, usePicking, type Picking } from "./picking";
import { PictureButton, Pictures, picturesIn, type Upload } from "./pictures";
import { LookEditor, ProjectMark, toneOf } from "./project-look";
import { SectionSelect, SectionTitle, sectionsOf } from "./sections";
import { SettingsPage, type ServerLink } from "./settings";
import { TagPicker } from "./tag-picker";
import { TagButtons, Tagged, TagTones, useTagTone } from "./tags";
import { useLift } from "./use-lift";
import { UserAvatar } from "./user-avatar";

// Text that is edited in place, without a field around it.
const plain = "min-h-0 resize-none rounded-none border-0 p-0 focus-visible:ring-0 dark:bg-transparent";
const spring = { type: "spring", bounce: 0.1, duration: 0.42 } as const;

type ListId = "now" | "fixes" | "planned" | "ideas" | "someday" | "done";
const lists: Record<ListId, { name: string; status: Status; icon: TablerIcon; color: string; empty: string; hint: string }> = {
  now: { name: "В работе", status: "doing", icon: IconStarFilled, color: "text-[#f5b400]", empty: "Сейчас ничего не в работе", hint: "Поставьте записи статус «В работе», и она появится здесь." },
  fixes: { name: "Правки", status: "fix", icon: IconTool, color: "text-[#d6488a]", empty: "Правок нет", hint: "Сюда попадает то, что уже есть, но требует изменений. Поставьте записи статус «Правки», а когда исправите, отметьте её галочкой." },
  planned: { name: "В планах", status: "planned", icon: IconListCheck, color: "text-[#2a8fd8]", empty: "Планов пока нет", hint: "Поставьте записи статус «В планах», и она появится здесь." },
  ideas: { name: "Идеи", status: "idea", icon: IconBulb, color: "text-[#e5644e]", empty: "Идей пока нет", hint: "Нажмите на плюс внизу и запишите первую." },
  someday: { name: "Когда-нибудь", status: "someday", icon: IconArchive, color: "text-[#a9824a]", empty: "Ничего не отложено", hint: "Откладывайте сюда то, до чего руки дойдут нескоро: выберите «Когда-нибудь» среди статусов записи." },
  done: { name: "Готово", status: "done", icon: IconCircleCheck, color: "text-[#2ea66a]", empty: "Готовых записей пока нет", hint: "Здесь соберётся всё, что вы отметите галочкой." },
};
const isList = (v: string): v is ListId => v in lists;

const wideQuery = "(min-width: 820px)";
function useWide() {
  return useSyncExternalStore(
    (done) => {
      const m = matchMedia(wideQuery);
      m.addEventListener("change", done);
      return () => m.removeEventListener("change", done);
    },
    () => matchMedia(wideQuery).matches,
    () => true,
  );
}

export function Workspace({ me: signedIn, initial, server, today: serverDay }: { me: User; initial: Data; server?: ServerLink; /** On the server, for the first picture. */ today?: string }) {
  const wide = useWide();
  const [projects, setProjects] = useState(initial.projects);
  const [entries, setEntries] = useState(() => whole(initial.entries));
  const [memos, setMemos] = useState(initial.memos);
  const [tones, setTones] = useState(initial.tones);
  const [dated, setDated] = useState(!!initial.dated);
  const today = useToday(serverDay);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [view, setView] = useState<string>();
  const [openId, setOpenId] = useState<string>();
  const [query, setQuery] = useState("");
  const [idea, setIdea] = useState("");
  const [me, setMe] = useState(signedIn);
  const mac = useSyncExternalStore(() => () => {}, () => /Mac|iPhone|iPad/.test(navigator.platform), () => true);
  const search = useRef<HTMLInputElement>(null);
  const picking = usePicking(), { picked, stop: stopPicking } = picking;

  // On a phone the sections are a page of their own, "menu". Beside a wide page they are always in sight.
  const shown = view === "menu" ? (wide ? "home" : undefined) : (view ?? "home");
  const project = projects.find((p) => p.id === shown);
  const memo = shown?.startsWith("memo:") ? memos.find((m) => "memo:" + m.id === shown) : undefined;
  // An empty note is not saved and not listed.
  const tag = shown?.startsWith("tag:") ? shown.slice(4) : undefined;
  const written = memos.filter((m) => m.text.trim()).sort((a, b) => b.updated.localeCompare(a.updated));
  const phonePage = useRef<HTMLElement>(null);
  useEffect(() => { phonePage.current?.scrollTo(0, 0); }, [shown]);

  useEffect(() => {
    // After a reload the overview is open again, whatever this step of the history showed before.
    if (history.state?.view) history.replaceState({ ...history.state, view: undefined }, "");
    const back = (e: PopStateEvent) => {
      setOpenId(undefined);
      stopPicking();
      setView(e.state?.view);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) {
        setOpenId(undefined);
        stopPicking();
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        search.current?.focus();
      }
    };
    addEventListener("popstate", back);
    addEventListener("keydown", key);
    return () => {
      removeEventListener("popstate", back);
      removeEventListener("keydown", key);
    };
  }, [stopPicking]);
  // A picture dropped past a record must not open in place of the page.
  useEffect(() => {
    const stay = (e: DragEvent) => {
      if (e.defaultPrevented || !e.dataTransfer?.types.includes("Files")) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "none";
    };
    addEventListener("dragover", stay);
    addEventListener("drop", stay);
    return () => {
      removeEventListener("dragover", stay);
      removeEventListener("drop", stay);
    };
  }, []);
  // Changes made on other devices appear by themselves. This is safe while something is being edited:
  // the answer is used only if every local change has already been saved.
  useEffect(() => {
    const look = async () => {
      if (document.visibilityState === "hidden") return;
      const data = await refresh(true);
      if (!data) return;
      setProjects(data.projects);
      setEntries((all) => [...all.filter((e) => isBlank(e) && !data.entries.some((d) => d.id === e.id)), ...whole(data.entries)]);
      setTones(data.tones);
      setDated(!!data.dated);
      setMemos((all) => withBlank(all, data.memos));
    };
    const turn = () => (document.visibilityState === "hidden" ? flushOnHide() : look());
    document.addEventListener("visibilitychange", turn);
    addEventListener("focus", look);
    addEventListener("online", look);
    // Also right after opening: the last edit of the previous page may have been saved a moment after this one was read.
    const first = setTimeout(look, 400), timer = setInterval(look, 5000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", turn);
      removeEventListener("focus", look);
      removeEventListener("online", look);
    };
  }, []);

  // An untitled record is dropped as soon as attention moves elsewhere.
  function open(id?: string) {
    const blank = entries.filter((e) => e.id !== id && isBlank(e) && !uploads.some((u) => u.entryId === e.id));
    if (blank.length) {
      setEntries((all) => all.filter((e) => !blank.some((b) => b.id === e.id)));
      save(...blank.map((e) => ({ op: "remove", kind: "entry", id: e.id, removed: true }) as const));
    }
    setOpenId(id);
  }
  function go(next: string, entry?: string) {
    if (next !== view) history.pushState({ view: next }, "");
    setView(next);
    picking.stop();
    open(entry);
    setQuery("");
  }
  function show(data: Data) {
    setProjects(data.projects);
    setEntries(whole(data.entries));
    setTones(data.tones);
      setDated(!!data.dated);
    setMemos((all) => withBlank(all, data.memos));
  }
  function add(at?: { section: string; status: Status }) {
    const target = project ?? projects[0];
    if (!target) return addProject();
    const id = crypto.randomUUID();
    setEntries((all) => [{ id, projectId: target.id, status: at?.status ?? (shown && isList(shown) ? lists[shown].status : shown === "due" ? "planned" : "idea"), section: at?.section ?? "", title: "", text: "", tags: [], rank: topRank(all), made: new Date().toISOString(), done: null, due: shown === "due" ? today : null, notes: [], images: [] }, ...all]);
    setOpenId(id);
  }
  function saveIdea(projectId: string, title: string) {
    const value = { id: crypto.randomUUID(), projectId, status: "idea" as const, section: "", title, text: "", tags: [], rank: topRank(entries), due: null };
    setEntries((all) => [{ ...value, made: new Date().toISOString(), done: null, notes: [], images: [] }, ...all]);
    save({ op: "entry", value });
    setIdea("");
    toast(`Идея записана: ${projects.find((p) => p.id === projectId)?.name || "Новый проект"}`, { action: { label: "Открыть", onClick: () => go(projectId, value.id) } });
  }
  function finish(entry: Entry) {
    rowProps.onChange({ ...entry, status: "done" });
    toast("Готово: " + entry.title, { action: { label: "Вернуть", onClick: () => rowProps.onChange(entry) } });
  }
  function addMemo() {
    holdKeyboard();
    const id = crypto.randomUUID();
    setMemos((all) => [{ id, projectId: project?.id ?? null, format: written[0]?.format ?? "markdown", text: "", tags: [], updated: new Date().toISOString() }, ...all]);
    go("memo:" + id);
  }
  function putMemo(next: Memo) {
    const before = memos.find((m) => m.id === next.id), blank = !next.text.trim(), { updated, ...value } = next;
    setMemos((all) => all.map((m) => (m.id === next.id ? { ...next, updated: before?.text === next.text ? updated : new Date().toISOString() } : m)));
    if (!blank) save({ op: "memo", value });
    // Clearing a note removes it, typing again brings it back.
    if (blank !== !before?.text.trim()) save({ op: "remove", kind: "memo", id: next.id, removed: blank });
  }
  function leaveMemo(m: Memo) {
    if (wide) go(m.projectId ?? "notes");
    else history.back();
  }
  function removeMemo(m: Memo) {
    setMemos((all) => all.filter((x) => x.id !== m.id));
    leaveMemo(m);
    if (!m.text.trim()) return;
    save({ op: "remove", kind: "memo", id: m.id, removed: true });
    toast("Заметка удалена", { action: { label: "Вернуть", onClick: () => {
      setMemos((all) => [m, ...all]);
      save({ op: "remove", kind: "memo", id: m.id, removed: false });
    } } });
  }
  function putProject(next: Project) {
    setProjects((all) => (all.some((p) => p.id === next.id) ? all.map((p) => (p.id === next.id ? next : p)) : [...all, next]));
    save({ op: "project", value: next });
  }
  function addProject() {
    const id = crypto.randomUUID();
    putProject({ id, name: "", about: "", icon: "box", color: "blue" });
    go(id);
  }
  function removeProject(p: Project) {
    const at = projects.indexOf(p);
    const own = entries.filter((e) => e.projectId === p.id);
    const ownMemos = memos.filter((m) => m.projectId === p.id);
    setMemos((all) => all.filter((m) => m.projectId !== p.id));
    setProjects((all) => all.filter((x) => x.id !== p.id));
    setEntries((all) => all.filter((e) => e.projectId !== p.id));
    save({ op: "remove", kind: "project", id: p.id, removed: true });
    if (wide) setView("home");
    else history.back();
    toast("Проект удалён", { action: { label: "Вернуть", onClick: () => {
      setProjects((all) => all.toSpliced(at, 0, p));
      setEntries((all) => byRank([...own, ...all]));
      setMemos((all) => [...ownMemos, ...all]);
      save({ op: "remove", kind: "project", id: p.id, removed: false });
    } } });
  }
  const tags = countTags([...entries, ...written]), allTags = tags.map(([t]) => t), allTones = giveTones(tones ?? {}, allTags);
  const pickProps = {
    picked,
    onPick: (id: string, range: boolean) => { open(); picking.pick(id, range); },
    onPicking: () => { if (picked) return picking.stop(); open(); picking.start(); },
  };
  const titleOf = (id: string) => {
    const e = entries.find((x) => x.id === id), m = e ? undefined : memos.find((x) => x.id === id);
    return e ? e.title.trim() || "Без названия" : m && memoTitle(m).title;
  };
  const rowProps = {
    ...pickProps,
    allTags,
    openId, projects, onOpen: open, onAdd: add,
    onPlace: (list: string[], id: string) => {
      const moved = new Map(place(entries, list, id).map((e) => [e.id, e]));
      setEntries(byRank(entries.map((e) => moved.get(e.id) ?? e)));
      save(...[...moved.values()].map(bare).map((e) => ({ op: "entry", value: e }) as const));
    },
    modern: !!tones, dated, uploads,
    onPictures: async (entry: Entry, files: File[]) => {
      // Something just started is not on the server yet.
      if (isBlank(entry)) save({ op: "entry", value: bare(entry) });
      const list = files.map((file) => ({ file, id: crypto.randomUUID(), entryId: entry.id, url: URL.createObjectURL(file) }));
      setUploads((all) => [...all, ...list]);
      // One after another, so that they keep their order.
      for (const u of list) {
        try {
          const id = await uploadPicture(u.file);
          setEntries((all) => all.map((e) => (e.id === entry.id ? { ...e, images: [...e.images, id] } : e)));
          save({ op: "image", entryId: entry.id, id, removed: false });
        } catch (e) {
          toast.error((e as Error).message);
        }
        setUploads((all) => all.filter((x) => x.id !== u.id));
        URL.revokeObjectURL(u.url);
      }
    },
    onPictureDelete: (entry: Entry, id: string) => {
      const put = (images: (now: string[]) => string[], removed: boolean) => {
        setEntries((all) => all.map((e) => (e.id === entry.id ? { ...e, images: images(e.images) } : e)));
        save({ op: "image", entryId: entry.id, id, removed });
      };
      put((now) => now.filter((x) => x !== id), true);
      toast("Изображение удалено", { action: { label: "Вернуть", onClick: () => put((now) => now.toSpliced(entry.images.indexOf(id), 0, id), false) } });
    },
    onNoteChange: (entry: Entry, note: Note) => {
      setEntries((all) => all.map((e) => (e.id === entry.id ? { ...e, notes: e.notes.map((n) => (n.id === note.id ? note : n)) } : e)));
      save({ op: "note", entryId: entry.id, id: note.id, text: note.text });
    },
    onNoteDelete: (entry: Entry, note: Note) => {
      const put = (change: (notes: Note[]) => Note[], removed: boolean) => {
        setEntries((all) => all.map((e) => (e.id === entry.id ? { ...e, notes: change(e.notes) } : e)));
        save({ op: "remove", kind: "note", id: note.id, removed });
      };
      put((notes) => notes.filter((n) => n.id !== note.id), true);
      toast("Комментарий удалён", { action: { label: "Вернуть", onClick: () => put((notes) => [...notes, note].sort((a, b) => a.at.localeCompare(b.at)), false) } });
    },
    sections: (projectId: string) => sectionsOf(entries.filter((e) => e.projectId === projectId)),
    onRename: (projectId: string, from: string, to: string) => {
      const next = entries.map((e) => (e.projectId === projectId && e.section === from ? { ...e, section: to } : e));
      setEntries(next);
      save(...next.filter((e, i) => e !== entries[i]).map(bare).map((e) => ({ op: "entry", value: e }) as const));
    },
    onTag: (tag: string) => go("tag:" + tag),
    onChange: ({ notes, ...value }: Entry) => {
      // The server keeps the same rule.
      const done = (before: Entry) => (value.status !== "done" ? null : before.status === "done" ? before.done : new Date().toISOString());
      setEntries((all) => all.map((e) => (e.id === value.id ? { ...value, done: done(e), notes, images: e.images } : e)));
      save({ op: "entry", value });
    },
    onNote: ({ notes, ...value }: Entry, text: string) => {
      const note = { id: crypto.randomUUID(), text, at: new Date().toISOString() };
      setEntries((all) => all.map((e) => (e.id === value.id ? { ...e, notes: [...notes, note] } : e)));
      save({ op: "entry", value }, { op: "note", entryId: value.id, id: note.id, text });
    },
    onDelete: (entry: Entry) => {
      setEntries((all) => all.filter((e) => e.id !== entry.id));
      setOpenId(undefined);
      const at = entries.indexOf(entry);
      save({ op: "remove", kind: "entry", id: entry.id, removed: true });
      toast("Запись удалена", { action: { label: "Вернуть", onClick: () => {
        setEntries((all) => all.toSpliced(at, 0, entry));
        save({ op: "remove", kind: "entry", id: entry.id, removed: false });
      } } });
    },
  };

  // A record can leave the current list while open, for example after a status change.
  const openHere = entries.some((e) => e.id === openId && (shown === "due" || (project ? e.projectId === project.id : shown && isList(shown) && e.status === lists[shown].status)));

  // To be finished today or earlier.
  const pressing = withDue(entries).filter((e) => e.due! <= today);

  const needle = query.trim().toLowerCase();
  const hits = needle
    ? [
        ...projects.filter((p) => (p.name + " " + p.about).toLowerCase().includes(needle)).map((p) => ({ id: p.id, title: p.name, note: "Проект", go: () => go(p.id) })),
        ...entries.filter((e) => [e.title, e.text, e.section, ...e.tags.map((t) => "#" + t)].join(" ").toLowerCase().includes(needle)).map((e) => ({ id: e.id, title: e.title, note: projects.find((p) => p.id === e.projectId)?.name, go: () => go(e.projectId, e.id) })),
        ...written.filter((m) => [m.text, ...m.tags.map((t) => "#" + t)].join(" ").toLowerCase().includes(needle)).map((m) => ({ id: m.id, title: memoTitle(m).title, note: ["Заметка", projects.find((p) => p.id === m.projectId)?.name].filter(Boolean).join(", "), go: () => go("memo:" + m.id) })),
      ]
    : [];

  // What the plus button makes here: records or notes.
  const records = !!project || shown === "due" || (!!shown && isList(shown));
  const page = shown && (
    <div className="min-h-full" style={toneOf(project ?? projects.find((p) => p.id === memo?.projectId))} onClick={(e) => {
      const target = e.target as HTMLElement;
      // The project menu is rendered outside this element, but React still passes its clicks here.
      if (shown !== "home" && e.currentTarget.contains(target) && !target.closest("[data-card]")) open();
    }}>
      <div className={cn("mx-auto px-5 pb-36 pt-[max(1rem,env(safe-area-inset-top))] md:px-10 md:pt-14", shown === "home" ? "max-w-[980px]" : "max-w-[720px]")}>
        {(!wide || shown === "home") && (
          <Button variant="outline" size="icon" aria-label={shown === "home" ? "К разделам" : "Назад"} onClick={() => (shown === "home" ? go("menu") : history.back())} className="min-[820px]:hidden relative z-10 mb-5 size-11 rounded-full bg-card shadow-md dark:border-border dark:bg-card"><IconChevronLeft className="-ml-0.5 size-6" /></Button>
        )}
        {shown === "home" ? (projects.length ? (
          <Overview projects={projects} entries={entries} memos={written} idea={idea} onIdea={setIdea} onSave={saveIdea} onOpen={go} onMemo={(id) => go("memo:" + id)} onDone={finish} />
        ) : (
          <>
            <h2 className="text-[30px] font-bold leading-tight tracking-tight">Обзор</h2>
            <Nothing icon={IconBulb} title="Начните с проекта">Дайте ему имя, а идеи и фичи живут внутри.</Nothing>
            <div className="flex justify-center"><Button onClick={addProject} className="h-11 px-4 text-[15px] font-semibold">Создать проект</Button></div>
          </>
        )) : project ? (
          <ProjectPage key={project.id} project={project} entries={entries.filter((e) => e.projectId === project.id)} onProject={putProject} onRemove={removeProject} rows={rowProps} memos={written.filter((m) => m.projectId === project.id)} onMemo={(id) => go("memo:" + id)} onAddMemo={addMemo} />
        ) : memo ? (
          <MemoPage key={memo.id} memo={memo} projects={projects} wide={wide} onBack={() => leaveMemo(memo)} onChange={putMemo} onDelete={() => removeMemo(memo)} onTag={rowProps.onTag} allTags={allTags} />
        ) : tag ? (
          <TagPage key={shown} tag={tag} entries={entries} memos={written} onMemo={(id) => go("memo:" + id)} rows={rowProps} />
        ) : shown === "notes" || shown.startsWith("memo:") ? (
          <>
            <h2 className="mb-7 flex items-center gap-3 text-[30px] font-bold tracking-tight"><IconNote size={31} className="text-[#8a63d2]" /> <span className="flex-1">Заметки</span>{!!written.length && <PickButton onClick={pickProps.onPicking} />}</h2>
            <MemoRows {...pickProps} memos={written} projects={projects} onOpen={(id) => go("memo:" + id)} />
            {!written.length && <Nothing icon={IconNote} title="Заметок пока нет">Нажмите на плюс внизу и запишите первую.</Nothing>}
          </>
        ) : shown === "due" ? (
          <DuePage entries={entries} today={today} rows={rowProps} />
        ) : shown === "settings" ? (
          <SettingsPage me={me} onMe={setMe} onData={show} server={server} />
        ) : isList(shown) ? (
          <ListPage key={shown} id={shown} entries={entries} rows={rowProps} />
        ) : null}
      </div>
    </div>
  );

  return (
    <Today value={today}>
    <TagTones value={allTones}>
    <MotionConfig reducedMotion="user" transition={spring}>
      <SidebarProvider style={{ "--sidebar-width": "290px" } as React.CSSProperties} className="group/app h-dvh min-h-0 overflow-hidden bg-background">
        <Sidebar collapsible="none" role="navigation" aria-label="Разделы" className="w-full shrink-0 bg-background min-[820px]:w-(--sidebar-width) min-[820px]:bg-sidebar">
          <SidebarHeader className="gap-3 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] min-[820px]:px-3">
            <h1 className="flex items-center gap-3 px-1 pt-1 text-[28px] font-bold tracking-tight min-[820px]:gap-2.5 min-[820px]:text-lg"><Logo className="size-10 rounded-[10px] min-[820px]:size-7 min-[820px]:rounded-[7px]" /> Ideoto</h1>
            <InputGroup className="h-11 border-transparent bg-secondary min-[820px]:h-9 dark:bg-secondary">
              <InputGroupAddon><IconSearch className="size-[18px]" /></InputGroupAddon>
              <InputGroupInput ref={search} type="search" aria-label="Поиск" placeholder="Поиск" value={query} onChange={(e) => setQuery(e.target.value)} className="text-[17px] md:text-[17px] min-[820px]:text-[15px]" />
              <InputGroupAddon align="inline-end" className="hidden font-normal min-[820px]:flex">{mac ? "⌘K" : "Ctrl K"}</InputGroupAddon>
            </InputGroup>
          </SidebarHeader>
          <SidebarContent className="px-2 min-[820px]:px-1">
            {needle ? (
              <SidebarGroup>
                <SidebarMenu aria-label="Результаты">
                  {hits.map((h) => (
                    <SidebarMenuItem key={h.id}>
                      <SidebarMenuButton onClick={h.go} className="h-auto flex-col items-start gap-0 px-2.5"><span className="max-w-full truncate text-[17px] min-[820px]:text-[15px]">{h.title}</span><span className="text-sm text-muted-foreground">{h.note}</span></SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
                {!hits.length && <p className="px-2.5 py-2 text-muted-foreground">Ничего не нашлось</p>}
              </SidebarGroup>
            ) : (
              <>
                <SidebarGroup>
                  <SidebarMenu className="gap-0.5">
                    <SideRow active={wide && shown === "home"} onClick={() => go("home")}>
                      <IconLayoutDashboard className="size-[22px]! text-tone" />
                      <span className="flex-1 font-semibold">Обзор</span>
                    </SideRow>
                    {dated && (
                      <SideRow active={wide && shown === "due"} onClick={() => go("due")}>
                        <IconCalendarEvent className={cn("size-[22px]!", dueColor)} />
                        <span className="flex-1 font-semibold">Сроки</span>
                        {!!pressing.length && <span className={pressing.some((e) => isLate(e, today)) ? "font-semibold text-destructive" : "text-muted-foreground"}>{pressing.length}</span>}
                      </SideRow>
                    )}
                    {(Object.keys(lists) as ListId[]).filter((id) => id !== "fixes" || tones).map((id) => {
                      const { icon: Icon, ...l } = lists[id];
                      const n = entries.filter((e) => e.status === l.status).length;
                      return (
                        <SideRow key={id} active={wide && shown === id} onClick={() => go(id)}>
                          <Icon className={cn("size-[22px]!", l.color)} />
                          <span className="flex-1 font-semibold">{l.name}</span>
                          {id !== "done" && !!n && <span className="text-muted-foreground">{n}</span>}
                        </SideRow>
                      );
                    })}
                    <SideRow active={wide && (shown === "notes" || !!memo && !memo.projectId)} onClick={() => go("notes")}>
                      <IconNote className="size-[22px]! text-[#8a63d2]" />
                      <span className="flex-1 font-semibold">Заметки</span>
                      {!!written.length && <span className="text-muted-foreground">{written.length}</span>}
                    </SideRow>
                  </SidebarMenu>
                </SidebarGroup>
                <SidebarGroup>
                  <SidebarGroupLabel className="px-2.5 text-[15px] font-semibold text-muted-foreground">Проекты</SidebarGroupLabel>
                  <SidebarMenu className="gap-0.5">
                    {projects.map((p) => (
                      <SideRow key={p.id} active={wide && (shown === p.id || memo?.projectId === p.id)} onClick={() => go(p.id)}>
                        <ProjectMark project={p} part={part(entries, p.id)} size={28} />
                        <span className="flex-1 truncate">{p.name || "Новый проект"}</span>
                      </SideRow>
                    ))}
                  </SidebarMenu>
                </SidebarGroup>
                {!!tags.length && (
                  <SidebarGroup>
                    <SidebarGroupLabel className="px-2.5 text-[15px] font-semibold text-muted-foreground">Теги</SidebarGroupLabel>
                    <TagButtons tags={tags} active={wide ? tag : undefined} onTag={rowProps.onTag} className="px-2.5 pt-1" />
                  </SidebarGroup>
                )}
              </>
            )}
          </SidebarContent>
          <SidebarFooter className="px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] min-[820px]:px-3">
            <Button variant="ghost" onClick={addProject} className="h-12 justify-start gap-2.5 px-2.5 text-[17px] font-normal text-tone hover:text-tone min-[820px]:h-10 min-[820px]:text-[15px]"><IconPlus className="size-5" /> Новый проект</Button>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton isActive={wide && shown === "settings"} onClick={() => go("settings")} aria-label={`Настройки: ${me.name}`} className="h-13 gap-3 px-2.5 data-active:font-normal min-[820px]:h-11">
                  <UserAvatar name={me.name} image={me.image} size={32} />
                  <span className="flex-1 truncate text-[17px] min-[820px]:text-[15px]">{me.name}</span>
                  <IconSettings className="size-[21px]! text-muted-foreground" />
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarFooter>
        </Sidebar>

        {wide ? (
          <main key={shown} className="relative min-w-0 flex-1 overflow-y-auto max-[819px]:fixed max-[819px]:inset-0 max-[819px]:z-20 max-[819px]:bg-background">{page}</main>
        ) : (
          <AnimatePresence initial={false}>
            {page && (
              <motion.main ref={phonePage} key="page" initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", bounce: 0, duration: 0.4 }} className="fixed inset-0 z-20 overflow-y-auto overscroll-contain bg-background shadow-[-8px_0_30px_#0000001f]">{page}</motion.main>
            )}
          </AnimatePresence>
        )}

        {shown && shown !== "home" && shown !== "done" && shown !== "settings" && !memo && !tag && !openHere && !picked && (
          <motion.div style={toneOf(project)} initial={{ scale: 0 }} animate={{ scale: 1 }} className="fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-6 z-30 group-has-[[data-styling]]/app:hidden md:right-8">
            <Button size="icon" onClick={() => (records ? add() : addMemo())} aria-label={records ? "Новая запись" : "Новая заметка"} className="size-14 rounded-full shadow-[0_2px_6px_#00000033,0_10px_24px_#00000033] active:scale-90"><IconPlus className="size-7" /></Button>
          </motion.div>
        )}
        {picked && <PickBar picked={picked} titleOf={titleOf} onAll={picking.all} onDone={picking.stop} />}
        <Toaster position="bottom-center" offset={picked ? { bottom: "6rem" } : undefined} toastOptions={{ classNames: { title: "text-[15px]", actionButton: "h-9! rounded-lg! bg-transparent! px-3! text-[15px]! font-semibold! text-tone!" } }} duration={6000} mobileOffset={{ bottom: "calc(6rem + env(safe-area-inset-bottom))" }} />
      </SidebarProvider>
    </MotionConfig>
    </TagTones>
    </Today>
  );
}

const isBlank = (e: Entry) => !e.title.trim() && !e.notes.length && !e.images.length && !e.text && !e.tags.length;
/** A server older than the app sends records without pictures or dates. */
const whole = (entries: Entry[]) => entries.map((e) => (e.images && e.due !== undefined ? e : { ...e, images: e.images ?? [], due: e.due ?? null }));
/** Fresh notes from the server, plus the one just started here: it is unknown there until something is written. */
const withBlank = (local: Memo[], fresh: Memo[]) => [...local.filter((m) => !m.text.trim() && !fresh.some((f) => f.id === m.id)), ...fresh];

function part(entries: Entry[], id: string) {
  const { done, all } = progress(entries.filter((e) => e.projectId === id));
  return all ? done / all : 0;
}

function SideRow({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton isActive={active} aria-current={active ? "page" : undefined} onClick={onClick} className="h-12 gap-3 px-2.5 text-[18px] data-active:font-normal min-[820px]:h-9 min-[820px]:gap-2.5 min-[820px]:text-[15px] [&_svg]:size-auto">{children}</SidebarMenuButton>
    </SidebarMenuItem>
  );
}

const bare = ({ id, projectId, status, section, title, text, tags, rank, due }: Entry) => ({ id, projectId, status, section, title, text, tags, rank, due });

type RowProps = Picking & { /** The server knows pictures and fixes. */ modern: boolean; /** And dates. */ dated: boolean; uploads: Upload[]; onPictures: (e: Entry, files: File[]) => void; onPictureDelete: (e: Entry, id: string) => void; onPicking: () => void; openId?: string; projects: Project[]; onOpen: (id?: string) => void; onChange: (e: Entry) => void; onNote: (e: Entry, text: string) => void; onDelete: (e: Entry) => void; sections: (projectId: string) => string[]; onRename: (projectId: string, from: string, to: string) => void; onAdd: (at: { section: string; status: Status }) => void; onPlace: (list: string[], id: string) => void; onNoteChange: (e: Entry, n: Note) => void; onNoteDelete: (e: Entry, n: Note) => void; onTag: (tag: string) => void; allTags: string[] };

function ListPage({ id, entries, rows }: { id: ListId; entries: Entry[]; rows: RowProps }) {
  const { icon: Icon, ...l } = lists[id];
  const [limit, setLimit] = useState(50);
  const all = entries.filter((e) => e.status === l.status);
  // Finished records are a journal, the latest first. Those without a date keep their order at the end.
  const own = id === "done" ? all.sort((a, b) => (b.done ?? "").localeCompare(a.done ?? "")) : all;
  return (
    <>
      <h2 className="mb-7 flex items-center gap-3 text-[30px] font-bold tracking-tight"><Icon size={31} className={l.color} /> <span className="flex-1">{l.name}</span>{!!own.length && <PickButton onClick={rows.onPicking} />}</h2>
      {id === "done" ? journal(own.slice(0, limit)).map(([name, items]) => (
        <section key={name} className="mt-8">
          <h3 className={groupTitle}>{name}</h3>
          <Rows entries={items.map((i) => i.entry)} dates={items.map((i) => i.date)} {...rows} withProject />
        </section>
      )) : <Rows entries={own.slice(0, limit)} {...rows} withProject />}
      {own.length > limit && <Button variant="secondary" className="mt-4 h-11 w-full text-[15px]" onClick={() => setLimit(limit + 100)}>Показать ещё</Button>}
      {!own.length && (rows.projects.length ? <Nothing icon={Icon} title={l.empty}>{l.hint}</Nothing> : <Nothing icon={IconBulb} title="Начните с проекта">Нажмите на «Новый проект» и дайте ему имя. Идеи и фичи живут внутри проектов.</Nothing>)}
    </>
  );
}

const dueColor = "text-[#0e8a7d] dark:text-[#35b8a9]";
/** Everything that has a date, from all projects. */
function DuePage({ entries, today, rows }: { entries: Entry[]; today: string; rows: RowProps }) {
  // The open record stays while its date or status is being changed.
  const own = withDue(entries), opened = entries.find((e) => e.id === rows.openId), all = opened && !own.includes(opened) ? [...own, opened] : own;
  return (
    <>
      <h2 className="flex items-center gap-3 text-[30px] font-bold tracking-tight"><IconCalendarEvent size={31} className={dueColor} /> <span className="flex-1">Сроки</span>{!!all.length && <PickButton onClick={rows.onPicking} />}</h2>
      {dueGroups(all, today).map(([name, list]) => (
        <section key={name} aria-label={name} className="mt-8">
          <h3 className={cn(groupTitle, "flex items-baseline", name === "Просрочено" && "text-destructive")}><span className="flex-1">{name}</span> <span className="text-[15px] font-normal text-muted-foreground">{list.length}</span></h3>
          <Rows entries={list} {...rows} withProject fixed />
        </section>
      ))}
      {!all.length && <Nothing icon={IconCalendarEvent} title="Сроков пока нет">Откройте запись, нажмите «Срок» и выберите день. Здесь соберутся записи из всех проектов.</Nothing>}
    </>
  );
}

/** Everything with one tag, from all projects. */
function TagPage({ tag, entries, memos, onMemo, rows }: { tag: string; entries: Entry[]; memos: Memo[]; onMemo: (id: string) => void; rows: RowProps }) {
  const tone = useTagTone();
  // The open record stays while its tag is being edited.
  const own = entries.filter((e) => e.id === rows.openId || tagsOf(e).includes(tag)), notes = memos.filter((m) => tagsOf(m).includes(tag));
  return (
    <>
      <h2 {...tone(tag)} className="flex items-center gap-2 text-[30px] font-bold tracking-tight"><IconHash size={31} className="tag-ink shrink-0" /> <span className="min-w-0 flex-1 break-words">{tag}</span>{!!(own.length + notes.length) && <PickButton onClick={rows.onPicking} />}</h2>
      {(["doing", "fix", "planned", "idea", "memos", "someday", "done"] as const).map((s) => {
        const list = s === "memos" ? [] : own.filter((e) => e.status === s);
        return (s === "memos" ? notes : list).length ? (
          <section key={s} className="mt-8">
            <h3 className={groupTitle}>{s === "memos" ? "Заметки" : groupName(s)}</h3>
            {s === "memos" ? <MemoRows picked={rows.picked} onPick={rows.onPick} memos={notes} projects={rows.projects} onOpen={onMemo} /> : <Rows entries={list} {...rows} withProject />}
          </section>
        ) : null;
      })}
      {!own.length && !notes.length && <Nothing icon={IconHash} title="С этим тегом ничего нет">Напишите #{tag} в записи или заметке, и она появится здесь.</Nothing>}
    </>
  );
}

const groupTitle = "mb-1.5 border-b border-border pb-2 text-[17px] font-bold text-tone";
const groupName = (s: Status) => (s === "idea" ? "Идеи" : statusNames[s]);

function Nothing({ icon: Icon, title, children }: { icon: TablerIcon; title: string; children: React.ReactNode }) {
  return (
    <Empty className="mt-10">
      <EmptyHeader>
        <EmptyMedia variant="icon" className="size-12 text-tone"><Icon className="size-6" /></EmptyMedia>
        <EmptyTitle className="text-[17px]">{title}</EmptyTitle>
        <EmptyDescription className="text-[15px]">{children}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

function ProjectPage({ project: p, entries, memos, onProject, onRemove, onMemo, onAddMemo, rows }: { memos: Memo[]; onMemo: (id: string) => void; onAddMemo: () => void; project: Project; entries: Entry[]; onProject: (p: Project) => void; onRemove: (p: Project) => void; rows: RowProps }) {
  const [styling, setStyling] = useState(!p.name);
  const sections = sectionsOf(entries);
  return (
    <>
      <div className="flex items-center gap-3.5">
        <Button variant="ghost" size="icon" onClick={() => setStyling(!styling)} aria-label="Изменить значок и цвет" className="size-[46px] rounded-full active:scale-90"><ProjectMark project={p} part={part(entries, p.id)} size={46} /></Button>
        <Textarea rows={1} autoFocus={!p.name} aria-label="Название проекта" placeholder="Новый проект" maxLength={60} value={p.name} onChange={(e) => onProject({ ...p, name: e.target.value.replace(/\n/g, " ") })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} className={cn(plain, "min-w-0 flex-1 text-[28px] font-bold leading-[1.15] tracking-tight md:text-[30px]")} />
        <span className="flex items-center">
        {!!(entries.length + memos.length) && <PickButton onClick={rows.onPicking} />}
        <Button variant="ghost" size="icon" onClick={onAddMemo} aria-label="Новая заметка" title="Новая заметка" className="size-11 rounded-full text-muted-foreground"><IconFilePlus className="size-[22px]" /></Button>
        <Button variant="ghost" size="icon" onClick={() => setStyling(!styling)} aria-expanded={styling} aria-label="Оформление" title="Оформление" className="size-11 rounded-full text-muted-foreground"><IconPalette className="size-[22px]" /></Button>
        </span>
      </div>
      <AnimatePresence initial={false}>
        {styling && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="-mx-3 overflow-hidden px-3 pb-1">
            <div data-styling className="mb-3 mt-4 rounded-[14px] bg-card shadow-[0_0_0_1px_var(--border),0_2px_6px_#0000000d]"><LookEditor project={p} onChange={onProject} onDone={() => setStyling(false)} onRemove={() => onRemove(p)} /></div>
          </motion.div>
        )}
      </AnimatePresence>
      <Textarea aria-label="Описание проекта" rows={1} placeholder="Описание" value={p.about} onChange={(e) => onProject({ ...p, about: e.target.value })} className={cn(plain, "mt-2 text-[17px] leading-relaxed md:text-[17px]")} />
      {(["doing", "fix", "planned", "idea", "memos", "someday", "done"] as const).map((s) => {
        if (s === "memos") return memos.length ? (
          <section key={s} className="mt-8">
            <h3 className={groupTitle}>Заметки</h3>
            <MemoRows picked={rows.picked} onPick={rows.onPick} memos={memos} onOpen={onMemo} />
          </section>
        ) : null;
        const own = entries.filter((e) => e.status === s);
        return own.length ? <StatusGroup key={s} name={groupName(s)} status={s} entries={own} sections={sections} projectId={p.id} rows={rows} /> : null;
      })}
      {!entries.length && !memos.length && <Nothing icon={IconBulb} title="Здесь пока пусто">Нажмите на плюс внизу и запишите первую идею.</Nothing>}
    </>
  );
}

/** Records of one status under their section headings. What is put aside and a long list of finished ones start folded. */
function StatusGroup({ name, status, entries, sections, projectId, rows }: { name: string; status: Status; entries: Entry[]; sections: string[]; projectId: string; rows: RowProps }) {
  const folds = status === "done" || status === "someday";
  const [wanted, setWanted] = useState<boolean>();
  const shown = !folds || (wanted ?? (status === "done" && entries.length <= 10)) || entries.some((e) => e.id === rows.openId);
  return (
    <section className="mt-8">
      <h3 className={groupTitle}>
        {folds ? (
          <button aria-expanded={shown} onClick={() => setWanted(!shown)} className="-my-2 flex w-full items-center gap-2 py-2 text-left">
            <span className="flex-1">{name} <span className="ml-1 font-normal text-muted-foreground">{entries.length}</span></span>
            <IconChevronDown className={cn("size-5 text-muted-foreground transition-transform", shown && "rotate-180")} />
          </button>
        ) : name}
      </h3>
      {shown && ["", ...sections].map((s) => {
        const own = entries.filter((e) => e.section === s);
        return own.length ? (
          <div key={s}>
            {s && <SectionTitle name={s} onRename={(to) => rows.onRename(projectId, s, to)} onAdd={folds ? undefined : () => rows.onAdd({ section: s, status })} />}
            <Rows entries={own} {...rows} />
          </div>
        ) : null;
      })}
    </section>
  );
}

/** With `dates` or `fixed` the order is by time and cannot be changed by hand. */
function Rows({ entries, withProject, dates, fixed, ...rows }: RowProps & { entries: Entry[]; withProject?: boolean; fixed?: boolean; dates?: (string | undefined)[] }) {
  // The order while a record is being dragged; it is saved when the record is let go.
  const [order, setOrder] = useState<string[]>();
  const ids = entries.map((e) => e.id);
  const shown = order ? entries.toSorted((a, b) => order.indexOf(a.id) - order.indexOf(b.id)) : entries;
  const step = (id: string, by: number) => {
    const from = ids.indexOf(id), to = from + by;
    if (to >= 0 && to < ids.length) rows.onPlace(ids.toSpliced(from, 1).toSpliced(to, 0, id), id);
  };
  return (
    <Reorder.Group as="ul" axis="y" values={shown.map((e) => e.id)} onReorder={setOrder}>
      <AnimatePresence initial={false} mode="popLayout">
        {shown.map((e, i) => (
          <Row key={e.id} {...rows} entry={e} open={rows.openId === e.id} fixed={fixed || !!dates || !!rows.picked} onStep={(by) => step(e.id, by)} onDrop={() => { if (order) rows.onPlace(order, e.id); setOrder(undefined); }} info={[withProject && rows.projects.find((p) => p.id === e.projectId)?.name, dates?.[i]].filter(Boolean).join(" · ")} />
        ))}
      </AnimatePresence>
    </Reorder.Group>
  );
}

function Mark({ entry: e, onChange }: { entry: Entry; onChange: (e: Entry) => void }) {
  if (e.status === "idea") return <span className="grid size-11 shrink-0 place-items-center"><IconBulb role="img" aria-label="Идея" size={21} className="text-[#e5644e]" /></span>;
  if (e.status === "someday") return <span className="grid size-11 shrink-0 place-items-center"><IconArchive role="img" aria-label="Когда-нибудь" size={21} className="text-[#a9824a]" /></span>;
  const done = e.status === "done";
  return (
    <Checkbox checked={done} aria-label={"Готово: " + e.title} onClick={(ev) => ev.stopPropagation()} onCheckedChange={(on) => onChange({ ...e, status: on ? "done" : "planned" })} className="m-3 size-5 rounded-[6px] border-[1.6px] after:-inset-x-3 dark:bg-transparent" />
  );
}

function Row({ entry: e, open, info, fixed, projects, sections, onTag, allTags, onOpen, onChange, onNote, onNoteChange, onNoteDelete, onDelete, onStep, onDrop, picked, onPick, modern, dated, uploads, onPictures, onPictureDelete, ref }: RowProps & {
  entry: Entry; open: boolean; info: string; fixed: boolean; onStep: (by: number) => void; onDrop: () => void; ref?: React.Ref<HTMLLIElement>;
}) {
  const [text, setText] = useState("");
  const body = useRef<HTMLDivElement>(null);
  const controls = useDragControls();
  const lift = useLift(controls);
  const [over, setOver] = useState(false);
  const sending = uploads.filter((u) => u.entryId === e.id);
  const paste = useEffectEvent((ev: ClipboardEvent) => {
    const files = modern ? picturesIn(ev.clipboardData) : [];
    if (!files.length || ev.defaultPrevented) return;
    ev.preventDefault();
    onPictures(e, files);
  });
  // Pasting works wherever the cursor is while the record is open.
  useEffect(() => {
    if (!open) return;
    const listen = (ev: ClipboardEvent) => paste(ev);
    addEventListener("paste", listen);
    return () => removeEventListener("paste", listen);
  }, [open]);
  const tags = tagsOf(e), inTitle = splitTags(e.title).flatMap((p) => p.tag ?? []), hidden = tags.filter((t) => !inTitle.includes(t));
  const loose = looseTags(e), inNotes = open ? writtenTags({ ...e, title: "", text: "" }) : [];
  return (
    <Reorder.Item as="li" value={e.id} dragListener={false} dragControls={controls} onDragEnd={onDrop} ref={ref} style={toneOf(projects.find((x) => x.id === e.projectId))} layout="position" data-pick={e.id} data-card={open || undefined} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }}
      onDragOver={(ev) => { if (!modern || picked || !ev.dataTransfer.types.includes("Files")) return; ev.preventDefault(); ev.dataTransfer.dropEffect = "copy"; setOver(true); }}
      onDragLeave={(ev) => { if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) setOver(false); }}
      onDrop={(ev) => { if (!over) return; setOver(false); ev.preventDefault(); const files = picturesIn(ev.dataTransfer); if (!files.length) return; if (!open) onOpen(e.id); onPictures(e, files); }}
      className={cn("-mx-3 scroll-my-4 rounded-[14px] transition-[background-color,box-shadow,margin] duration-300 md:-mx-4", open ? "relative z-10 my-4 bg-card shadow-[0_0_0_1px_var(--border),0_3px_8px_#0000000f,0_16px_40px_#0000001f]" : lift.lifted ? "relative z-10 bg-card shadow-[0_0_0_1px_var(--border),0_10px_28px_#00000026]" : "hover:bg-muted/60", over && "ring-3 ring-ring/50")}>
      <div className="flex items-start">
        {picked ? <button tabIndex={-1} aria-hidden onClick={(ev) => onPick(e.id, ev.shiftKey)}><PickMark on={picked.includes(e.id)} /></button> : <Mark entry={e} onChange={onChange} />}
        {open ? (
          <Textarea autoFocus={!e.title} aria-label="Название" rows={1} placeholder="Новая запись" value={e.title} onChange={(ev) => onChange({ ...e, title: ev.target.value.replace(/\n/g, " ") })}
            onKeyDown={(ev) => { if (ev.key === "Enter") { ev.preventDefault(); onOpen(); } }} className={cn(plain, "min-w-0 flex-1 py-2.5 pr-4 text-[18px] font-semibold leading-6 md:text-[18px]")} />
        ) : (
          <button {...(fixed ? {} : lift.bind)} aria-pressed={picked?.includes(e.id)} aria-keyshortcuts={fixed ? undefined : "Alt+ArrowUp Alt+ArrowDown"} onClick={(ev) => { ev.stopPropagation(); if (lift.dragged()) return; if (isPick(ev, picked)) onPick(e.id, ev.shiftKey); else onOpen(e.id); }}
            onKeyDown={(ev) => {
              const by = { ArrowUp: -1, ArrowDown: 1 }[ev.key];
              if (!by || !ev.altKey || fixed) return;
              ev.preventDefault();
              onStep(by);
            }} className="flex min-h-11 select-none [-webkit-touch-callout:none] min-w-0 flex-1 items-start gap-3 py-2.5 pr-4 text-left">
            <span className="min-w-0 flex-1">
              <span className={cn("block text-[18px] leading-6", (e.status === "done" || !e.title.trim()) && "text-muted-foreground")}><Tagged text={e.title.trim() ? e.title : "Без названия"} /></span>
              {(info || !!hidden.length) && <span className="block text-[14px] leading-5 text-muted-foreground">{info}{!!hidden.length && <span className={cn(info && "ml-2")}><Tagged text={hidden.map((t) => "#" + t).join(" ")} /></span>}</span>}
            </span>
            <Due entry={e} />
            {!!e.images.length && <span aria-label={count(e.images.length, "изображение", "изображения", "изображений")} className="flex items-center gap-1 text-[15px] leading-6 text-muted-foreground"><IconPhoto size={17} /> {e.images.length}</span>}
            {!!e.notes.length && <span aria-label={count(e.notes.length, "комментарий", "комментария", "комментариев")} className="flex items-center gap-1 text-[15px] leading-6 text-muted-foreground"><IconMessageCircle size={17} /> {e.notes.length}</span>}
          </button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="body" onAnimationComplete={() => open && body.current?.closest("li")?.scrollIntoView({ block: "nearest", behavior: "smooth" })} ref={body} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="pb-3 pl-11 pr-4">
              <Textarea aria-label="Описание" rows={1} placeholder="Описание" value={e.text} onChange={(ev) => onChange({ ...e, text: ev.target.value })} className={cn(plain, "text-[17px] leading-relaxed md:text-[17px]")} />
              <Pictures ids={e.images} uploads={sending} onDelete={(id) => onPictureDelete(e, id)} />
              <TagButtons tags={loose} onTag={onTag} className="mt-3">
                {dated && <DuePicker entry={e} onChange={(due) => onChange({ ...e, due })} className={loose.length || e.due ? "" : "-ml-3"} />}
                <TagPicker all={allTags} own={tags} kept={inNotes} onAdd={(t) => onChange({ ...e, tags: [...e.tags, t] })} onDrop={(t) => onChange({ ...e, tags: e.tags.filter((x) => x !== t), title: dropTag(e.title, t), text: dropTag(e.text, t) })} className={loose.length || dated ? "" : "-ml-3"} />
                {modern && <PictureButton onFiles={(files) => onPictures(e, files)} />}
              </TagButtons>
              <ul className="mt-3">
                {e.notes.map((n) => (
                  <NoteRow key={n.id} note={n} onChange={(next) => onNoteChange(e, { ...n, text: next })} onDelete={() => onNoteDelete(e, n)} />
                ))}
              </ul>
              <form className="border-t border-border pt-3" onSubmit={(ev) => {
                ev.preventDefault();
                if (!text.trim()) return;
                onNote(e, text.trim());
                setText("");
              }}>
                <InputGroup className="h-11 rounded-full border-border dark:bg-transparent">
                  <InputGroupInput aria-label="Комментарий" placeholder="Комментарий" value={text} onChange={(ev) => setText(ev.target.value)} className="h-full pl-4! text-[17px] md:text-[17px]" />
                  {text.trim() && <InputGroupAddon align="inline-end" className="pr-2.5"><InputGroupButton type="submit" variant="default" size="icon-sm" aria-label="Отправить" className="rounded-full"><IconArrowUp className="size-[18px]" /></InputGroupButton></InputGroupAddon>}
                </InputGroup>
              </form>
            </div>
            <div className="rounded-b-[14px] border-t border-border bg-sidebar px-3 py-2">
              <ToggleGroup type="single" aria-label="Статус" spacing={0} value={e.status} onValueChange={(s) => s && onChange({ ...e, status: s as Status })} className="grid w-full grid-cols-3 rounded-[10px] bg-secondary p-0.5 sm:flex">
                {statuses.filter((s) => s !== "fix" || modern).map((s) => <ToggleGroupItem key={s} value={s} className="h-9 rounded-lg! px-2! sm:flex-auto text-[15px] font-normal data-[state=on]:bg-card data-[state=on]:font-semibold data-[state=on]:shadow-sm dark:data-[state=on]:bg-[#59606d]">{statusNames[s]}</ToggleGroupItem>)}
              </ToggleGroup>
              <span className="mt-1.5 flex min-w-0 items-center gap-1">
                <SectionSelect value={e.section} sections={sections(e.projectId)} onChange={(section) => onChange({ ...e, section })} />
                <Select value={e.projectId} onValueChange={(projectId) => onChange({ ...e, projectId, section: sections(projectId).includes(e.section) ? e.section : "" })}>
                  <SelectTrigger aria-label="Проект" className="h-10! min-w-0 max-w-[45%] border-transparent text-[15px] hover:bg-secondary dark:bg-transparent"><SelectValue /></SelectTrigger>
                  <SelectContent position="popper" align="end">
                    {projects.map((p) => <SelectItem key={p.id} value={p.id} className="min-h-10 px-2.5 text-[15px]">{p.name || "Новый проект"}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button variant="ghost" size="icon" aria-label="Удалить" onClick={() => onDelete(e)} className="ml-auto size-10 text-muted-foreground hover:text-destructive"><IconTrash className="size-5" /></Button>
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Reorder.Item>
  );
}
