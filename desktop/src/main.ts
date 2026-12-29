import { join } from "node:path";
import { app, BaseWindow, dialog, ipcMain, Menu, nativeTheme, screen, shell, WebContentsView, type MenuItemConstructorOptions, type WebContents } from "electron";
import { declare, home, serve } from "./backend";
import { findServer, nameOf, Problem, Settings, storageOf, type Server } from "./servers";
import { updates } from "./updates";

const lists = ["Обзор", "Сроки", "В работе", "Правки", "В планах", "Идеи", "Когда-нибудь", "Готово", "Заметки"];
type Message = { do: string; id?: string; address?: string };

declare();
if (process.platform === "win32") app.setAppUserModelId("name.corets.ideoto");
if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(start);

let settings: Settings, window: BaseWindow, leaving = false, asking = false;
let page: { view: WebContentsView; server?: Server } | undefined;

function start() {
  settings = new Settings();
  const { bounds, maximized } = settings.data;
  const seen = bounds && screen.getAllDisplays().some(({ workArea: a }) => bounds.x < a.x + a.width - 100 && bounds.x + bounds.width > a.x + 100 && bounds.y >= a.y - 10 && bounds.y < a.y + a.height - 100);
  window = new BaseWindow({ width: 1180, height: 800, ...(seen && bounds), minWidth: 480, minHeight: 480, title: "Ideoto", icon: join(app.getAppPath(), "icon.png"), autoHideMenuBar: true, backgroundColor: background() });
  if (maximized) window.maximize();
  for (const event of ["resize", "maximize", "unmaximize", "enter-full-screen", "leave-full-screen"] as const) window.on(event as "resize", fit);
  window.on("focus", () => { page?.view.webContents.focus(); look(); });
  window.on("app-command", (_e, command) => { if (command === "browser-backward") back(); });
  window.on("close", (event) => {
    settings.save({ bounds: window.getNormalBounds(), maximized: window.isMaximized() });
    if (leaving) return;
    event.preventDefault();
    leave().then((ok) => { if (ok) quit(); });
  });
  window.on("closed", () => app.quit());
  app.on("second-instance", show);
  app.on("before-quit", (event) => {
    if (leaving || window.isDestroyed()) return;
    event.preventDefault();
    window.close();
  });
  ipcMain.handle("app", (event, message: Message) => {
    if (event.sender !== page?.view.webContents || !event.senderFrame?.url.startsWith(home)) throw new Error("Unknown page");
    return answer(message);
  });
  ipcMain.on("theme", (event, theme) => {
    if (event.sender !== page?.view.webContents) return;
    nativeTheme.themeSource = theme === "light" || theme === "dark" ? theme : "system";
  });
  nativeTheme.on("updated", () => { window.setBackgroundColor(background()); page?.view.setBackgroundColor(background()); });
  connect(settings.current);
  look();
  setInterval(look, 3600e3);
}
const background = () => (nativeTheme.shouldUseDarkColors ? "#17191c" : "#ffffff");

function fit() {
  const { width, height } = window.getContentBounds();
  page?.view.setBounds({ x: 0, y: 0, width, height });
}
function show() {
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}
function quit() {
  leaving = true;
  window.close();
}

// Servers

