"use client";

import { useState } from "react";
import { IconTrash } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { when, type Note } from "@/lib/data";

/** A comment. Pressing it opens it for editing; the text is saved as it is typed. */
export function NoteRow({ note, onChange, onDelete }: { note: Note; onChange: (text: string) => void; onDelete: () => void }) {
  const [draft, setDraft] = useState<string>();
  return (
    <li className="border-t border-border py-2.5">
      {draft === undefined ? (
        <button aria-label={"Изменить комментарий: " + note.text} onClick={() => setDraft(note.text)} className="block w-full text-left">
          <span className="block whitespace-pre-wrap text-[17px] leading-snug wrap-anywhere">{note.text}</span>
          <time className="text-[14px] text-muted-foreground">{when(note.at)}</time>
        </button>
      ) : (
        <>
          <Textarea autoFocus aria-label="Текст комментария" rows={1} maxLength={10000} value={draft} onFocus={(e) => e.target.setSelectionRange(draft.length, draft.length)}
            onChange={(e) => {
              setDraft(e.target.value);
              // An emptied comment keeps its last text; it is removed with the button.
              if (e.target.value.trim()) onChange(e.target.value.trim());
            }}
            onKeyDown={(e) => {
              if (e.key !== "Escape" && !(e.key === "Enter" && (e.metaKey || e.ctrlKey))) return;
              e.preventDefault();
              setDraft(undefined);
            }} className="min-h-11 text-[17px] leading-snug md:text-[17px] dark:bg-transparent" />
          <div className="mt-2 flex items-center justify-between">
            <Button variant="secondary" className="h-10 px-4 text-[15px]" onClick={() => setDraft(undefined)}>Закончить</Button>
            <Button variant="ghost" size="icon" aria-label="Удалить комментарий" onClick={onDelete} className="size-10 text-muted-foreground hover:text-destructive"><IconTrash className="size-5" /></Button>
          </div>
        </>
      )}
    </li>
  );
}
