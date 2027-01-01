export const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
export function num(v: number): string {
  const a = Math.abs(v)
  if (a < 10) return v.toFixed(a < 1 && a > 0 ? 2 : 1).replace(/\.0+$/, '')
  if (a < 1e4) return Math.floor(v).toLocaleString('en')
  for (const [k, s] of [[1e15, 'Qa'], [1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'k']] as const) if (a >= k) return (v / k).toFixed(v / k < 100 ? 1 : 0) + s
  return String(v)
}
export function span(s: number): string {
  s = Math.max(0, Math.round(s))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m}m ${s % 60}s` : `${Math.floor(m / 60)}h ${m % 60}m`
}

let held = false
addEventListener('pointerdown', () => { held = true }, true)
for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => setTimeout(() => { held = false }), true)
const shown = new WeakMap<Element, string>()
/** Replaces a panel only when its text changed, never in the middle of a click, and keeps keyboard focus. */
export function paint(el: HTMLElement, html: string, force = false) {
  if (shown.get(el) === html || (held && !force)) return
  const at = document.activeElement as HTMLElement | null, key = at && el.contains(at) ? at.dataset.k ?? null : null
  if (at && el.contains(at) && at instanceof HTMLTextAreaElement && !force) return
  shown.set(el, html)
  el.innerHTML = html
  if (key) el.querySelector<HTMLElement>(`[data-k="${CSS.escape(key)}"]`)?.focus({ preventScroll: true })
}
/** A button. `act` names a handler, `arg` is passed to it. */
export const btn = (act: string, label: string, o: { arg?: string | number; cls?: string; off?: boolean; pressed?: boolean; title?: string } = {}) =>
  `<button data-act="${act}" data-arg="${esc(String(o.arg ?? ''))}" data-k="${act}:${esc(String(o.arg ?? ''))}"${o.cls ? ` class="${o.cls}"` : ''}${o.off ? ' disabled' : ''}${o.pressed === undefined ? '' : ` aria-pressed="${o.pressed}"`}${o.title ? ` aria-label="${esc(o.title)}"` : ''}>${label}</button>`
