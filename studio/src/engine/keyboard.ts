const NOT_TYPED_IN = ["range", "color", "checkbox", "file"];

/** Whether the key press belongs to a slider, which uses the arrows, Home and End itself. */
export const isOnSlider = (e: KeyboardEvent) => e.target instanceof HTMLInputElement && e.target.type === "range";

/** Whether a key press belongs to a field or an open window, not to the studio's shortcuts. */
export function isTyping(e: KeyboardEvent): boolean {
  const target = e.target;
  const field = target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]");
  if (field && !(field instanceof HTMLInputElement && NOT_TYPED_IN.includes(field.type))) return true;
  return document.querySelector("dialog[open]") !== null;
}
