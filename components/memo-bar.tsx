"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IconBold, IconCheck, IconChevronDown, IconCode, IconHeading, IconItalic, IconKeyboardHide, IconList, IconListCheck, IconListNumbers, IconQuote, IconStrikethrough, type Icon } from "@tabler/icons-react";
import type { EditorState, TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { setHeading, toggleBlock, toggleCode, toggleStyle, type Format } from "@/lib/markdown-edit";
import { cn } from "@/lib/utils";

const apple = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const headings = [[1, "Большой", "text-[22px] font-bold"], [2, "Заголовок", "text-[19px] font-bold"], [3, "Подзаголовок", "text-[16px] font-bold"], [0, "Обычный текст", "text-[15px]"]] as const;
const styles = [["bold", "Полужирный", IconBold, "B"], ["italic", "Курсив", IconItalic, "I"], ["strike", "Зачёркнутый", IconStrikethrough, ""]] as const;
const lists = [["bullet", "Список с точками", IconList], ["ordered", "Список с номерами", IconListNumbers], ["task", "Список дел", IconListCheck]] as const;

type Command = (s: EditorState) => TransactionSpec | undefined;
const look = "flex shrink-0 items-center justify-center rounded-[9px] text-foreground/80 outline-none hover:bg-foreground/8 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-35 disabled:hover:bg-transparent";
const lit = "bg-tone/15 text-tone hover:bg-tone/20";
// A press on the panel must not take the cursor, and with it the keyboard of a phone, away from the text.
const keep = (e: React.SyntheticEvent) => e.preventDefault();

function Tool({ name, icon: I, on, keys, off, big, onPress }: { name: string; icon: Icon; on?: boolean; keys?: string; off?: boolean; big?: boolean; onPress: () => void }) {
  return (
    <button type="button" aria-label={name} aria-pressed={on} aria-keyshortcuts={keys && (apple ? "Meta+" : "Control+") + keys} title={name + (keys ? (apple ? `, ⌘${keys}` : `, Ctrl+${keys}`) : "")} disabled={off} onMouseDown={keep} onClick={onPress} className={cn(look, big ? "size-11" : "size-10", on && lit)}>
      <I className="size-[21px]" />
    </button>
  );
}

function Menu({ name, trigger, view, side, children }: { name: string; trigger: ReactNode; view: EditorView; side: "top" | "bottom"; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild onMouseDown={keep}>{trigger}</PopoverTrigger>
      <PopoverContent side={side} align="start" collisionPadding={8} aria-label={name} onMouseDown={keep} onOpenAutoFocus={(e) => { if (view.hasFocus) e.preventDefault(); }} onCloseAutoFocus={(e) => { if (view.hasFocus) e.preventDefault(); }} className="w-[290px] gap-0 p-1.5">
        {children(() => setOpen(false))}
      </PopoverContent>
    </Popover>
  );
}
const choice = "flex min-h-11 w-full items-center gap-3 rounded-md px-2.5 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none aria-pressed:bg-accent";
const Line = () => <span aria-hidden className="mx-1 h-[22px] w-px shrink-0 bg-foreground/15" />;

// The part of the screen above the keyboard of a phone. Fixed elements do not move with it by themselves.
const watchScreen = (tell: () => void) => {
  const v = window.visualViewport;
  for (const e of ["resize", "scroll"]) v?.addEventListener(e, tell);
  addEventListener("resize", tell);
  return () => { for (const e of ["resize", "scroll"]) v?.removeEventListener(e, tell); removeEventListener("resize", tell); };
};
export const screenBottom = () => { const v = window.visualViewport; return v ? Math.round(v.offsetTop + v.height) : innerHeight; };
const useScreenBottom = () => useSyncExternalStore(watchScreen, screenBottom, () => 0);
/** Something as high as a keyboard covers the page. There is none with a keyboard of its own or before it opens. */
const hasKeyboard = () => { const v = window.visualViewport; return !!v && document.documentElement.clientHeight - v.height * v.scale > 120; };
const useKeyboard = () => useSyncExternalStore(watchScreen, hasKeyboard, () => false);

/** Formatting of a Markdown note: above the text, or on the keyboard of a phone while the text is being written. */
export function MemoBar({ view, format: f, wide, writing }: { view: EditorView; format: Format; wide: boolean; writing: boolean }) {
  const keyboard = useKeyboard();
  const run = (command: Command) => { const step = command(view.state); if (step) view.dispatch(step); view.focus(); };
  const title = headings.find(([level]) => level === f.heading)![1];
  const styleTools = styles.map(([id, name, icon, keys]) => <Tool key={id} name={name} icon={icon} keys={keys} on={f[id]} off={f.code} big={!wide} onPress={() => run((s) => toggleStyle(s, id))} />);
  const blockTools = <><Tool name="Цитата" icon={IconQuote} on={f.quote} off={f.code} big={!wide} onPress={() => run((s) => toggleBlock(s, "quote"))} /><Tool name="Блок кода" icon={IconCode} on={f.code} big={!wide} onPress={() => run(toggleCode)} /></>;
  const headingMenu = (trigger: ReactNode) => (
    <Menu name="Заголовок" view={view} side={wide ? "bottom" : "top"} trigger={trigger}>
      {(close) => headings.map(([level, name, size]) => (
        <button key={level} type="button" aria-pressed={f.heading === level} onClick={() => { close(); run((s) => setHeading(s, level)); }} className={choice}>
          <span className={cn("flex-1", size)}>{name}</span><span aria-hidden className="font-(family-name:--code-font) text-[14px] text-muted-foreground">{"#".repeat(level)}</span><IconCheck aria-hidden className={cn("size-5 text-tone", f.heading !== level && "invisible")} />
        </button>
      ))}
    </Menu>
  );

  if (wide) {
    return (
      <div className="memo-bar sticky top-0 z-10 mb-2 bg-background py-2">
        <div role="toolbar" aria-label="Форматирование" className="flex flex-wrap items-center gap-0.5 rounded-xl bg-secondary p-1">
          {headingMenu(<button type="button" aria-label={"Заголовок: " + title} disabled={f.code} className={cn(look, "h-10 gap-1.5 px-2.5 text-[15px] font-medium data-[state=open]:bg-foreground/8")}>{title} <IconChevronDown className="size-[17px] text-muted-foreground" /></button>)}
          <Line />{styleTools}<Line />
          {lists.map(([id, name, icon]) => <Tool key={id} name={name} icon={icon} on={f[id]} off={f.code} onPress={() => run((s) => toggleBlock(s, id))} />)}
          <Line />{blockTools}
        </div>
      </div>
    );
  }
  if (!writing) return null;
  const list = lists.find(([id]) => f[id]), ListIcon = list?.[2] ?? IconList;
  return createPortal(
    <PhoneBar>
      {headingMenu(<button type="button" aria-label={"Заголовок: " + title} disabled={f.code} className={cn(look, "size-11", !!f.heading && lit)}><IconHeading className="size-[21px]" /></button>)}
      {styleTools}
      <Menu name="Список" view={view} side="top" trigger={<button type="button" aria-label={"Список" + (list ? ": " + list[1] : "")} disabled={f.code} className={cn(look, "size-11", list && lit)}><ListIcon className="size-[21px]" /></button>}>
        {(close) => lists.map(([id, name, I]) => <button key={id} type="button" aria-pressed={f[id]} onClick={() => { close(); run((s) => toggleBlock(s, id)); }} className={cn(choice, "text-[16px]")}><I aria-hidden className="size-[21px] text-muted-foreground" /><span className="flex-1">{name}</span><IconCheck aria-hidden className={cn("size-5 text-tone", !f[id] && "invisible")} /></button>)}
      </Menu>
      {blockTools}
      {keyboard && <><Line /><Tool name="Убрать клавиатуру" icon={IconKeyboardHide} big onPress={() => view.contentDOM.blur()} /></>}
    </PhoneBar>,
    document.body,
  );
}

const phoneBar = "phone-bar";
export const phoneBarHeight = () => document.getElementById(phoneBar)?.offsetHeight ?? 0;
function PhoneBar({ children }: { children: ReactNode }) {
  const bottom = useScreenBottom(), keyboard = useKeyboard();
  // Without a keyboard the panel lies in the rounded corners of the screen, so its buttons keep away from them.
  return <div id={phoneBar} role="toolbar" aria-label="Форматирование" onMouseDown={keep} style={keyboard ? { top: bottom } : { bottom: 0 }} className={cn("fixed inset-x-0 z-40 flex items-center justify-between border-t border-border bg-sidebar py-1", keyboard ? "-translate-y-full px-1" : "px-5 pb-[max(0.5rem,env(safe-area-inset-bottom))]")}>{children}</div>;
}
