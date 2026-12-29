"use client";

import { useState, type CSSProperties } from "react";
import { motion } from "motion/react";
import { IconCheck, IconSearch } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { isHex, shadesOf } from "@/lib/color";
import type { Project } from "@/lib/data";
import { cn } from "@/lib/utils";
import { ColorPicker } from "./color-picker";
import { iconGroups, icons } from "./project-icons";

// Name, bright fill, what is drawn on the fill, text on light, text on dark.
const tones: Record<string, [string, string, string, string, string]> = {
  blue: ["Синий", "#1f7bff", "#ffffff", "#0a62dc", "#74b0ff"],
  teal: ["Бирюзовый", "#00a1a8", "#ffffff", "#007a80", "#4fdbe0"],
  green: ["Зелёный", "#16a34a", "#ffffff", "#0f7d3c", "#63e08f"],
  ochre: ["Жёлтый", "#ffc21a", "#4a3300", "#8f5f00", "#ffd25a"],
  orange: ["Оранжевый", "#f26200", "#ffffff", "#bf4a00", "#ffa566"],
  red: ["Красный", "#f8483f", "#ffffff", "#cc2a22", "#ff8d85"],
  rose: ["Розовый", "#f5428d", "#ffffff", "#c91f66", "#ff8dbb"],
  purple: ["Фиолетовый", "#a04df2", "#ffffff", "#8430d6", "#cc9cff"],
  indigo: ["Индиго", "#6059f0", "#ffffff", "#4e46dc", "#a9a5ff"],
  slate: ["Графит", "#66758c", "#ffffff", "#526075", "#b4c0d2"],
};

const look = (fill: string, ink: string, tone: string) => ({ "--tone": tone, "--primary": fill, "--primary-foreground": ink, "--ring": tone }) as CSSProperties;
/** The colour of a project is one of the names above or any "#rrggbb". */
export function toneOf(p?: Pick<Project, "color">) {
  if (p && isHex(p.color)) { const own = shadesOf(p.color); return look(own.fill, own.ink, own.tone); }
  const [, fill, ink, light, dark] = tones[p?.color ?? "blue"] ?? tones.blue;
  return look(fill, ink, `light-dark(${light}, ${dark})`);
}

/** The project's icon as a thing: lit from above, with a thin edge and a shadow. */
export function ProjectObject({ project, className }: { project: Project; className?: string }) {
  const [, Icon] = icons[project.icon] ?? icons.box;
  return (
    <span aria-hidden style={toneOf(project)} className={cn("grid shrink-0 place-items-center rounded-[23.5%] bg-[linear-gradient(180deg,color-mix(in_oklab,var(--primary),#fff_16%),color-mix(in_oklab,var(--primary),#000_10%))] text-primary-foreground shadow-[inset_0_1px_0_#ffffff66,inset_0_0_0_1px_#0000001a,0_1px_2px_#00000033,0_7px_16px_#00000026]", className)}>
      <Icon stroke={1.9} className="size-[56%]" />
    </span>
  );
}

/** The project's icon on its colour, inside the progress ring. */
export function ProjectMark({ project, part, size }: { project: Project; part: number; size: number }) {
  const [, Icon] = icons[project.icon] ?? icons.box;
  return (
    <span style={{ ...toneOf(project), width: size, height: size }} className="relative grid shrink-0 place-items-center">
      <svg role="img" aria-label={`Готово ${Math.round(part * 100)}%`} viewBox="0 0 28 28" className="absolute inset-0 size-full -rotate-90 text-primary" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="14" cy="14" r="12.9" opacity="0.25" />
        <motion.circle cx="14" cy="14" r="12.9" initial={false} animate={{ pathLength: part, opacity: part ? 1 : 0 }} />
      </svg>
      <span className="grid size-[76%] place-items-center rounded-full bg-primary text-primary-foreground"><Icon aria-hidden stroke={2.2} style={{ width: size * 0.5, height: size * 0.5 }} /></span>
    </span>
  );
}

const swatch = "grid size-8 place-items-center rounded-full transition group-active:scale-90";
const swatchItem = "group size-11 rounded-full p-0 hover:bg-transparent data-[state=on]:bg-transparent";
const tick = <IconCheck stroke={3} className="size-[18px] opacity-0 group-data-[state=on]:opacity-100" />;

