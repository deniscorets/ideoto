"use client";

import { useEffect, useRef, useState } from "react";
import { IconChevronLeft, IconChevronRight, IconPhoto, IconTrash, IconX } from "@tabler/icons-react";
import { Dialog as Primitive } from "radix-ui";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** A picture on its way to the server, shown from this device. */
export type Upload = { id: string; entryId: string; url: string };
const address = (id: string) => "/api/files/" + id;

/** Pictures among what is dragged or pasted. Copied text often brings its own picture along, then the text is meant. */
export const picturesIn = (data: DataTransfer | null) => (data?.types.includes("text/plain") ? [] : [...(data?.files ?? [])].filter((f) => f.type.startsWith("image/")));

export function PictureButton({ onFiles, className }: { onFiles: (files: File[]) => void; className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button variant="ghost" onClick={() => input.current?.click()} className={cn("h-10 gap-1.5 rounded-full px-3 text-[15px] font-normal text-muted-foreground min-[820px]:h-8 min-[820px]:text-[14px]", className)}><IconPhoto className="size-[18px]" /> Изображение</Button>
      <input ref={input} type="file" accept="image/*" multiple hidden aria-label="Файлы изображений" onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = "";
        if (files.length) onFiles(files);
      }} />
    </>
  );
}

export function Pictures({ ids, uploads, onDelete }: { ids: string[]; uploads: Upload[]; onDelete: (id: string) => void }) {
  const [at, setAt] = useState<number>();
  const n = ids.length + uploads.length, shape = cn("block w-full overflow-hidden rounded-[10px] bg-muted shadow-[0_0_0_1px_var(--border)]", n === 1 ? "aspect-[16/10] max-w-[440px]" : "aspect-[4/3]");
  if (!n) return null;
  return (
    <>
      <ul aria-label="Изображения" className={cn("mt-3 grid gap-2.5", n === 1 ? "grid-cols-1" : n === 2 || n === 4 ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3")}>
        {ids.map((id, i) => (
          <li key={id}>
            {/* eslint-disable-next-line @next/next/no-img-element -- private pictures are served as they are */}
            <button type="button" aria-label={`Открыть изображение ${i + 1}`} onClick={() => setAt(i)} className={shape}><img src={address(id)} alt="" className="size-full object-cover object-left-top" /></button>
          </li>
        ))}
        {uploads.map((u) => (
          // eslint-disable-next-line @next/next/no-img-element -- a file of this device
          <li key={u.id} role="status" aria-label="Изображение загружается" className={shape}><img src={u.url} alt="" className="size-full animate-pulse object-cover object-left-top" /></li>
        ))}
      </ul>
      {at !== undefined && ids.length > 0 && <Viewer ids={ids} start={Math.min(at, ids.length - 1)} onClose={() => setAt(undefined)} onDelete={(id) => { setAt(undefined); onDelete(id); }} />}
    </>
  );
}

const control = "pointer-events-auto size-11 rounded-full bg-black/60 text-white hover:bg-black/80 hover:text-white dark:hover:bg-black/80";

/** Pictures over the whole window: swipe or arrows for the next one, a press for the real size. */
function Viewer({ ids, start, onClose, onDelete }: { ids: string[]; start: number; onClose: () => void; onDelete: (id: string) => void }) {
  const strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(start);
  const [large, setLarge] = useState(false);
  const now = Math.min(at, ids.length - 1);
  useEffect(() => { strip.current?.scrollTo({ left: start * strip.current.clientWidth, behavior: "instant" }); }, [start]);
  const go = (to: number) => {
    if (to < 0 || to >= ids.length) return;
    setLarge(false);
    strip.current?.scrollTo({ left: to * strip.current.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  };
  return (
    <Primitive.Root open onOpenChange={(on) => !on && onClose()}>
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 z-50 bg-black/90" />
        <Primitive.Content aria-describedby={undefined} className="fixed inset-0 z-50 text-white outline-none" onOpenAutoFocus={(e) => { e.preventDefault(); strip.current?.focus({ preventScroll: true }); }}
          onKeyDown={(e) => { const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!by || large) return; e.preventDefault(); go(now + by); }}>
          <Primitive.Title className="sr-only">Изображение {now + 1} из {ids.length}</Primitive.Title>
          <div ref={strip} tabIndex={-1} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))} className={cn("flex size-full snap-x snap-mandatory outline-none [scrollbar-width:none]", large ? "overflow-hidden" : "overflow-x-auto")}>
            {ids.map((id, i) => {
              const zoomed = large && i === now;
              return (
                <div key={id} className={cn("flex size-full shrink-0 snap-center", zoomed ? "overflow-auto overscroll-contain" : "px-4 py-16")} onClick={(e) => e.target === e.currentTarget && onClose()}>
                  <button type="button" aria-label={zoomed ? "Уменьшить" : "Увеличить"} onClick={() => setLarge(!zoomed)} className={cn("m-auto", zoomed ? "shrink-0 cursor-zoom-out" : "flex max-h-full min-w-0 cursor-zoom-in")}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- private pictures are served as they are */}
                    <img src={address(id)} alt={`Изображение ${i + 1}`} loading={Math.abs(i - now) < 2 ? "eager" : "lazy"} className={zoomed ? "max-w-none" : "min-h-0 max-w-full rounded-md object-contain"} />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <Button variant="ghost" size="icon" aria-label="Удалить изображение" onClick={() => onDelete(ids[now])} className={control}><IconTrash className="size-5" /></Button>
            <span className="flex-1 text-center text-[15px]">{ids.length > 1 && <span className="rounded-full bg-black/60 px-3 py-1.5">{now + 1} из {ids.length}</span>}</span>
            <Button variant="ghost" size="icon" aria-label="Закрыть" onClick={onClose} className={control}><IconX className="size-5" /></Button>
          </div>
          {!large && now > 0 && <Button variant="ghost" size="icon" aria-label="Предыдущее" onClick={() => go(now - 1)} className={cn(control, "absolute left-3 top-1/2 -translate-y-1/2 max-sm:hidden")}><IconChevronLeft className="size-6" /></Button>}
          {!large && now < ids.length - 1 && <Button variant="ghost" size="icon" aria-label="Следующее" onClick={() => go(now + 1)} className={cn(control, "absolute right-3 top-1/2 -translate-y-1/2 max-sm:hidden")}><IconChevronRight className="size-6" /></Button>}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