/** Shows the workspace of a server, or the choice of one. */
function connect(server?: Server) {
  if (server) settings.save({ current: server.id });
  window.setTitle(server ? "Ideoto: " + nameOf(server) : "Ideoto");
  const old = page?.view, storage = storageOf(server);
  serve(storage, server);
  storage.setPermissionRequestHandler((_page, permission, done) => done(permission === "clipboard-sanitized-write"));
  const view = new WebContentsView({ webPreferences: { session: storage, preload: join(app.getAppPath(), "preload.js"), sandbox: true, contextIsolation: true, spellcheck: process.platform !== "linux" } });
  page = { view, server };
  view.setBackgroundColor(background());
  watch(view.webContents);
  window.contentView.addChildView(view);
  fit();
  view.webContents.loadURL(home);
  view.webContents.focus();
  if (old) {
    window.contentView.removeChildView(old);
    // The old page may still be waiting for the answer that brought us here.
    setTimeout(() => old.webContents.close(), 100);
  }
  buildMenu();
}
function watch(contents: WebContents) {
  const outside = (url: string) => { if (/^(https?|mailto):/i.test(url)) shell.openExternal(url); };
  contents.setWindowOpenHandler(({ url }) => { outside(url); return { action: "deny" }; });
  contents.on("will-navigate", (event) => {
    if (event.url.startsWith(home)) return;
    event.preventDefault();
    outside(event.url);
  });
  contents.on("did-finish-load", () => contents.setZoomFactor(settings.data.zoom ?? 1));
  contents.on("render-process-gone", (_e, { reason }) => { if (reason !== "clean-exit") contents.loadURL(home); });
  contents.on("context-menu", (_e, at) => {
    const items: MenuItemConstructorOptions[] = at.dictionarySuggestions.map((word) => ({ label: word, click: () => contents.replaceMisspelling(word) }));
    if (items.length) items.push({ type: "separator" });
    if (at.linkURL && !at.linkURL.startsWith(home)) items.push({ label: "Открыть ссылку", click: () => outside(at.linkURL) });
    if (at.isEditable) items.push({ role: "cut", label: "Вырезать", enabled: at.editFlags.canCut });
    if (at.isEditable || at.selectionText) items.push({ role: "copy", label: "Скопировать", enabled: at.editFlags.canCopy });
    if (at.isEditable) items.push({ role: "paste", label: "Вставить", enabled: at.editFlags.canPaste }, { role: "selectAll", label: "Выбрать все" });
    if (items.length) Menu.buildFromTemplate(items).popup({ window });
  });
}
/** What the page asks for. Choosing another server replaces the page itself. */
async function answer(message: Message) {
  let problem: string | undefined;
  const named = settings.data.servers.find((s) => s.id === message.id);
  try {
    if (message.do === "add") {
      const server = settings.add(await findServer(String(message.address ?? "")));
      if (await leave()) connect(server);
    } else if (message.do === "pick" && named) {
      if (await leave()) connect(named);
    } else if (message.do === "remove" && named) {
      await settings.remove(named);
      if (named === page?.server) connect();
      else buildMenu();
    } else if (message.do === "check") await updates.check();
    else if (message.do === "update") await update();
  } catch (e) {
    problem = e instanceof Problem ? e.message : "Не получилось. Попробуйте ещё раз.";
  }
  return { servers: settings.data.servers.map((s) => ({ id: s.id, name: nameOf(s) })), current: settings.data.current, problem, version: app.getVersion(), next: updates.next };
}

// Updates

async function look() {
  if ((await updates.look()) && updates.next) run("news", updates.next);
}
/** Everything is ready before the page is asked to save and leave. */
async function update() {
  await updates.fetch();
  if (!(await leave())) return;
  leaving = true;
  try {
    updates.install();
  } catch (e) {
    leaving = false;
    throw e;
  }
}
async function checkUpdates() {
  const tell = (message: string, detail?: string, buttons = ["Понятно"]) => dialog.showMessageBox(window, { type: "info", title: "Ideoto", message, detail, buttons, cancelId: buttons.length - 1, noLink: true });
  try {
    await updates.check();
    const now = `Сейчас установлена ${app.getVersion()}.`;
    if (!updates.next) await tell("У вас последняя версия", now);
    else if ((await tell(`Вышла версия ${updates.next}`, now, ["Обновить", "Позже"])).response === 0) await update();
  } catch (e) {
    await tell(e instanceof Problem ? e.message : "Не удалось обновить приложение");
  }
}

// Saving before leaving

/** Sends the last edits. False if they could not be saved. */
function flush() {
  if (!page || page.view.webContents.isCrashed()) return Promise.resolve(true);
  const saved = page.view.webContents.executeJavaScript("window.ideoto?.flush() ?? true").then((ok) => ok !== false, () => true);
  // A page that hangs must not keep the app open.
  return Promise.race([saved, new Promise<boolean>((done) => setTimeout(() => done(false), 7000))]);
}
/** Saves the last edits, and asks what to do if that is impossible. */
async function leave() {
  const server = page?.server;
  if (!server || !settings.data.servers.includes(server)) return true;
  if (asking) return false;
  asking = true;
  try {
    if (await flush()) return true;
    show();
    const { response } = await dialog.showMessageBox(window, { type: "warning", title: "Ideoto", message: "Последние изменения не сохранены", detail: `Нет связи с сервером ${nameOf(server)}. Если продолжить, они пропадут.`, buttons: ["Остаться", "Продолжить"], defaultId: 0, cancelId: 0, noLink: true });
    return response === 1;
  } finally {
    asking = false;
  }
}