export function LookEditor({ project: p, onChange, onDone, onRemove }: { project: Project; onChange: (p: Project) => void; onDone: () => void; onRemove: () => void }) {
  const custom = isHex(p.color);
  // Comes back after a look at the ready colours. The first time the picker starts from the present colour.
  const [last, setLast] = useState<string>();
  const own = custom ? p.color : last ?? (tones[p.color] ?? tones.blue)[1];
  const paint = (color: string) => { if (isHex(color)) setLast(color); else if (custom) setLast(p.color); onChange({ ...p, color }); };
  return (
    <div className="p-4 md:p-5">
      <h3 className="text-[15px] font-semibold">Цвет</h3>
      <ToggleGroup type="single" aria-label="Цвет" value={custom ? "own" : p.color} onValueChange={(color) => color && paint(color === "own" ? own : color)} className="mt-2.5 grid w-full grid-cols-6 justify-items-start gap-y-2 sm:grid-cols-11">
        {Object.entries(tones).map(([id, [label, fill, ink]]) => (
          <ToggleGroupItem key={id} value={id} aria-label={label} title={label} className={swatchItem}><span style={{ background: fill, color: ink }} className={swatch}>{tick}</span></ToggleGroupItem>
        ))}
        <ToggleGroupItem value="own" aria-label="Свой цвет" title="Свой цвет" className={swatchItem}>
          <span className={cn(swatch, "bg-[conic-gradient(#f8483f,#ffc21a,#16a34a,#00a1a8,#1f7bff,#a04df2,#f5428d,#f8483f)]")}>
            <span style={custom ? toneOf(p) : undefined} className={cn("grid place-items-center rounded-full", custom ? "size-[25px] bg-primary text-primary-foreground ring-2 ring-card" : "size-3 bg-card")}>{custom && tick}</span>
          </span>
        </ToggleGroupItem>
      </ToggleGroup>
      {custom && <ColorPicker value={p.color} onChange={paint} />}
      <IconPicker value={p.icon} onChange={(icon) => onChange({ ...p, icon })} />
      <Button variant="secondary" onClick={onDone} className="mt-5 h-11 w-full text-base font-semibold">Готово</Button>
      <Button variant="ghost" onClick={onRemove} className="mt-2 h-11 w-full text-[15px] font-normal text-destructive hover:text-destructive">Удалить проект</Button>
    </div>
  );
}

const plainText = (s: string) => s.toLowerCase().replaceAll("ё", "е");
/** Opens with the chosen icon in view. */
const showChosen = (box: HTMLElement | null) => {
  const chosen = box?.querySelector<HTMLElement>("[data-state=on]");
  if (box && chosen) box.scrollTop = chosen.offsetTop - box.clientHeight / 2 + chosen.clientHeight / 2;
};

function IconPicker({ value, onChange }: { value: string; onChange: (icon: string) => void }) {
  const [query, setQuery] = useState("");
  const words = plainText(query).split(/\s+/).filter(Boolean);
  const groups = Object.entries(iconGroups)
    .map(([title, list]) => [title, Object.entries(list).filter(([id, [label, , more = ""]]) => { const text = plainText(`${title} ${label} ${more} ${id}`); return words.every((w) => text.includes(w)); })] as const)
    .filter(([, list]) => list.length);
  return (
    <>
      <div className="mt-4 flex items-center gap-4">
        <h3 className="flex-1 text-[15px] font-semibold">Значок</h3>
        <InputGroup className="h-11 w-52 md:h-9">
          <InputGroupAddon><IconSearch aria-hidden /></InputGroupAddon>
          <InputGroupInput type="search" aria-label="Найти значок" placeholder="Найти" value={query} onChange={(e) => setQuery(e.target.value)} className="h-full text-base md:text-[15px]" />
        </InputGroup>
      </div>
      <div ref={showChosen} className="relative mt-2.5 max-h-[292px] overflow-y-auto overscroll-contain border-y border-border py-1">
        <ToggleGroup type="single" aria-label="Значок" value={value} onValueChange={(icon) => icon && onChange(icon)} className="block w-full">
          {groups.map(([title, list]) => (
            <div key={title} role="group" aria-label={title} className="py-1.5">
              <h4 className="px-1 pb-1 text-[13px] text-muted-foreground">{title}</h4>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1">
                {list.map(([id, [label, Icon]]) => (
                  <ToggleGroupItem key={id} value={id} aria-label={label} title={label} className="h-11 active:scale-90 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"><Icon className="size-[22px]" /></ToggleGroupItem>
                ))}
              </div>
            </div>
          ))}
        </ToggleGroup>
        {!groups.length && <p className="py-8 text-center text-[15px] text-muted-foreground">Такого значка нет</p>}
      </div>
    </>
  );
}
