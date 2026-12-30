import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import { EditorSelection, type ChangeSpec, type EditorState, type Line, type TransactionSpec } from "@codemirror/state";
import type { SyntaxNode } from "@lezer/common";

// What the formatting buttons of a note do. Every command gives one step that can be undone.

export type Style = "bold" | "italic" | "strike";
export type Block = "bullet" | "ordered" | "task" | "quote" | "code";
/** What the cursor stands in. */
export type Format = Record<Style | Block, boolean> & { heading: 0 | 1 | 2 | 3 };

const marks: Record<Style, { node: string; mark: string }> = { bold: { node: "StrongEmphasis", mark: "**" }, italic: { node: "Emphasis", mark: "*" }, strike: { node: "Strikethrough", mark: "~~" } };
const treeOf = (s: EditorState) => ensureSyntaxTree(s, s.selection.main.to, 100) ?? syntaxTree(s);

/** The nearest node of the kind that holds the whole range. A cursor just outside of it does not count. */
function around(s: EditorState, from: number, to: number, fits: (name: string) => boolean) {
  for (const side of [1, -1] as const) {
    for (let n: SyntaxNode | null = treeOf(s).resolveInner(from, side); n; n = n.parent) {
      if (fits(n.name) && n.from <= from && n.to >= to && (from !== to || (n.from < from && n.to > to))) return n;
    }
  }
}
const fenceAt = (s: EditorState, line: Line) => around(s, line.from, line.to, (n) => n === "FencedCode") ?? (line.length ? undefined : around(s, line.from, line.from, (n) => n === "FencedCode"));

/** Marks put around the cursor with nothing between them yet: Markdown does not take them for a style. */
function emptyMarks(s: EditorState, at: number, style: Style) {
  const char = marks[style].mark[0], line = s.doc.lineAt(at), text = line.text, i = at - line.from;
  let n = 0;
  while (text[i - 1 - n] === char && text[i + n] === char) n++;
  return style === "italic" ? n % 2 === 1 : n >= 2;
}

const itemMark = /^(\s*)(?:([-*+])(?:\s+\[[ xX]\](?=\s|$))?|(\d{1,9})[.)])(?:\s+|$)/, headingMark = /^\s{0,3}#{1,6}(?:\s+|$)/, quoteMark = /^\s{0,3}>\s?/;
const kindOf = (text: string): "bullet" | "ordered" | "task" | undefined => { const m = itemMark.exec(text); return !m ? undefined : m[3] ? "ordered" : m[0].includes("[") ? "task" : "bullet"; };
/** The line without the mark of a quote, and the length of that mark. */
const inQuote = (text: string) => { const q = quoteMark.exec(text)?.[0].length ?? 0; return { q, rest: text.slice(q) }; };

/** Lines of the selection. A line where it only ends is left out. */
function linesOf(s: EditorState) {
  const { from, to } = s.selection.main, lines: Line[] = [];
  for (let line = s.doc.lineAt(from); ; line = s.doc.line(line.number + 1)) {
    if (line.from < to || !lines.length) lines.push(line);
    if (line.to >= to || line.number === s.doc.lines) return lines;
  }
}
/** Those a mark can be put on: with text and outside of code, or the only empty one. */
function markable(s: EditorState) {
  const lines = linesOf(s).filter((l) => !fenceAt(s, l));
  return lines.length === 1 ? lines : lines.filter((l) => l.text.trim());
}

