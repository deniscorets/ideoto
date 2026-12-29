import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("desktop", (message: unknown) => ipcRenderer.invoke("app", message));

// The frame of the window follows the theme chosen in the settings.
addEventListener("DOMContentLoaded", () => {
  const root = document.documentElement, tell = () => ipcRenderer.send("theme", root.dataset.theme);
  new MutationObserver(tell).observe(root, { attributeFilter: ["data-theme"] });
  tell();
});
