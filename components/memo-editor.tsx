"use client";

import { useContext, useEffect, useEffectEvent, useRef, useState } from "react";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { syntaxHighlighting, syntaxTree } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { Compartment, EditorState, Facet, RangeSetBuilder } from "@codemirror/state";
import { Decoration, EditorView, keymap, MatchDecorator, placeholder, ViewPlugin, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { toast } from "sonner";
import { highlighter } from "@/lib/highlight";
import { formatOf, toggleStyle, type Format, type Style } from "@/lib/markdown-edit";
import { maxMemo } from "@/lib/rules";
import { isTag, tagPattern, toneOfTag } from "@/lib/tags";
import { MemoBar, phoneBarHeight, screenBottom } from "./memo-bar";
import { TagTones } from "./tags";

const titleLine = Decoration.line({ class: "cm-title" }), codeLine = Decoration.line({ class: "cm-code" });
function lineLooks(view: EditorView) {
  const code = new Set<number>(), builder = new RangeSetBuilder<Decoration>(), { doc } = view.state;
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(view.state).iterate({ from, to, enter: (node) => {
      if (node.name !== "FencedCode" && node.name !== "CodeBlock") return;
      for (let n = doc.lineAt(node.from).number; n <= doc.lineAt(node.to).number; n++) code.add(n);
      return false;
    } });
  }
  const lines = [...code].sort((a, b) => a - b);
  if (lines[0] !== 1) builder.add(0, 0, titleLine);
  for (const n of lines) builder.add(doc.line(n).from, doc.line(n).from, codeLine);
  return builder.finish();
}
const looks = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  constructor(view: EditorView) { this.decorations = lineLooks(view); }
  update(u: ViewUpdate) {
    if (u.docChanged || u.viewportChanged || syntaxTree(u.state) !== syntaxTree(u.startState)) this.decorations = lineLooks(u.view);
  }
}, { decorations: (v) => v.decorations });

const tagTones = Facet.define<React.RefObject<Record<string, number>>>();
const tagFinder = new MatchDecorator({ regexp: tagPattern(), decoration: (m, view, at) => {
  for (let node: ReturnType<typeof syntaxTree>["topNode"] | null = syntaxTree(view.state).resolve(at, 1); node; node = node.parent) if (/Code|URL/.test(node.name)) return null;
  return isTag(m[1]) ? Decoration.mark({ class: "tag-ink", attributes: { "data-tone": String(toneOfTag(view.state.facet(tagTones)[0].current, m[1].toLowerCase())) } }) : null;
} });
const tagLooks = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  constructor(view: EditorView) { this.decorations = tagFinder.createDeco(view); }
  update(u: ViewUpdate) {
    // A new syntax tree can turn text into code and back.
    this.decorations = syntaxTree(u.state) !== syntaxTree(u.startState) ? tagFinder.createDeco(u.view) : tagFinder.updateDeco(u, this.decorations);
  }
}, { decorations: (v) => v.decorations });

const language = new Compartment();
// The sidebar listens to the same keys, so they go no further.
const styleKeys = keymap.of(([["Mod-b", "bold"], ["Mod-i", "italic"]] as [string, Style][]).map(([key, style]) => ({ key, stopPropagation: true, preventDefault: true, run: (v: EditorView) => { const step = toggleStyle(v.state, style); if (step) v.dispatch(step); return true; } })));

/** Keeps the line being written above the panel, which lies on the keyboard of a phone. */
function lift(v: EditorView) {
  const at = v.hasFocus && v.coordsAtPos(v.state.selection.main.head), page = v.dom.closest("main");
  const under = at && page ? at.bottom + 12 - (screenBottom() - phoneBarHeight()) : 0;
  if (under > 0) page!.scrollTop += under;
}
const languageOf = (on: boolean) => (on ? [markdown({ base: markdownLanguage, codeLanguages: languages }), styleKeys] : []);

export default function MemoEditor({ value, isMarkdown, autoFocus, wide, onChange }: { value: string; isMarkdown: boolean; autoFocus: boolean; wide: boolean; onChange: (text: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(null);
  const [bar, setBar] = useState<{ view: EditorView; format: Format; writing: boolean }>();
  const tones = useContext(TagTones), latest = useRef(tones);
  useEffect(() => { latest.current = tones; }, [tones]);
  const changed = useEffectEvent(onChange);
  const looked = useEffectEvent((v: EditorView) => {
    const next = { view: v, format: formatOf(v.state), writing: v.hasFocus };
    setBar((old) => (old?.view === v && old.writing === next.writing && JSON.stringify(old.format) === JSON.stringify(next.format) ? old : next));
  });
  const start = useEffectEvent(() => {
    const v = new EditorView({
      parent: box.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          language.of(languageOf(isMarkdown)), history(), keymap.of([...defaultKeymap, ...historyKeymap]), EditorView.lineWrapping, placeholder("Новая заметка"),
          syntaxHighlighting(highlighter), looks, tagTones.of(latest), tagLooks,
          EditorView.contentAttributes.of({ "aria-label": "Текст заметки", spellcheck: "true", autocorrect: "on", autocapitalize: "sentences" }),
          // The panel lies over the upper edge of a wide page.
          EditorView.scrollMargins.of(() => ({ top: wide && isMarkdown ? 90 : 0 })),
          EditorState.changeFilter.of((tr) => {
            if (tr.newDoc.length <= maxMemo || tr.newDoc.length <= tr.startState.doc.length) return true;
            toast.error("Заметка слишком длинная", { id: "memo-size" });
            return false;
          }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged && !u.transactions.some((tr) => tr.isUserEvent("sync"))) changed(u.state.doc.toString());
            if (u.transactions.length || u.focusChanged) looked(u.view);
          }),
        ],
      }),
    });
    if (autoFocus) v.focus();
    return v;
  });

  useEffect(() => {
    const v = start();
    view.current = v;
    return () => v.destroy();
  }, []);
  useEffect(() => { view.current?.dispatch({ effects: language.reconfigure(languageOf(isMarkdown)) }); }, [isMarkdown]);
  // Text changed outside the editor: on another device or when a tag is taken off.
  useEffect(() => {
    const v = view.current;
    const old = v?.state.doc.toString();
    if (!v || old === undefined || old === value) return;
    // Only the part that differs is replaced, so the cursor stays where it was.
    const most = Math.min(old.length, value.length);
    let from = 0, end = 0;
    while (from < most && old[from] === value[from]) from++;
    while (end < most - from && old[old.length - 1 - end] === value[value.length - 1 - end]) end++;
    v.dispatch({ changes: { from, to: old.length - end, insert: value.slice(from, value.length - end) }, userEvent: "sync" });
  }, [value]);

  const phone = isMarkdown && !wide && !!bar?.writing;
  useEffect(() => {
    const v = bar?.view, screen = window.visualViewport;
    if (!phone || !v) return;
    const raise = () => lift(v);
    raise();
    screen?.addEventListener("resize", raise);
    return () => screen?.removeEventListener("resize", raise);
  }, [phone, bar?.view]);
  useEffect(() => { if (phone && bar) lift(bar.view); }, [phone, bar, value]);

  return (
    <>
      {isMarkdown && bar && <MemoBar {...bar} wide={wide} />}
      <div ref={box} className="memo-editor" />
      {/* Room to scroll the last lines above the keyboard. */}
      {phone && <div aria-hidden className="h-[45dvh]" />}
    </>
  );
}
