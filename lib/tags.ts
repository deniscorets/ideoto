import type { Entry, Memo } from "./data";

/** A tag is `#` and a word that starts with a letter, not inside a link or another word. */
export const tagPattern = () => /(?<![^\s([{,;«"'])#(\p{L}[\p{L}\p{N}_-]{0,39})(?![\p{L}\p{N}_-])/gu;
/** `#fff` and `#1c2026` are colours. */
export const isTag = (word: string) => !/^([\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(word);

const code = /```[\s\S]*?(?:```|$)|`[^`\n]*`/g;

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
/** Tags written in the words of a record, its comments or a note. */
export function writtenTags(item: Entry | Memo): string[] {
  let tags = found.get(item);
  if (!tags) {
    const texts = "title" in item ? [item.title, item.text, ...item.notes.map((n) => n.text)] : [item.text];
    // In code `#` means something else.
    tags = [...new Set(texts.filter((t) => t.includes("#")).flatMap((t) => splitTags(t.replace(code, " ")).flatMap((p) => p.tag ?? [])))];
    found.set(item, tags);
  }
  return tags;
}
export const tagsOf = (item: Entry | Memo) => [...new Set([...item.tags, ...writtenTags(item)])];
/** Tags that have to be shown next to the text, because they are not in it. */
export const looseTags = (item: Entry | Memo) => item.tags.filter((t) => !writtenTags(item).includes(t));

/** All tags with the number of records and notes that have them, the most used first. */
export function countTags(items: (Entry | Memo)[]) {
  const counts = new Map<string, number>();
  for (const item of items) for (const tag of tagsOf(item)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].sort(([a, n], [b, m]) => m - n || a.localeCompare(b, "ru"));
}

/** Makes a tag out of what was typed, or nothing if it cannot be one. */
export function toTag(input: string) {
  const word = input.replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "").toLowerCase();
  const [part, ...more] = splitTags("#" + word);
  return more.length ? undefined : part?.tag;
}
export function dropTag(text: string, tag: string) {
  const clean = (t: string) => t.replace(tagPattern(), (all, word: string) => (word.toLowerCase() === tag && isTag(word) ? "\0" : all)).replace(/[ \t]*\0/g, "");
  let out = "", at = 0;
  for (const m of text.matchAll(code)) {
    out += clean(text.slice(at, m.index)) + m[0];
    at = m.index + m[0].length;
  }
  out += clean(text.slice(at));
  return out === text ? text : out.trimEnd();
}

/** Their looks are in globals.css, under `data-tone`. */
export const tagTones = 12;
/** Every tag keeps the colour it has, the others get those that are used least. */
export function giveTones(known: Record<string, number>, tags: string[]) {
  const used = Array<number>(tagTones).fill(0), tones: Record<string, number> = {};
  for (const t of tags) if (Object.hasOwn(known, t)) used[(tones[t] = known[t])]++;
  for (const t of tags) if (!Object.hasOwn(tones, t)) used[(tones[t] = used.indexOf(Math.min(...used)))]++;
  return tones;
}
/** The colour of a tag, also of one that is still being typed. */
export const toneOfTag = (tones: Record<string, number>, tag: string) => (Object.hasOwn(tones, tag) ? tones[tag] : giveTones(tones, [...Object.keys(tones), tag])[tag]);
