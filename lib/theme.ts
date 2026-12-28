export type Theme = "auto" | "light" | "dark";

export const readTheme = () => (localStorage.getItem("theme") as Theme | null) ?? "auto";
export function setTheme(theme: Theme) {
  if (theme === "auto") localStorage.removeItem("theme");
  else localStorage.setItem("theme", theme);
  document.documentElement.dataset.theme = theme;
}
/** Runs before the first paint, so a chosen theme does not flash. */
export const themeScript = 'try{document.documentElement.dataset.theme=localStorage.getItem("theme")||"auto"}catch{}';
