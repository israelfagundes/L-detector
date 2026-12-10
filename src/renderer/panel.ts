import { DEFAULTS, NUMERIC_KEYS, RANGES, type NumericKey, type Settings } from '../shared/settings'

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}): HTMLElementTagNameMap[K] {
  return Object.assign(document.createElement(tag), props)
}

const format = (key: NumericKey, value: number) =>
  `${value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}${RANGES[key].unit}`

/** Monta os controles. Cada mudança chama onChange com uma cópia nova dos ajustes. */
export function mountPanel(root: HTMLElement, initial: Settings, onChange: (s: Settings) => void): void {
  let s = { ...initial }
  const refreshers: (() => void)[] = []
  const commit = (change: Partial<Settings>) => {
    s = { ...s, ...change }
    refreshers.forEach((f) => f())
    onChange(s)
  }

  for (const key of NUMERIC_KEYS) {
    const { min, max, step, label, hint } = RANGES[key]
    const input = el('input', { type: 'range', id: `s-${key}`, min: String(min), max: String(max), step: String(step) })
    const value = el('output', { htmlFor: input.id } as never)
    input.setAttribute('aria-describedby', `h-${key}`)
    input.addEventListener('input', () => {
      const n = input.valueAsNumber
      // Um limite do ângulo empurra o outro, para nunca se cruzarem.
      if (key === 'minAngle') commit({ minAngle: n, maxAngle: Math.max(n, s.maxAngle) })
      else if (key === 'maxAngle') commit({ maxAngle: n, minAngle: Math.min(n, s.minAngle) })
      else commit({ [key]: n })
    })
    refreshers.push(() => {
      input.valueAsNumber = s[key]
      value.textContent = format(key, s[key])
    })
    const row = el('div', { className: 'row' })
    const head = el('div', { className: 'row-head' })
    head.append(el('label', { htmlFor: input.id, textContent: label }), value)
    row.append(head, input, el('p', { id: `h-${key}`, textContent: hint }))
    root.append(row)
  }

  const debug = el('input', { type: 'checkbox', id: 's-debug' })
  debug.addEventListener('change', () => commit({ debug: debug.checked }))
  refreshers.push(() => { debug.checked = s.debug })
  const debugRow = el('label', { className: 'check' })
  debugRow.append(debug, el('span', { textContent: 'Debug: mostrar na prévia o que o TensorFlow reconhece' }))
  root.prepend(debugRow)

  const reset = el('button', { type: 'button', textContent: 'Restaurar padrões' })
  reset.addEventListener('click', () => commit({ ...DEFAULTS, cameraId: s.cameraId, debug: s.debug }))
  root.append(reset)

  refreshers.forEach((f) => f())
}
