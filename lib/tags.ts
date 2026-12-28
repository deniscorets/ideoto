import type { Entry, Memo } from "./data";

/** A tag is `#` and a word that starts with a letter, not inside a link or another word. */
export const tagPattern = () => /(?<![^\s([{,;«"'])#(\p{L}[\p{L}\p{N}_-]{0,39})(?![\p{L}\p{N}_-])/gu;
/** `#fff` and `#1c2026` are colours. */
export const isTag = (word: string) => !/^([\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(word);

/** Cuts a text into plain parts and tags. */
export function splitTags(text: string) {
  const parts: { text: string; tag?: string }[] = [];
  let at = 0;
  for (const m of text.matchAll(tagPattern())) {
    if (!isTag(m[1])) continue;
    if (m.index > at) parts.push({ text: text.slice(at, m.index) });
    parts.push({ text: m[0], tag: m[1].toLowerCase() });
    at = m.index + m[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

// Records are never changed in place, so what was found in one stays true for it.
const found = new WeakMap<Entry | Memo, string[]>();
export function tagsOf(item: Entry | Memo): string[] {
  let tags = found.get(item);
  if (!tags) {
    const texts = "title" in item ? [item.title, item.text, ...item.notes.map((n) => n.text)] : [item.text];
    // In code `#` means something else.
    tags = [...new Set(texts.filter((t) => t.includes("#")).flatMap((t) => splitTags(t.replace(/```[\s\S]*?(```|$)|`[^`\n]*`/g, " ")).flatMap((p) => p.tag ?? [])))];
    found.set(item, tags);
  }
  return tags;
}

/** All tags with the number of records and notes that have them, the most used first. */
export function countTags(items: (Entry | Memo)[]) {
  const counts = new Map<string, number>();
  for (const item of items) for (const tag of tagsOf(item)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].sort(([a, n], [b, m]) => m - n || a.localeCompare(b, "ru"));
}
