"use client";

import { createContext, useContext } from "react";
import { splitTags, toneOfTag } from "@/lib/tags";
import { cn } from "@/lib/utils";

export const TagTones = createContext<Record<string, number>>({});
/** Attributes that give an element with `tag-ink` or `tag-chip` the colour of a tag. */
export function useTagTone() {
  const tones = useContext(TagTones);
  return (tag: string) => ({ "data-tone": toneOfTag(tones, tag) });
}

/** Text with its tags in colour. */
export function Tagged({ text }: { text: string }) {
  const tone = useTagTone();
  return splitTags(text).map((p, i) => (p.tag ? <span key={i} {...tone(p.tag)} className="tag-ink">{p.text}</span> : p.text));
}

export function TagButtons({ tags, active, onTag, className, children }: { tags: (string | [string, number])[]; active?: string; onTag: (tag: string) => void; className?: string; children?: React.ReactNode }) {
  const tone = useTagTone();
  return (
    <ul aria-label="Теги" className={cn("flex flex-wrap gap-1.5", className)}>
      {tags.map((t) => {
        const [tag, n] = typeof t === "string" ? [t] : t;
        return (
          <li key={tag} className="max-w-full">
            <button type="button" aria-current={active === tag ? "page" : undefined} onClick={() => onTag(tag)} {...tone(tag)}
              className="tag-chip flex h-10 max-w-full items-center gap-1.5 rounded-full px-3.5 text-[16px] active:scale-95 min-[820px]:h-8 min-[820px]:px-3 min-[820px]:text-[14px]">
              <span className="truncate">#{tag}</span>{n !== undefined && <span>{n}</span>}
            </button>
          </li>
        );
      })}
      {children && <li className="flex">{children}</li>}
    </ul>
  );
}
