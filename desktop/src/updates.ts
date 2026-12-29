import { app } from "electron";
import { autoUpdater } from "electron-updater";
import { Problem } from "./servers";

autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;
autoUpdater.logger = null;
// Failures are reported by the calls below.
autoUpdater.on("error", () => {});

let checked = 0;
/** New versions of the app from the releases on GitHub. The download is checked against the digest in the release. */
export const updates = {
  next: undefined as string | undefined,

  async check() {
    checked = Date.now();
    let found;
    try { found = await autoUpdater.checkForUpdates(); } catch { throw new Problem("Не удалось узнать о новых версиях, попробуйте позже"); }
    this.next = found?.isUpdateAvailable ? found.updateInfo.version : undefined;
  },
  /** The same a few times a day, without a word if it fails. True if there is something new. */
  async look() {
    if (Date.now() - checked < 6 * 3600e3) return false;
    const before = this.next;
    try { await this.check(); } catch {}
    return !!this.next && this.next !== before;
  },
  async fetch() {
    if (!this.next) throw new Problem("Новой версии нет");
    try { await autoUpdater.downloadUpdate(); } catch { throw new Problem("Не удалось скачать новую версию"); }
  },
  /** Puts the new version in place of this one, quits and opens it. */
  install() {
    let failed = false;
    const fail = () => { failed = true; };
    autoUpdater.on("error", fail);
    // The new version may start before this one is gone.
    app.releaseSingleInstanceLock();
    autoUpdater.quitAndInstall(true, true);
    autoUpdater.off("error", fail);
    if (!failed) return;
    app.requestSingleInstanceLock();
    throw new Problem("Не удалось установить новую версию");
  },
};
