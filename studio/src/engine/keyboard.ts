/** Whether a key press belongs to a field or an open window, not to the studio's shortcuts. */
export function isTyping(e: KeyboardEvent): boolean {
  const target = e.target;
  if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return true;
  return document.querySelector("dialog[open]") !== null;
}
