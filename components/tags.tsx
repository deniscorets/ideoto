import { splitTags } from "@/lib/tags";
import { cn } from "@/lib/utils";

/** Text with its tags in colour. */
export const Tagged = ({ text }: { text: string }) => splitTags(text).map((p, i) => (p.tag ? <span key={i} className="text-tone">{p.text}</span> : p.text));

export function TagButtons({ tags, active, onTag, className }: { tags: (string | [string, number])[]; active?: string; onTag: (tag: string) => void; className?: string }) {
  return (
    <ul aria-label="Теги" className={cn("flex flex-wrap gap-1.5", className)}>
      {tags.map((t) => {
        const [tag, n] = typeof t === "string" ? [t] : t;
        return (
          <li key={tag} className="max-w-full">
            <button type="button" aria-current={active === tag ? "page" : undefined} onClick={() => onTag(tag)}
              className={cn("flex h-10 max-w-full items-center gap-1.5 rounded-full bg-secondary px-3.5 text-[16px] hover:bg-accent active:scale-95 min-[820px]:h-8 min-[820px]:px-3 min-[820px]:text-[14px]", active === tag && "bg-primary text-primary-foreground hover:bg-primary")}>
              <span className="truncate">#{tag}</span>{n !== undefined && <span className={active === tag ? "" : "text-muted-foreground"}>{n}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