// Menu: hidden until Alt is pressed, but its shortcuts always work

/** Commands of the menu are carried out by the page. */
function run(kind: string, name = "") {
  if (kind !== "news") { show(); page?.view.webContents.focus(); }
  page?.view.webContents.executeJavaScript(`window.ideoto?.run(${JSON.stringify(kind)}, ${JSON.stringify(name)}); 0`).catch(() => {});
}
function back() {
  const history = page?.view.webContents.navigationHistory;
  if (history?.canGoBack()) history.goBack();
}
function zoom(by?: number) {
  const now = settings.data.zoom ?? 1, next = by ? Math.min(2, Math.max(0.7, Math.round((now + by) * 10) / 10)) : 1;
  settings.save({ zoom: next });
  page?.view.webContents.setZoomFactor(next);
}
function buildMenu() {
  const on = !!page?.server, line = { type: "separator" } as const;
  const item = (label: string, accelerator: string | undefined, click: () => void, more?: MenuItemConstructorOptions): MenuItemConstructorOptions => ({ label, accelerator, click, enabled: on, ...more });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === "darwin" ? [{ role: "appMenu" } as const] : []),
    { label: "Файл", submenu: [
      item("Новая запись", "CmdOrCtrl+N", () => run("entry")), item("Новая заметка", "CmdOrCtrl+Shift+N", () => run("memo")), line,
      item("Настройки…", "CmdOrCtrl+,", () => run("go", "Настройки")), line,
      { label: "Выход", accelerator: "CmdOrCtrl+Q", click: () => window.close() },
    ] },
    { label: "Правка", submenu: [
      { role: "undo", label: "Отменить" }, { role: "redo", label: "Повторить" }, line,
      { role: "cut", label: "Вырезать" }, { role: "copy", label: "Скопировать" }, { role: "paste", label: "Вставить" }, { role: "pasteAndMatchStyle", label: "Вставить без оформления" }, { role: "selectAll", label: "Выбрать все" }, line,
      item("Найти", "CmdOrCtrl+F", () => run("search")),
    ] },
    { label: "Вид", submenu: [
      ...lists.map((name, i) => item(name, "CmdOrCtrl+" + (i + 1), () => run("go", name))), line,
      item("Назад", "Alt+Left", back), item("Обновить", "CmdOrCtrl+R", async () => { if (await flush()) page?.view.webContents.loadURL(home); }), line,
      item("Обычный размер", "CmdOrCtrl+0", () => zoom()), item("Крупнее", "CmdOrCtrl+=", () => zoom(0.1)), item("Крупнее", "CmdOrCtrl+Plus", () => zoom(0.1), { visible: false, acceleratorWorksWhenHidden: true }), item("Мельче", "CmdOrCtrl+-", () => zoom(-0.1)), line,
      { role: "togglefullscreen", label: "Во весь экран" },
    ] },
    { label: "Сервер", submenu: [
      ...settings.data.servers.map((s): MenuItemConstructorOptions => ({ label: nameOf(s), type: "checkbox", checked: s === page?.server, click: async () => { if (s !== page?.server && (await leave())) connect(s); buildMenu(); } })),
      ...(settings.data.servers.length ? [line] : []),
      item("Серверы…", "CmdOrCtrl+Shift+S", () => run("servers"), { enabled: true }),
    ] },
    { label: "Справка", submenu: [
      { label: "Проверить обновления…", click: checkUpdates },
      { label: "О программе Ideoto", click: () => dialog.showMessageBox(window, { type: "info", title: "Ideoto", message: "Ideoto " + app.getVersion(), detail: "Проекты, идеи и заметки на своём сервере.", buttons: ["Понятно"], noLink: true }) },
    ] },
  ]));
}
