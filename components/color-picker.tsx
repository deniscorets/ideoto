"use client";

import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Input } from "@/components/ui/input";
import { fromHsv, readHex, toHsv, type Hsv } from "@/lib/color";
import { cn } from "@/lib/utils";

const between = (x: number, most = 1) => Math.min(most, Math.max(0, x));
const thumb = "pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_1px_#00000040,0_1px_4px_#00000059]";
const surface = "relative touch-none cursor-pointer select-none outline-none focus-visible:ring-3 focus-visible:ring-ring/60";

/** Follows the pointer from the press until it is let go, also outside the surface. */
function track(move: (x: number, y: number) => void) {
  const at = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    move(between((e.clientX - box.left) / box.width), between((e.clientY - box.top) / box.height));
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); at(e); },
    onPointerMove: (e: PointerEvent<HTMLElement>) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e); },
  };
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  // Grey and black have no hue of their own, so the chosen one is remembered here.
  const [own, setOwn] = useState<Hsv>(() => toHsv(value));
  const [draft, setDraft] = useState<string>();
  const hsv = fromHsv(own) === value ? own : toHsv(value);
  const put = (next: Partial<Hsv>) => { const all = { ...hsv, ...next }; setOwn(all); setDraft(undefined); onChange(fromHsv(all)); };
  const keys = (moves: Record<string, (step: number) => Partial<Hsv>>) => (e: KeyboardEvent) => {
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    e.stopPropagation();
    put(move(e.shiftKey ? 10 : 1));
  };
  const hue = Math.round(hsv.h), s = Math.round(hsv.s * 100), v = Math.round(hsv.v * 100);
  return (
    <div className="mt-3">
      <div
        role="slider" tabIndex={0} aria-label="Насыщенность и яркость" aria-valuemin={0} aria-valuemax={100} aria-valuenow={s} aria-valuetext={`Насыщенность ${s}%, яркость ${v}%`}
        {...track((x, y) => put({ s: x, v: 1 - y }))}
        onKeyDown={keys({ ArrowLeft: (n) => ({ s: between(hsv.s - n / 100) }), ArrowRight: (n) => ({ s: between(hsv.s + n / 100) }), ArrowDown: (n) => ({ v: between(hsv.v - n / 100) }), ArrowUp: (n) => ({ v: between(hsv.v + n / 100) }) })}
        style={{ "--hue": `hsl(${hsv.h} 100% 50%)` } as CSSProperties}
        className={cn(surface, "h-40 rounded-xl bg-[linear-gradient(to_top,#000,transparent),linear-gradient(to_right,#fff,var(--hue))]")}
      >
        <span className={thumb} style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: value }} />
      </div>
      <div className="mt-3 flex items-center gap-4">
        <div
          role="slider" tabIndex={0} aria-label="Оттенок" aria-valuemin={0} aria-valuemax={360} aria-valuenow={hue}
          {...track((x) => put({ h: x * 359.9 }))}
          onKeyDown={keys({ ArrowLeft: (n) => ({ h: between(hsv.h - n, 359.9) }), ArrowDown: (n) => ({ h: between(hsv.h - n, 359.9) }), ArrowRight: (n) => ({ h: between(hsv.h + n, 359.9) }), ArrowUp: (n) => ({ h: between(hsv.h + n, 359.9) }) })}
          className={cn(surface, "flex h-11 flex-1 items-center rounded-full")}
        >
          <span aria-hidden className="h-4 w-full rounded-full bg-[linear-gradient(to_right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)]" />
          <span className={cn(thumb, "top-1/2")} style={{ left: `${(hsv.h / 360) * 100}%`, background: `hsl(${hsv.h} 100% 50%)` }} />
        </div>
        <Input
          aria-label="Код цвета" value={draft ?? value} maxLength={9} spellCheck={false} autoComplete="off" autoCapitalize="none"
          aria-invalid={draft !== undefined && !readHex(draft)}
          onChange={(e) => { setDraft(e.target.value); const hex = readHex(e.target.value); if (hex && e.target.value.replace("#", "").trim().length === 6) onChange(hex); }}
          onBlur={() => { const hex = draft && readHex(draft); if (hex) onChange(hex); setDraft(undefined); }}
          onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
          className="h-11 w-[104px] text-center font-mono text-base md:text-[15px]"
        />
      </div>
    </div>
  );
}
