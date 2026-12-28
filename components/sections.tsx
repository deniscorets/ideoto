"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Entry } from "@/lib/data";
import { maxSection } from "@/lib/rules";

/** Sections of one project, the most recently started first. New records do not change the order. */
export function sectionsOf(entries: Entry[]) {
  return [...new Set(entries.map((e) => e.section).filter(Boolean).reverse())].reverse();
}

function NameInput({ value, onDone, className }: { value: string; onDone: (name: string) => void; className?: string }) {
  return (
    <Input autoFocus aria-label="Название раздела" placeholder="Новый раздел" defaultValue={value} maxLength={maxSection} className={className}
      onBlur={(e) => onDone(e.target.value.trim() || value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          e.preventDefault();
          e.currentTarget.value = value;
          e.currentTarget.blur();
        }
      }} />
  );
}

/** A section heading. Pressing it renames the section. */
export function SectionTitle({ name, onRename }: { name: string; onRename: (name: string) => void }) {
  const [editing, setEditing] = useState(false);
  return (
    <h4 className="mt-4 text-[15px] font-semibold text-muted-foreground first:mt-2">
      {editing ? (
        <NameInput value={name} className="h-9 text-[15px] font-semibold md:text-[15px]" onDone={(next) => {
          setEditing(false);
          if (next !== name) onRename(next);
        }} />
      ) : (
        <button title="Переименовать раздел" onClick={() => setEditing(true)} className="min-h-9 text-left hover:text-foreground">{name}</button>
      )}
    </h4>
  );
}

const none = "-", fresh = "+";
export function SectionSelect({ value, sections, onChange }: { value: string; sections: string[]; onChange: (section: string) => void }) {
  const [naming, setNaming] = useState(false);
  if (naming) return <NameInput value="" className="h-10 w-44 text-[15px] md:text-[15px]" onDone={(name) => { setNaming(false); if (name) onChange(name); }} />;
  return (
    <Select value={value ? "s" + value : none} onValueChange={(v) => (v === fresh ? setTimeout(() => setNaming(true)) : onChange(v === none ? "" : v.slice(1)))}>
      <SelectTrigger aria-label="Раздел" className="h-10! min-w-0 max-w-44 border-transparent text-[15px] hover:bg-secondary dark:bg-transparent"><SelectValue /></SelectTrigger>
      <SelectContent position="popper" align="end">
        <SelectItem value={none} className="min-h-10 px-2.5 text-[15px]">Без раздела</SelectItem>
        {sections.map((s) => <SelectItem key={s} value={"s" + s} className="min-h-10 px-2.5 text-[15px]">{s}</SelectItem>)}
        <SelectSeparator />
        <SelectItem value={fresh} className="min-h-10 px-2.5 text-[15px]">Новый раздел</SelectItem>
      </SelectContent>
    </Select>
  );
}
