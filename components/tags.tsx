import { splitTags, tagHue } from "@/lib/tags";
import { cn } from "@/lib/utils";

export const hueOf = (tag: string) => ({ "--hue": tagHue(tag) }) as React.CSSProperties;

/** Text with its tags in colour. */
export const Tagged = ({ text }: { text: string }) => splitTags(text).map((p, i) => (p.tag ? <span key={i} style={hueOf(p.tag)} className="tag-ink">{p.text}</span> : p.text));

export function TagButtons({ tags, active, onTag, className, children }: { tags: (string | [string, number])[]; active?: string; onTag: (tag: string) => void; className?: string; children?: React.ReactNode }) {
  return (
    <ul aria-label="Теги" className={cn("flex flex-wrap gap-1.5", className)}>
      {tags.map((t) => {
        const [tag, n] = typeof t === "string" ? [t] : t;
        return (
          <li key={tag} className="max-w-full">
            <button type="button" aria-current={active === tag ? "page" : undefined} onClick={() => onTag(tag)} style={hueOf(tag)}
              className="tag-chip flex h-10 max-w-full items-center gap-1.5 rounded-full px-3.5 text-[16px] active:scale-95 min-[820px]:h-8 min-[820px]:px-3 min-[820px]:text-[14px]">
              <span className="truncate">#{tag}</span>{n !== undefined && <span>{n}</span>}
            </button>
          </li>
        );
      })}
      {children && <li>{children}</li>}
    </ul>
  );
}
