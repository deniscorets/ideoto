/**
 * Asks a phone for its keyboard before the editor is there. An iPhone opens it only for a field that takes the cursor
 * right in the tap, and the editor comes a moment later. An unseen field takes the cursor first and hands it over.
 */
export function holdKeyboard() {
  if (!matchMedia("(pointer: coarse)").matches) return;
  const field = document.createElement("input");
  field.setAttribute("aria-label", "Текст заметки");
  // Smaller letters would make an iPhone zoom in.
  field.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;border:0;padding:0;font-size:16px;pointer-events:none";
  document.body.append(field);
  field.focus({ preventScroll: true });
  const drop = () => { clearTimeout(late); field.remove(); }, late = setTimeout(drop, 5000);
  field.addEventListener("blur", () => setTimeout(drop));
}
