"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { syntaxHighlighting, syntaxTree } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { Compartment, EditorState, RangeSetBuilder } from "@codemirror/state";
import { Decoration, EditorView, keymap, MatchDecorator, placeholder, ViewPlugin, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { toast } from "sonner";
import { highlighter } from "@/lib/highlight";
import { maxMemo } from "@/lib/rules";
import { isTag, tagPattern } from "@/lib/tags";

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

const tagMark = Decoration.mark({ class: "hl-link" });
const tagFinder = new MatchDecorator({ regexp: tagPattern(), decoration: (m, view, at) => {
  for (let node: ReturnType<typeof syntaxTree>["topNode"] | null = syntaxTree(view.state).resolve(at, 1); node; node = node.parent) if (/Code|URL/.test(node.name)) return null;
  return isTag(m[1]) ? tagMark : null;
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
const languageOf = (on: boolean) => (on ? markdown({ base: markdownLanguage, codeLanguages: languages }) : []);

export default function MemoEditor({ value, isMarkdown, autoFocus, onChange }: { value: string; isMarkdown: boolean; autoFocus: boolean; onChange: (text: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(null);
  const changed = useEffectEvent(onChange);
  const start = useEffectEvent(() => {
    const v = new EditorView({
      parent: box.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          history(), keymap.of([...defaultKeymap, ...historyKeymap]), EditorView.lineWrapping, placeholder("Новая заметка"),
          language.of(languageOf(isMarkdown)), syntaxHighlighting(highlighter), looks, tagLooks,
          EditorView.contentAttributes.of({ "aria-label": "Текст заметки", spellcheck: "true", autocorrect: "on", autocapitalize: "sentences" }),
          EditorState.changeFilter.of((tr) => {
            if (tr.newDoc.length <= maxMemo || tr.newDoc.length <= tr.startState.doc.length) return true;
            toast.error("Заметка слишком длинная", { id: "memo-size" });
            return false;
          }),
          EditorView.updateListener.of((u) => { if (u.docChanged && !u.transactions.some((tr) => tr.isUserEvent("sync"))) changed(u.state.doc.toString()); }),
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
  // Text that came from another device.
  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value }, userEvent: "sync" });
  }, [value]);

  return <div ref={box} className="memo-editor" />;
}
