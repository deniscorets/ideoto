"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { LanguageDescription } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { highlightCode } from "@lezer/highlight";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { highlighter } from "@/lib/highlight";

function CodeBlock({ code, name }: { code: string; name?: string }) {
  const [parts, setParts] = useState<{ code: string; list: [string, string][] }>();
  useEffect(() => {
    let live = true;
    const found = name && LanguageDescription.matchLanguageName(languages, name, true);
    if (found) found.load().then(({ language }) => {
      const list: [string, string][] = [];
      highlightCode(code, language.parser.parse(code), highlighter, (text, classes) => list.push([text, classes]), () => list.push(["\n", ""]));
      if (live) setParts({ code, list });
    }).catch(() => {});
    return () => { live = false; };
  }, [code, name]);
  return <pre tabIndex={0}><code>{parts?.code === code ? parts.list.map(([text, classes], i) => (classes ? <span key={i} className={classes}>{text}</span> : text)) : code}</code></pre>;
}

// Where the list item around a checkbox starts in the text.
const Item = createContext<number | undefined>(undefined);
const Toggle = createContext<(at: number) => void>(() => {});
function Task({ checked }: { checked?: boolean }) {
  const at = useContext(Item), toggle = useContext(Toggle);
  return <input type="checkbox" aria-label="Выполнено" checked={!!checked} onChange={() => at !== undefined && toggle(at)} />;
}

const components: Components = {
  a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>,
  // Pictures from other sites are not loaded by themselves, they open on request.
  img: ({ src, alt }) => <a href={typeof src === "string" ? src : undefined} target="_blank" rel="noreferrer">{alt || "Картинка"}</a>,
  li: ({ node, className, children }) => <li className={className}><Item value={node?.position?.start.offset}>{children}</Item></li>,
  input: ({ checked }) => <Task checked={checked} />,
  pre: ({ node }) => {
    const code = node?.children[0];
    if (code?.type !== "element") return null;
    const name = String((code.properties.className as string[] | undefined)?.[0] ?? "").replace("language-", "");
    return <CodeBlock name={name} code={code.children.map((c) => (c.type === "text" ? c.value : "")).join("").replace(/\n$/, "")} />;
  },
  table: ({ children }) => <div className="memo-table" tabIndex={0}><table>{children}</table></div>,
};

/** Markdown as a finished page. Ticking a task changes the text. */
export default function MemoView({ text, onChange }: { text: string; onChange: (text: string) => void }) {
  const toggle = (at: number) => onChange(text.slice(0, at) + text.slice(at).replace(/\[([ xX])\]/, (_, mark) => (mark === " " ? "[x]" : "[ ]")));
  return <Toggle value={toggle}><div className="memo-view"><Markdown remarkPlugins={[remarkGfm]} components={components}>{text}</Markdown></div></Toggle>;
}
