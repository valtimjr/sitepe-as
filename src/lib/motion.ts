const REMOVE_MS = 180;

/**
 * Faz a linha `[data-item-id]` sumir com fade e encolher antes de removê-la de fato.
 * Sem a linha na tela (ou com "menos movimento"), remove na hora.
 */
export function animateRemoval(id: string, remove: () => void) {
  const el = document.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(id)}"]`);
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (!el || reduce) {
    remove();
    return;
  }
  el.classList.add("is-removing");
  window.setTimeout(remove, REMOVE_MS);
}
