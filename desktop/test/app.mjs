// Drives the app built with INSPECT=1: node test/app.mjs <executable> <folder for screenshots>
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron } from "playwright-core";
import { device, finish, ok, server, wait } from "./server.mjs";

const [exe, shots] = process.argv.slice(2), profile = realpathSync(mkdtempSync(join(tmpdir(), "ideoto-app-")));
mkdirSync(shots, { recursive: true });
setTimeout(() => finish(new Error("Too long")), 170000).unref();
const mod = process.platform === "darwin" ? "Meta" : "Control";

let app, page;
/** The page on screen: choosing a server replaces it. */
async function now() {
  for (let i = 0; i < 100; i++) {
    const id = await app.evaluate(({ BaseWindow }) => BaseWindow.getAllWindows()[0]?.contentView.children[0]?.webContents.id);
    for (const p of app.windows()) {
      if (p.isClosed()) continue;
      const own = await (await app.browserWindow(p).catch(() => null))?.evaluate((w) => w?.webContents?.id).catch(() => undefined);
      if (own === id) return p;
    }
    const open = app.windows().filter((p) => !p.isClosed());
    if (open.length === 1) return open[0];
    await wait(100);
  }
  throw new Error("No page");
}
const fresh = async () => { await wait(400); page = await now(); page.setDefaultTimeout(15000); return page; };
async function launch() {
  app = await _electron.launch({ executablePath: exe, args: ["--user-data-dir=" + profile, /* On a Mac the key store holds up every new build. */ "--use-mock-keychain", ...(process.env.APP_ARGS?.split(" ") ?? [])], timeout: 40000 });
  await app.firstWindow();
  await fresh();
}
const menu = (label) => app.evaluate(({ Menu }, label) => {
  for (const top of Menu.getApplicationMenu().items) for (const i of top.submenu.items) if (i.label === label && i.enabled) { i.click(); return true; }
  return false;
}, label);
const shot = (name) => page.screenshot({ path: join(shots, name + ".png") });
const quit = async () => { const gone = new Promise((done) => app.process().once("exit", done)); await app.evaluate(({ BaseWindow }) => { setTimeout(() => BaseWindow.getAllWindows()[0].close(), 50); }); await gone; };
const see = (text) => page.getByText(text).first().waitFor();

