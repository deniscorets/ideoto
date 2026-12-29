// Builds the app for the system it runs on: on Windows an installer, on Linux an AppImage, a deb and an rpm package (rpm needs rpmbuild).
// Usage: node build.mjs [--dir]. With --dir only the unpacked app is made. For the tests: VERSION, OUT, ARCH, INSPECT=1, UPDATES (an address to update from instead of GitHub)
// and WEB (the interface from an earlier build).
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build as bundle } from "esbuild";
import { build } from "electron-builder";

const here = import.meta.dirname, root = join(here, ".."), out = process.env.OUT ?? join(here, "build"), app = join(out, "app");
const arch = process.env.ARCH ?? "x64";
const version = process.env.VERSION ?? JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
const npm = (at) => existsSync(join(at, "node_modules")) || execFileSync("npm", ["ci"], { cwd: at, stdio: "inherit", shell: true });

rmSync(app, { recursive: true, force: true });
mkdirSync(app, { recursive: true });
npm(root);
npm(join(root, "mac"));
// The interface is shared with the Mac app.
if (process.env.WEB) cpSync(process.env.WEB, join(app, "web"), { recursive: true });
else execFileSync(process.execPath, [join(root, "mac/node_modules/vite/bin/vite.js"), "build", "-c", join(root, "mac/web/vite.config.ts"), "--logLevel", "error"], { cwd: join(root, "mac"), stdio: "inherit", env: { ...process.env, WEB_OUT: join(app, "web") } });
await bundle({ entryPoints: [join(here, "src/main.ts"), join(here, "src/preload.ts")], outdir: app, bundle: true, minify: true, platform: "node", format: "cjs", target: "node24", external: ["electron"], logLevel: "warning" });
cpSync(join(here, "icon.png"), join(app, "icon.png"));
writeFileSync(join(app, "package.json"), JSON.stringify({ name: "ideoto", productName: "Ideoto", version, main: "main.js", description: "Проекты, идеи и заметки на своём сервере", homepage: "https://github.com/deniscorets/ideoto", desktopName: "ideoto.desktop", author: { name: "deniscorets", email: "deniscorets@users.noreply.github.com" } }));

const files = await build({
  projectDir: here,
  publish: "never",
  dir: process.argv.includes("--dir"),
  config: {
    appId: "name.corets.ideoto",
    productName: "Ideoto",
    copyright: "deniscorets",
    electronVersion: JSON.parse(readFileSync(join(here, "package.json"), "utf8")).devDependencies.electron,
    directories: { app, output: join(out, "dist"), buildResources: here },
    npmRebuild: false,
    // Only the languages of the system dialogs that are needed.
    electronLanguages: ["ru", "en-US"],
    icon: join(here, "icon.png"),
    publish: process.env.UPDATES ? { provider: "generic", url: process.env.UPDATES } : { provider: "github", owner: "deniscorets", repo: "ideoto" },
    electronFuses: { runAsNode: false, enableCookieEncryption: true, enableNodeOptionsEnvironmentVariable: false, enableNodeCliInspectArguments: !!process.env.INSPECT, enableEmbeddedAsarIntegrityValidation: true, onlyLoadAppFromAsar: true },
    win: { target: [{ target: "nsis", arch }] },
    // Installs for this user only, without questions and without administrator rights.
    nsis: { artifactName: "Ideoto-Setup.${ext}", oneClick: true, perMachine: false, installerLanguages: ["ru_RU"], language: "1049", deleteAppDataOnUninstall: false },
    // Linux looks for icons only in its own sizes, up to 512: with a single 1024 one the app has no icon.
    linux: { icon: join(here, "icons"), target: [{ target: "AppImage", arch }, { target: "deb", arch }, { target: "rpm", arch }], category: "Office", executableName: "ideoto", syncDesktopName: true },
    // The newer runtime does not need FUSE 2, which current systems no longer have.
    toolsets: { appimage: "1.0.3" },
    appImage: { artifactName: "Ideoto.${ext}" },
    deb: { artifactName: "ideoto.${ext}", compression: process.env.UPDATES ? "gz" : "xz" },
    rpm: { artifactName: "ideoto.${ext}", compression: process.env.UPDATES ? "gzip" : "xz" },
    mac: { target: "dir", identity: "-", hardenedRuntime: false },
  },
});
console.log(files.join("\n"));