export function formatOf(s: EditorState): Format {
  const { from, to } = s.selection.main, lines = markable(s), code = !!around(s, from, to, (n) => n === "FencedCode") || !lines.length;
  const has = (style: Style) => (from === to && emptyMarks(s, from, style)) || (!code && !!around(s, from, to, (n) => n === marks[style].node));
  const every = (test: (text: string) => boolean) => !code && lines.every((l) => test(l.text));
  const underlined = around(s, lines[0]?.from ?? from, lines[0]?.to ?? from, (n) => n.startsWith("SetextHeading"));
  const level = code ? 0 : underlined ? Number(underlined.name.slice(-1)) : (/^\s{0,3}(#{1,3})(?:\s|$)/.exec(inQuote(lines[0].text).rest)?.[1].length ?? 0);
  return {
    bold: has("bold"), italic: has("italic"), strike: has("strike"), code, heading: level as Format["heading"],
    bullet: every((t) => kindOf(inQuote(t).rest) === "bullet"), ordered: every((t) => kindOf(inQuote(t).rest) === "ordered"), task: every((t) => kindOf(inQuote(t).rest) === "task"), quote: every((t) => quoteMark.test(t)),
  };
}

/** The cursor stays with its text: after a mark put right where it stands. */
function step(s: EditorState, specs: ChangeSpec[]): TransactionSpec {
  const changes = s.changes(specs), { anchor, head } = s.selection.main;
  return { changes, selection: EditorSelection.single(changes.mapPos(anchor, 1), changes.mapPos(head, 1)), userEvent: "input", scrollIntoView: true };
}

export function toggleStyle(s: EditorState, style: Style): TransactionSpec | undefined {
  const { node, mark } = marks[style], size = mark.length;
  let { from, to } = s.selection.main;
  const unwrap = (n: SyntaxNode): ChangeSpec[] => [n.firstChild!, n.lastChild!].map((m) => ({ from: m.from, to: m.to }));
  // Four ~ with nothing between them look like the start of a code block, so these go first.
  if (from === to && emptyMarks(s, from, style)) return { changes: { from: from - size, to: from + size }, userEvent: "input" };
  if (around(s, from, to, (n) => n === "FencedCode")) return;
  if (from === to) {
    const n = around(s, from, to, (x) => x === node);
    if (n) return step(s, unwrap(n));
    const word = s.wordAt(from);
    // Inside a word the whole word is meant.
    if (!word || word.from === from || word.to === from) return { changes: { from, insert: mark + mark }, selection: EditorSelection.cursor(from + size), userEvent: "input" };
    ({ from, to } = word);
  }

  // A style cannot go over the end of a paragraph or an item, so every line gets its own marks.
  const parts: { from: number; to: number; on?: SyntaxNode }[] = [];
  for (const line of linesOf(s)) {
    if (fenceAt(s, line)) continue;
    const { q, rest } = inQuote(line.text), start = line.from + q + (headingMark.exec(rest) ?? itemMark.exec(rest) ?? [""])[0].length;
    let a = Math.max(from, start), b = Math.min(to, line.to);
    while (a < b && /\s/.test(s.sliceDoc(a, a + 1))) a++;
    while (b > a && /\s/.test(s.sliceDoc(b - 1, b))) b--;
    if (a < b) parts.push({ from: a, to: b, on: around(s, a, b, (n) => n === node) });
  }
  if (!parts.length) return;
  if (parts.every((p) => p.on)) return step(s, [...new Map(parts.map((p) => [p.on!.from, p.on!])).values()].flatMap(unwrap));

  const specs: ChangeSpec[] = [];
  let first = Infinity, last = 0;
  for (const p of parts) {
    if (p.on) { first = Math.min(first, p.from); last = Math.max(last, p.to); continue; }
    // Pieces that already have the style join the new one.
    treeOf(s).iterate({ from: p.from, to: p.to, enter: (n) => {
      if (n.name !== node || n.to <= p.from || n.from >= p.to) return;
      specs.push(...unwrap(n.node));
      p.from = Math.min(p.from, n.from);
      p.to = Math.max(p.to, n.to);
    } });
    specs.push({ from: p.from, insert: mark }, { from: p.to, insert: mark });
    first = Math.min(first, p.from);
    last = Math.max(last, p.to);
  }
  const changes = s.changes(specs), cursor = s.selection.main.empty;
  // The marks stay outside of the selection, so the next button works on the same text.
  return { changes, selection: cursor ? EditorSelection.cursor(changes.mapPos(s.selection.main.head, 1)) : EditorSelection.single(changes.mapPos(first, 1), changes.mapPos(last, -1)), userEvent: "input", scrollIntoView: true };
}

export function setHeading(s: EditorState, level: 0 | 1 | 2 | 3): TransactionSpec | undefined {
  const specs: ChangeSpec[] = [];
  for (const line of markable(s)) {
    const { q, rest } = inQuote(line.text), at = line.from + q, old = headingMark.exec(rest)?.[0] ?? (level ? itemMark.exec(rest)?.[0] : "") ?? "";
    specs.push({ from: at, to: at + old.length, insert: level ? "#".repeat(level) + " " : "" });
    // A heading can also be made by a line of === or --- under it.
    const under = around(s, line.from, line.to, (n) => n.startsWith("SetextHeading"))?.lastChild;
    if (under && under.from > line.to) { const l = s.doc.lineAt(under.from); if (s.doc.lineAt(l.from - 1).number === line.number) specs.push({ from: l.from - 1, to: l.to }); }
  }
  return specs.length ? step(s, specs) : undefined;
}

const plain = (text: string) => !!text.trim() && !kindOf(text) && !headingMark.test(text) && !quoteMark.test(text) && !/^\s*(```|~~~)/.test(text);
/** Text right after a list or a quote would become a part of it, so an empty line is put between them. */
function apart(s: EditorState, lines: Line[], off: boolean, was: (text: string) => boolean): ChangeSpec[] {
  const first = lines[0], last = lines[lines.length - 1], specs: ChangeSpec[] = [];
  if (off && first.number > 1 && was(s.doc.line(first.number - 1).text)) specs.push({ from: first.from, insert: "\n" });
  if (!off && last.number < s.doc.lines && plain(s.doc.line(last.number + 1).text)) specs.push({ from: last.to, insert: "\n" });
  return specs;
}

export function toggleBlock(s: EditorState, kind: Exclude<Block, "code">): TransactionSpec | undefined {
  const lines = markable(s);
  if (!lines.length) return;
  const off = formatOf(s)[kind], specs = apart(s, lines, off, kind === "quote" ? (t) => quoteMark.test(t) : (t) => !!kindOf(t));
  if (kind === "quote") {
    // Empty lines between the chosen ones belong to the quote too.
    for (let n = lines[0].number; n <= lines[lines.length - 1].number; n++) {
      const line = s.doc.line(n), { q } = inQuote(line.text);
      if (off) specs.push({ from: line.from, to: line.from + q });
      else if (!q) specs.push({ from: line.from, insert: line.length || lines.length === 1 ? "> " : ">" });
    }
    return moved(s, specs);
  }
  const counts = new Map<number, number>(), above = lines[0].number > 1 ? itemMark.exec(inQuote(s.doc.line(lines[0].number - 1).text).rest) : null;
  if (above?.[3]) counts.set(above[1].length, Number(above[3]));
  for (const line of lines) {
    const { q, rest } = inQuote(line.text), item = itemMark.exec(rest), at = line.from + q, indent = item?.[1] ?? "";
    const old = item?.[0] ?? headingMark.exec(rest)?.[0] ?? "";
    for (const depth of counts.keys()) if (depth > indent.length) counts.delete(depth);
    const n = (counts.get(indent.length) ?? 0) + 1;
    counts.set(indent.length, n);
    if (!off && kindOf(rest) === kind) continue;
    specs.push({ from: at, to: at + old.length, insert: off ? "" : indent + { bullet: "- ", ordered: n + ". ", task: "- [ ] " }[kind] });
  }
  return moved(s, specs);
}
/** Like `step`, but an empty line put after the text does not carry the cursor away. */
function moved(s: EditorState, specs: ChangeSpec[]): TransactionSpec {
  const all = step(s, specs), { anchor, head } = s.selection.main, changes = s.changes(specs);
  const at = (pos: number) => { const line = s.doc.lineAt(pos), to = changes.mapPos(pos, 1); return pos === line.to && line.length && changes.mapPos(pos, -1) < to && s.sliceDoc(pos, pos + 1) === "\n" && !linesOf(s).some((l) => l.from === pos) ? changes.mapPos(pos, -1) : to; };
  return { ...all, selection: EditorSelection.single(at(anchor), at(head)) };
}

export function toggleCode(s: EditorState): TransactionSpec {
  const lines = linesOf(s), first = lines[0], last = lines[lines.length - 1], block = around(s, first.from, last.to, (n) => n === "FencedCode") ?? fenceAt(s, first);
  if (block) {
    const open = s.doc.lineAt(block.from), end = s.doc.lineAt(block.to), closed = end.number > open.number && block.lastChild?.name === "CodeMark";
    if (closed && end.number === open.number + 1) return step(s, [{ from: open.from, to: end.to }]);
    return step(s, [{ from: open.from, to: Math.min(open.to + 1, s.doc.length) }, ...(closed ? [{ from: end.from - 1, to: end.to }] : [])]);
  }
  const text = s.sliceDoc(first.from, last.to), longest = Math.max(2, ...[...text.matchAll(/`{3,}/g)].map((m) => m[0].length)), fence = "`".repeat(longest + 1);
  const changes = s.changes([{ from: first.from, insert: fence + "\n" }, { from: last.to, insert: "\n" + fence }]), shift = (pos: number) => Math.max(first.from, Math.min(last.to, pos)) + fence.length + 1;
  return { changes, selection: EditorSelection.single(shift(s.selection.main.anchor), shift(s.selection.main.head)), userEvent: "input", scrollIntoView: true };
}
