import { createRoot } from "react-dom/client";
import { IconServer2 } from "@tabler/icons-react";
import { LoginForm } from "@/app/login/login-form";
import { Button } from "@/components/ui/button";
import { Welcome } from "@/components/welcome";
import { Workspace } from "@/components/workspace";
import { toUser, type Workspace as Data } from "@/lib/data";
import { flush, unsaved } from "@/lib/sync";
import { app } from "./bridge";
import { screen, Servers } from "./servers";
import { news, Updates } from "./updates";
import "./app.css";

const root = createRoot(document.getElementById("root")!), over = createRoot(document.getElementById("over")!);

// On a Mac the page reaches under the window buttons, elsewhere the window has a frame.
if (!window.desktop) document.documentElement.dataset.shell = "mac";

// The web view does not hand over files in the body of a request, only plain bytes.
const send = window.fetch.bind(window);
window.fetch = async (input, init) => send(input, init?.body instanceof Blob ? { ...init, body: await init.body.arrayBuffer() } : init);

// Requests go to the chosen server through the app.
async function ask<T>(path: string): Promise<T | undefined> {
  const r = await fetch(path);
  if (r.status >= 500) throw new Error();
  return r.ok ? r.json() : undefined;
}

/** The list of servers over whatever is open. Cancelling leaves that as it was. */
let covered = false;
function cover(on: boolean) {
  covered = on;
  document.getElementById("root")!.inert = on;
  if (!on) over.render(null);
}
async function chooseServer() {
  const { servers, current } = await app({ do: "state" });
  cover(true);
  over.render(<Servers key={Date.now()} initial={servers} current={current} onClose={current ? () => cover(false) : undefined} />);
}

let retry: ReturnType<typeof setTimeout>;
function trouble(server: string, title: string) {
  root.render(
    <main className={screen}>
      <div className="flex flex-col items-center">
        <Welcome title={title} hint={server} />
        <div className="flex gap-2">
          <Button variant="secondary" onClick={chooseServer} className="h-11 px-4 text-[15px]">Другой сервер</Button>
          <Button onClick={start} className="h-11 px-4 text-[15px] font-semibold">Повторить</Button>
        </div>
      </div>
    </main>,
  );
  // Goes on by itself when the server is back.
  retry = setTimeout(start, 5000);
}

async function start() {
  clearTimeout(retry);
  const { servers, current, next } = await app({ do: "state" }), server = servers.find((s) => s.id === current)?.name;
  if (!server) return chooseServer();
  // The first answer can take a while: a slow server, or a system that asks for the password of its key store.
  const slow = document.getElementById("root")!.childElementCount ? undefined : setTimeout(() => root.render(<main className={screen}><Welcome title="Подключение…" hint={server} /></main>), 1000);
  try {
    const session = await ask<{ user: Parameters<typeof toUser>[0] } | null>("/api/auth/get-session");
    if (!session) {
      const setup = await ask<{ first: boolean; needsCode: boolean }>("/api/setup");
      const footer = <><IconServer2 className="size-5 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate">{server}</span><Button variant="ghost" onClick={chooseServer} className="-mr-2.5 h-9 px-2.5 text-[15px] font-normal text-tone hover:text-tone">Сменить</Button></>;
      root.render(<main className="grid min-h-dvh place-items-center bg-background px-4 py-14"><LoginForm first={!!setup?.first} needsCode={!!setup?.needsCode} footer={footer} /></main>);
      return;
    }
    const data = await ask<Data>("/api/data");
    if (!data?.memos || ![...data.entries, ...data.memos].every((x) => x.tags)) return trouble(server, "Обновите сервер, он слишком старый для этого приложения");
    root.render(<Workspace me={toUser(session.user)} initial={data} server={{ name: server, onChange: chooseServer, about: <Updates /> }} />);
    if (next) setTimeout(() => news(next), 500);
  } catch {
    trouble(server, "Сервер не отвечает");
  } finally {
    clearTimeout(slow);
  }
}
start();

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const nav = (name: string) => [...document.querySelectorAll<HTMLElement>("[role=navigation] button")].find((b) => (b.getAttribute("aria-label") ?? b.innerText).trim().startsWith(name));
const press = (label: string) => {
  const button = document.querySelector<HTMLElement>(`button[aria-label="${label}"]`);
  button?.click();
  return !!button;
};
const search = () => document.querySelector<HTMLInputElement>("[role=navigation] input[type=search]");
async function go(name: string) {
  const field = search();
  if (field?.value) {
    // Search results take the place of the lists.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "");
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await wait(60);
  }
  nav(name)?.click();
  await wait(120);
}

window.ideoto = {
  /** Saves the last edits. False if some could not be saved. */
  async flush() {
    // Some fields are saved when the cursor leaves them.
    (document.activeElement as HTMLElement | null)?.blur();
    await wait(30);
    await Promise.race([flush(), wait(5000)]);
    return !unsaved();
  },
  /** Commands of the app menu press the same buttons a person would. */
  async run(kind, name) {
    if (kind === "news") return void news(name);
    if (kind === "servers") return covered ? undefined : chooseServer();
    if (covered) cover(false);
    if (kind === "search") {
      search()?.focus();
      search()?.select();
    } else if (kind === "go") await go(name);
    else if (kind === "memo") {
      if (press("Новая заметка")) return;
      await go("Заметки");
      press("Новая заметка");
    } else if (kind === "entry") {
      if (press("Новая запись")) return;
      const line = document.querySelector<HTMLElement>('input[aria-label="Новая идея"]');
      if (line) return line.focus();
      // The button is hidden while a record is open.
      dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      await wait(120);
      if (press("Новая запись")) return;
      await go("Идеи");
      press("Новая запись");
    }
  },
};
