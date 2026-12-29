export type Server = { id: string; name: string };
type Message = { do: "state" | "check" | "update" } | { do: "add"; address: string } | { do: "pick" | "remove"; id: string };
type Answer = { servers: Server[]; current?: string; problem?: string; version: string; /** A newer version, if there is one. */ next?: string };

declare global {
  interface Window {
    webkit?: { messageHandlers: { app: { postMessage(message: Message): Promise<Answer> } } };
    desktop?(message: Message): Promise<Answer>;
    ideoto: { flush(): Promise<boolean>; run(kind: string, name: string): Promise<void> };
  }
}
/** Asks the native part of the app, Swift on a Mac and Electron elsewhere. It keeps the servers and replaces this page when another one is chosen. */
export const app = (message: Message) => (window.desktop ? window.desktop(message) : window.webkit!.messageHandlers.app.postMessage(message));
