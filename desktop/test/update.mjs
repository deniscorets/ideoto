// Installs an older version the way a person would, signs in, lets it update itself to the release and checks that it is still signed in.
// node test/update.mjs <nsis|appimage|deb|rpm> <folder of the older version> <folder of the release>
// The older version is built with VERSION=0.0.1 UPDATES=http://localhost:4328. Changes the system it runs on: only for a throwaway machine.
import { execFileSync, spawn } from "node:child_process";
import { chmodSync, copyFileSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { finish, ok, root, server, wait } from "./server.mjs";

const [kind, old, next] = process.argv.slice(2), windows = process.platform === "win32";
if (!process.env.CI) finish(new Error("Only for a throwaway machine: set CI=1"));
setTimeout(() => { console.log("asked for: " + asked.join(", ") + "\n" + (windows ? "" : quiet("ps", "-eo", "pid,ppid,stat,etimes,args").split("\n").filter((l) => /deoto/.test(l) && !/node|Xvfb/.test(l)).map((l) => l.slice(0, 150)).join("\n"))); finish(new Error("Too long")); }, 150000).unref();
const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
const run = (file, ...args) => execFileSync(file, args, { stdio: ["ignore", "ignore", "inherit"] });
const sudo = (...args) => (process.getuid() === 0 ? run(...args) : run("sudo", ...args));
const quiet = (file, ...args) => { try { return execFileSync(file, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };

// The packages share a profile, and each must start with an empty one.
if (!windows) process.env.XDG_CONFIG_HOME = mkdtempSync(join(tmpdir(), "ideoto-profile-"));

function install() {
  if (kind === "nsis") {
    run(join(old, "Ideoto-Setup.exe"), "/S");
    return join(process.env.LOCALAPPDATA, "Programs", "ideoto", "Ideoto.exe");
  }
  if (kind === "appimage") {
    const at = join(mkdtempSync(join(tmpdir(), "ideoto-")), "Ideoto.AppImage");
    copyFileSync(join(old, "Ideoto.AppImage"), at);
    chmodSync(at, 0o755);
    return at;
  }
  if (kind === "deb") sudo("apt-get", "install", "-y", resolve(old, "ideoto.deb"));
  else sudo("dnf", "install", "-y", "--nogpgcheck", resolve(old, "ideoto.rpm"));
  return "/opt/Ideoto/ideoto";
}
const args = ["--remote-debugging-port=9333", ...(process.env.APP_ARGS?.split(" ") ?? [])];
const mine = kind === "appimage" ? "deoto.AppImage|/.mount_" : "/opt/Ideoto/ideoto";
const running = () => (windows ? quiet("tasklist", "/FI", "IMAGENAME eq Ideoto.exe", "/NH").includes("Ideoto.exe") : !!quiet("pgrep", "--runstates", "D,R,S", "-f", mine));
async function kill() {
  const stop = (force) => (windows ? quiet("taskkill", "/F", "/IM", "Ideoto.exe", "/T") : quiet("pkill", force ? "-9" : "-15", "-f", mine));
  stop();
  for (let i = 0; i < 40 && running(); i++) await wait(250);
  if (running()) stop(true);
  await until("the app is closed", () => !running(), 10);
}
async function until(what, test, seconds = 60) {
  for (let i = 0; i < seconds * 4; i++) { if (await test()) return; await wait(250); }
  throw new Error("Waited too long: " + what);
}
let gone;
async function open(exe) {
  const main = spawn(exe, args, { stdio: ["ignore", "ignore", "inherit"], detached: true });
  // The debugging connection is no sign: the next version may inherit it.
  gone = new Promise((done) => main.once("exit", done));
  let browser;
  await until("the app starts", async () => (browser = await chromium.connectOverCDP("http://127.0.0.1:9333").catch(() => undefined)));
  return browser;
}
/** The page on screen that has this element. */
async function pageWith(browser, selector) {
  let found;
  await until(selector, async () => {
    for (const p of browser.contexts().flatMap((c) => c.pages())) if (await p.locator(selector).first().isVisible().catch(() => false)) return (found = p);
  }, 30);
  found.setDefaultTimeout(20000);
  return found;
}

const asked = [], shots = join(root, "desktop/build/shots");
mkdirSync(shots, { recursive: true });
let page;
try {
  createServer((q, r) => {
    const path = join(next, basename(new URL(q.url, "http://x").pathname));
    asked.push(basename(path));
    if (!existsSync(path)) return r.writeHead(404).end();
    // Pieces are not offered, so the whole file is downloaded.
    r.writeHead(200, { "Content-Length": statSync(path).size });
    createReadStream(path).pipe(r);
  }).listen(4328);
  const one = await server(4326), exe = install();
  ok("installed: " + exe, existsSync(exe));
  // The installer for Windows may open the app by itself.
  await wait(2000);
  await kill();
  let browser = await open(exe);
  page = await pageWith(browser, "#address");
  await page.locator("#address").fill(one.base);
  await page.getByRole("button", { name: "Подключить" }).click();
  page = await pageWith(browser, "#name");
  await page.locator("#name").fill("Анна");
  await page.locator("#username").fill("tester");
  await page.locator("#password").fill("password-one");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await page.getByRole("navigation").first().waitFor();
  ok("signed in", true);
  const news = page.locator("[data-sonner-toast]", { hasText: "Вышла версия " + version });
  await news.waitFor();
  ok("finds the new version by itself", true);
  await page.screenshot({ path: join(shots, kind + "-news.png") });
  const closed = gone;
  await news.getByRole("button", { name: "Обновить" }).click();
  await Promise.race([closed, page.locator("[data-sonner-toast][data-type=error]").first().waitFor({ timeout: 90000 }).then(async () => { throw new Error("Update: " + (await page.locator("[data-sonner-toast][data-type=error]").first().innerText())); }, () => closed)]);
  ok("downloaded: " + asked.join(", "), true);
  await wait(3000);
  await until("the new version opens by itself", running, 90);
  ok("the new version opens by itself", true);
  await wait(3000);
  await kill();
  browser = await open(exe);
  page = await pageWith(browser, "[role=navigation]");
  ok("still signed in after the update", true);
  await page.getByRole("button", { name: "Настройки" }).first().click();
  const about = page.getByRole("region", { name: "Приложение" });
  await about.waitFor();
  await about.getByText("Версия 0").waitFor();
  const now = await about.innerText();
  ok("the version is now " + version, now.includes("Версия " + version));
  await page.screenshot({ path: join(shots, kind + "-after.png") });
  await kill();
  if (kind === "nsis") {
    run(join(exe, "..", "Uninstall Ideoto.exe"), "/S");
    await until("uninstalled", () => !existsSync(exe));
    ok("can be uninstalled", true);
  }
  await one.end();
  finish();
} catch (e) {
  console.log("asked for: " + asked.join(", "));
  await page?.screenshot({ path: join(shots, kind + "-stop.png") }).catch(() => {});
  await kill();
  finish(e);
}
