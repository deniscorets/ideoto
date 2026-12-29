"use client";

import { type CSSProperties } from "react";
import { motion } from "motion/react";
import {
  IconBarbell, IconBook, IconBox, IconBriefcase, IconCamera, IconCar, IconCash, IconChartBar, IconCheck, IconCode, IconDeviceMobile, IconHammer, IconHeart, IconHome,
  IconLeaf, IconLink, IconMusic, IconPalette, IconPencil, IconPlane, IconRocket, IconSchool, IconServer, IconShoppingBag, IconUsers, type Icon as TablerIcon,
} from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Project } from "@/lib/data";
import { cn } from "@/lib/utils";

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
const icons: Record<string, [string, TablerIcon]> = {
  box: ["Коробка", IconBox], link: ["Связь", IconLink], code: ["Код", IconCode], phone: ["Телефон", IconDeviceMobile], server: ["Сервер", IconServer], rocket: ["Ракета", IconRocket],
  pen: ["Перо", IconPencil], palette: ["Палитра", IconPalette], camera: ["Камера", IconCamera], music: ["Музыка", IconMusic], book: ["Книга", IconBook], study: ["Учёба", IconSchool],
  work: ["Портфель", IconBriefcase], chart: ["График", IconChartBar], money: ["Деньги", IconCash], shop: ["Покупки", IconShoppingBag], people: ["Люди", IconUsers], heart: ["Сердце", IconHeart],
  home: ["Дом", IconHome], tools: ["Ремонт", IconHammer], plant: ["Растение", IconLeaf], sport: ["Спорт", IconBarbell], car: ["Машина", IconCar], plane: ["Самолёт", IconPlane],
};

export function toneOf(p?: Project) {
  const [, fill, ink, light, dark] = tones[p?.color ?? "blue"] ?? tones.blue;
  return { "--tone": `light-dark(${light}, ${dark})`, "--primary": fill, "--primary-foreground": ink, "--ring": `light-dark(${light}, ${dark})` } as CSSProperties;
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

export function LookEditor({ project: p, onChange, onDone, onRemove }: { project: Project; onChange: (p: Project) => void; onDone: () => void; onRemove: () => void }) {
  return (
    <div className="p-4 md:p-5">
      <h3 className="text-[15px] font-semibold">Цвет</h3>
      <ToggleGroup type="single" aria-label="Цвет" value={p.color} onValueChange={(color) => color && onChange({ ...p, color })} className="mt-2.5 grid w-full grid-cols-5 justify-items-start gap-y-2 sm:grid-cols-10">
        {Object.entries(tones).map(([id, [label, fill, ink]]) => (
          <ToggleGroupItem key={id} value={id} aria-label={label} className="group size-11 rounded-full p-0 hover:bg-transparent data-[state=on]:bg-transparent">
            <span style={{ background: fill, color: ink }} className="grid size-8 place-items-center rounded-full transition group-active:scale-90"><IconCheck stroke={3} className="size-[18px] opacity-0 group-data-[state=on]:opacity-100" /></span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <h3 className="mt-4 text-[15px] font-semibold">Значок</h3>
      <ToggleGroup type="single" aria-label="Значок" value={p.icon} onValueChange={(icon) => icon && onChange({ ...p, icon })} className="mt-2 grid w-full grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1">
        {Object.entries(icons).map(([id, [label, Icon]]) => (
          <ToggleGroupItem key={id} value={id} aria-label={label} title={label} className="h-11 active:scale-90 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"><Icon className="size-[22px]" /></ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Button variant="secondary" onClick={onDone} className="mt-5 h-11 w-full text-base font-semibold">Готово</Button>
      <Button variant="ghost" onClick={onRemove} className="mt-2 h-11 w-full text-[15px] font-normal text-destructive hover:text-destructive">Удалить проект</Button>
    </div>
  );
}
