"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { IconChevronLeft, IconEye, IconNote, IconPencil, IconTrash } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { memoTitle, when, type Memo, type Project } from "@/lib/data";
import { holdKeyboard } from "@/lib/keyboard";
import { dropTag, looseTags, tagsOf } from "@/lib/tags";
import { isPick, PickMark, type Picking } from "./picking";
import { TagPicker } from "./tag-picker";
import { TagButtons, Tagged } from "./tags";

// The editor is large, so it is loaded when the first note is opened.
const MemoEditor = dynamic(() => import("./memo-editor"), { ssr: false });
const MemoView = dynamic(() => import("./memo-view"), { ssr: false });

export function MemoRows({ memos, projects, onOpen, picked, onPick }: Picking & { memos: Memo[]; projects?: Project[]; onOpen: (id: string) => void }) {
  return (
    <ul>
      {memos.map((m) => {
        const { title, rest } = memoTitle(m), project = projects?.find((p) => p.id === m.projectId)?.name;
        return (
          <li key={m.id} data-pick={m.id} className="-mx-3 rounded-[14px] hover:bg-muted/60 md:-mx-4">
            <button aria-pressed={picked?.includes(m.id)} onClick={(e) => { e.stopPropagation(); if (isPick(e, picked)) onPick(m.id, e.shiftKey); else onOpen(m.id); }} className="flex w-full select-none items-start py-2.5 pr-4 text-left">
              {picked ? <span className="-my-2.5"><PickMark on={picked.includes(m.id)} /></span> : <span className="grid w-11 shrink-0 place-items-center pt-0.5"><IconNote aria-hidden size={21} className="text-tone" /></span>}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[18px] leading-6"><Tagged text={title} /></span>
                <span className="block truncate text-[14px] leading-5 text-muted-foreground"><Tagged text={[when(m.updated), project, looseTags(m).map((t) => "#" + t).join(" "), rest].filter(Boolean).join(" · ")} /></span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const alone = "-";
export function MemoPage({ memo: m, projects, wide, onBack, onChange, onDelete, onTag, allTags }: { memo: Memo; projects: Project[]; wide: boolean; onBack: () => void; onChange: (m: Memo) => void; onDelete: () => void; onTag: (tag: string) => void; allTags: string[] }) {
  // A finished Markdown page opens for reading. The editor takes the cursor when writing was asked for: in a new note or by the button.
  const [reading, setReading] = useState(!!m.text.trim() && m.format === "markdown");
  const [writing, setWriting] = useState(!m.text);
  const loose = looseTags(m);
  const isMarkdown = m.format === "markdown", read = reading && isMarkdown;
  return (
    <article>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {wide && <Button variant="ghost" onClick={onBack} className="-ml-3 h-10 gap-1 px-2 text-[15px] font-normal text-tone hover:text-tone"><IconChevronLeft className="size-5" /> <span className="max-w-36 truncate">{projects.find((p) => p.id === m.projectId)?.name ?? "Заметки"}</span></Button>}
        <ToggleGroup type="single" aria-label="Формат" spacing={0} value={m.format} onValueChange={(f) => f && onChange({ ...m, format: f as Memo["format"] })} className="rounded-[10px] bg-secondary p-0.5">
          {([["text", "Текст"], ["markdown", "Markdown"]] as const).map(([id, name]) => <ToggleGroupItem key={id} value={id} className="h-9 rounded-lg! px-2.5! text-[15px] font-normal data-[state=on]:bg-card data-[state=on]:font-semibold data-[state=on]:shadow-sm dark:data-[state=on]:bg-[#59606d]">{name}</ToggleGroupItem>)}
        </ToggleGroup>
        {isMarkdown && <Button variant="ghost" onClick={() => { if (read) holdKeyboard(); setReading(!reading); setWriting(reading); }} className="h-10 px-2.5 text-[15px] font-normal">{read ? <><IconPencil className="size-5" /> Править</> : <><IconEye className="size-5" /> Просмотр</>}</Button>}
        <span className="flex min-w-0 grow items-center justify-end gap-1">
          <Select value={m.projectId ?? alone} onValueChange={(id) => onChange({ ...m, projectId: id === alone ? null : id })}>
            <SelectTrigger aria-label="Проект" className="h-10! min-w-0 max-w-52 border-transparent text-[15px] hover:bg-secondary dark:bg-transparent"><SelectValue /></SelectTrigger>
            <SelectContent position="popper" align="end">
              <SelectItem value={alone} className="min-h-10 px-2.5 text-[15px]">Без проекта</SelectItem>
              {projects.map((p) => <SelectItem key={p.id} value={p.id} className="min-h-10 px-2.5 text-[15px]">{p.name || "Новый проект"}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant="ghost" size="icon" aria-label="Удалить заметку" onClick={onDelete} className="size-10 text-muted-foreground hover:text-destructive"><IconTrash className="size-5" /></Button>
        </span>
      </div>
      <TagButtons tags={loose} onTag={onTag} className="mb-4">
        <TagPicker all={allTags} own={tagsOf(m)} onAdd={(t) => onChange({ ...m, tags: [...m.tags, t] })} onDrop={(t) => onChange({ ...m, tags: m.tags.filter((x) => x !== t), text: dropTag(m.text, t) })} className={loose.length ? "" : "-ml-3"} />
      </TagButtons>
      {read ? <MemoView text={m.text} onTag={onTag} onChange={(text) => onChange({ ...m, text })} /> : <MemoEditor value={m.text} wide={wide} isMarkdown={isMarkdown} autoFocus={writing} onChange={(text) => onChange({ ...m, text })} />}
    </article>
  );
}