let one, two;
try {
  createServer((_q, r) => r.end("hello")).listen(4329, "127.0.0.1");
  [one, two] = await Promise.all([server(4326), server(4327)]);
  await launch();
  const at = one.base.replace("http://", "");
  ok("profile is separate", (await app.evaluate(({ app }) => app.getPath("userData"))) === profile);

  // Addresses
  const address = page.locator("#address"), connect = page.getByRole("button", { name: "Подключить" });
  await address.waitFor();
  await shot("1-servers");
  for (const [typed, want] of [["no-such-host.invalid", "Такой адрес не найден"], ["http://localhost:4329", "По этому адресу отвечает не Ideoto"], ["localhost:4330", "Не удалось подключиться к серверу"], ["http://example.com", "Без https можно подключаться только"]]) {
    await address.fill(typed);
    await connect.click();
    await see(want).then(() => ok(`address ${typed}: ${want}`, true), () => ok(`address ${typed}: ${want}`, false));
  }

  // First account
  await address.fill(`  ${at}/login `);
  await connect.click();
  await fresh();
  await page.locator("#name").fill("Денис");
  await page.locator("#username").fill("tester");
  await page.locator("#password").fill("password-one");
  await shot("2-first");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await page.getByRole("navigation").first().waitFor();
  ok("signed in", true);
  ok("secure page", await page.evaluate(() => isSecureContext && crypto.randomUUID().length === 36));
  ok("the page cannot see the sign-in or the system", await page.evaluate(() => document.cookie === "" && typeof require === "undefined" && typeof process === "undefined"));
  if (process.platform !== "darwin") ok("the search shows Ctrl K", await page.getByText("Ctrl K").isVisible());

  // From another device and to it
  const other = await device(one.base, "tester", "password-one"), pid = crypto.randomUUID(), id = crypto.randomUUID();
  const entry = (id, title, text) => ({ op: "entry", value: { id, projectId: pid, status: "doing", section: "", title, text, tags: ["ui"], rank: 1 } });
  await other.save({ op: "project", value: { id: pid, name: "Радар", about: "", icon: "rocket", color: "teal" } }, entry(id, "Сеть", "первая"));
  await see("Сеть");
  ok("news arrive by themselves", true);
  await shot("3-overview");
  await page.getByText("Сеть", { exact: true }).first().click();
  const about = page.getByLabel("Описание", { exact: true });
  await about.waitFor();
  await other.save(entry(id, "Сеть", "вторая"));
  await page.waitForFunction(() => document.querySelector("[aria-label=Описание]")?.value === "вторая");
  ok("also into an open card", true);
  ok("menu: new record", await menu("Новая запись"));
  await page.waitForFunction(() => document.querySelector("[aria-label=Название]")?.value === "");
  await page.getByLabel("Название", { exact: true }).fill("С компьютера");
  ok("last edit is saved before leaving", await page.evaluate(() => window.ideoto.flush()));
  ok("the other device has it", (await other.data()).entries.some((e) => e.title === "С компьютера"));

  // Several at once
  await menu("В работе");
  await page.getByRole("button", { name: "Выбрать несколько" }).click();
  await page.getByRole("button", { name: "Все", exact: true }).click();
  await page.getByRole("button", { name: "Копировать" }).click();
  await see("Скопировано");
  ok("chosen records are copied as a list", (await app.evaluate(({ clipboard }) => clipboard.readText())).split(/\r?\n/).includes("- Сеть"));

  // Own colour and a new icon
  await page.getByRole("navigation").getByRole("button", { name: /Радар/ }).click();
  await page.getByRole("button", { name: "Оформление", exact: true }).click();
  await page.getByRole("radio", { name: "Свой цвет" }).click();
  await page.getByLabel("Код цвета").fill("#c2410c");
  await page.getByRole("radio", { name: "Docker", exact: true }).click();
  await page.evaluate(() => window.ideoto.flush());
  ok("own colour and a new icon reach the other device", (await other.data()).projects.some((p) => p.color === "#c2410c" && p.icon === "docker"));
  await menu("В работе");

  // A date
  await page.getByText("Сеть", { exact: true }).first().click();
  await page.getByRole("button", { name: "Срок", exact: true }).click();
  await page.getByRole("button", { name: /^Завтра/ }).click();
  await page.evaluate(() => window.ideoto.flush());
  ok("date reaches the other device", (await other.data()).entries.some((e) => e.title === "Сеть" && e.due));
  await menu("Сроки");
  await page.getByRole("main").getByText("завтра").waitFor();
  ok("menu: dates", true);
  await menu("В работе");

  // A picture in a record
  await page.locator("main li[data-pick] button[aria-keyshortcuts]").first().click();
  await page.evaluate(async () => {
    const c = document.createElement("canvas"); c.width = 640; c.height = 400; c.getContext("2d").fillRect(0, 0, 640, 400);
    const t = new DataTransfer(); t.items.add(new File([await new Promise((k) => c.toBlob(k, "image/png"))], "a.png", { type: "image/png" }));
    document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData: t, bubbles: true, cancelable: true }));
  });
  const picture = page.getByRole("button", { name: "Открыть изображение 1" }).locator("img");
  await picture.waitFor();
  ok("picture pasted into a record", (await picture.evaluate(async (i) => { await i.decode(); return i.naturalWidth; })) === 640);
  await page.keyboard.press("Escape");

  // Notes and files
  ok("menu: new note", await menu("Новая заметка"));
  await page.locator(".cm-content").click();
  const bold = page.getByRole("toolbar", { name: "Форматирование" }).getByRole("button", { name: "Полужирный" });
  await bold.click();
  await page.keyboard.type("да");
  ok("panel of a note", (await page.locator(".cm-content").innerText()).trim() === "**да**" && (await bold.getAttribute("aria-pressed")) === "true");
  await page.keyboard.press("ControlOrMeta+a");
  await page.evaluate(() => {
    const d = new DataTransfer();
    d.setData("text/plain", "# План\n```ts\nconst a = 1;\n```");
    document.querySelector(".cm-content").dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true }));
  });
  await page.locator(".cm-code .hl-keyword").first().waitFor();
  await page.getByText("Просмотр", { exact: true }).click();
  await page.locator(".memo-view pre .hl-keyword").first().waitFor();
  ok("editor, colours and reading view", true);
  ok("own fonts", await page.evaluate(async () => { await document.fonts.ready; return ["Onest", "JetBrains"].every((n) => [...document.fonts].some((f) => f.family.includes(n) && f.status === "loaded")); }));
  await shot("4-note");
  ok("picture goes up and comes back", await page.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    c.getContext("2d").fillRect(0, 0, 64, 64);
    const r = await fetch("/api/files", { method: "POST", body: await new Promise((k) => c.toBlob(k, "image/jpeg")) });
    if (!r.ok) return false;
    const i = new Image();
    i.src = (await r.json()).url;
    await i.decode();
    return i.naturalWidth === 64;
  }));
  ok("menu: settings", await menu("Настройки…"));
  await page.getByRole("region", { name: "Приложение" }).waitFor();
  ok("version of the app in the settings", (await page.getByRole("region", { name: "Приложение" }).innerText()).includes(await app.evaluate(({ app }) => app.getVersion())));
  const file = join(profile, "export.json");
  await app.evaluate(({ BaseWindow }, file) => { BaseWindow.getAllWindows()[0].contentView.children[0].webContents.session.once("will-download", (_e, item) => { item.setSavePath(file); globalThis.saved = new Promise((done) => item.once("done", (_e, state) => done(state))); }); }, file);
  await page.getByRole("button", { name: "Экспорт" }).click();
  await wait(1000);
  ok("export is saved as a file", (await app.evaluate(() => globalThis.saved)) === "completed" && JSON.parse(readFileSync(file, "utf8")).ideoto === 1);
  await shot("5-settings");

  // Links, zoom, theme
  await app.evaluate(({ shell }) => { globalThis.opened = []; shell.openExternal = async (url) => void globalThis.opened.push(url); });
  await page.evaluate(() => { window.open("https://example.com/a"); window.open("file:///etc/passwd"); });
  await wait(300);
  ok("links open in the browser, and only links", (await app.evaluate(() => globalThis.opened.join())) === "https://example.com/a");
  await menu("Крупнее");
  ok("zoom", (await app.evaluate(({ BaseWindow }) => BaseWindow.getAllWindows()[0].contentView.children[0].webContents.getZoomFactor())).toFixed(1) === "1.1");
  await menu("Обычный размер");
  await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
  await wait(300);
  ok("the window follows the theme", (await app.evaluate(({ nativeTheme }) => nativeTheme.themeSource)) === "dark");
  await menu("Обзор");
  await wait(500);
  await shot("6-dark");

  // Restart
  await quit();
  await launch();
  await page.getByRole("navigation").first().waitFor();
  ok("stays signed in after a restart", true);
  if (process.platform !== "win32") ok("settings are readable only by this user", (statSync(join(profile, "settings.json")).mode & 0o777) === 0o600);

  // Two servers on one host
  await menu("Серверы…");
  await page.locator("#address").fill(two.base);
  await page.getByRole("button", { name: "Подключить" }).click();
  await fresh();
  await page.locator("#name").fill("Анна");
  await page.locator("#username").fill("second");
  await page.locator("#password").fill("password-two");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await page.getByRole("navigation").first().waitFor();
  ok("another server has its own sign-in", !(await page.getByText("Радар").count()));
  await menu(at);
  await fresh();
  await see("Радар");
  ok("back to the first server, still signed in", true);
  await menu("Серверы…");
  await page.getByRole("button", { name: "Убрать: " + two.base.replace("http://", "") }).click();
  await shot("7-remove");
  await page.getByRole("alertdialog").getByRole("button", { name: "Убрать" }).click();
  await page.waitForFunction(() => document.querySelectorAll("ul[aria-label=Серверы] li").length === 1);
  ok("a server can be removed", true);
  await page.getByRole("alertdialog").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Отмена" }).click();

  // Keyboard, as a person would
  await page.keyboard.press(mod + "+k");
  ok("shortcut for the search", await page.evaluate(() => document.activeElement?.getAttribute("type") === "search"));

  // Lost connection
  await page.getByText("Сеть", { exact: true }).first().click();
  await page.getByLabel("Описание", { exact: true }).waitFor();
  await one.stop();
  await page.getByLabel("Описание", { exact: true }).fill("без связи");
  await app.evaluate(({ dialog }) => { globalThis.asked = []; dialog.showMessageBox = async (_w, o) => { globalThis.asked.push(o.message); return { response: 0 }; }; });
  await app.evaluate(({ BaseWindow }) => { BaseWindow.getAllWindows()[0].close(); });
  for (let i = 0; i < 100 && !(await app.evaluate(() => globalThis.asked.length)); i++) await wait(100);
  ok("closing asks about unsaved edits and stays", (await app.evaluate(() => globalThis.asked.join())) === "Последние изменения не сохранены" && !page.isClosed());
  await one.start();
  let sent = false;
  for (let i = 0; i < 100 && !sent; i++) { sent = (await other.data()).entries.some((e) => e.text === "без связи"); await wait(200); }
  ok("and they are sent when the connection is back", sent);
  await one.stop();
  await menu("Обновить");
  await see("Сервер не отвечает");
  ok("a dead server is explained", true);
  await shot("8-trouble");
  await quit();
  ok("closing the window quits the app", true);
  await Promise.all([one.end(), two.end()]);
  finish();
} catch (e) {
  await shot("stop").catch(() => {});
  for (const p of app?.windows() ?? []) console.log("page: " + (await Promise.race([p.evaluate(() => JSON.stringify({ at: location.href, state: document.readyState, text: document.body.innerText.slice(0, 200), requests: performance.getEntriesByType("resource").map((r) => [r.name.slice(-40), Math.round(r.startTime), Math.round(r.duration)]) })), wait(3000).then(() => "does not answer")]).catch((e) => e.message)));
  await app?.close().catch(() => {});
  await Promise.all([one?.end(), two?.end()]).catch(() => {});
  finish(e);
}
