import { expect, test } from 'vitest'
import { Trigger } from '../src/core/trigger'
import { DEFAULTS } from '../src/shared/settings'

const shown = () => { const t = new Trigger(); t.update(true, 0, DEFAULTS); t.update(true, 100, DEFAULTS); return t }

test('mostra após a duração', () => {
  const t = new Trigger()
  expect(t.update(true, 0, DEFAULTS)).toBe(false)
  expect(t.progress(50, DEFAULTS)).toBe(0.5)
  expect(t.update(true, 100, DEFAULTS)).toBe(true)
  expect(t.progress(100, DEFAULTS)).toBe(1)
})
test('L breve não dispara', () => {
  const t = new Trigger()
  t.update(true, 0, DEFAULTS); t.update(false, 50, DEFAULTS)
  expect(t.update(true, 110, DEFAULTS)).toBe(false)
})
test('esconde só após o tempo sem L', () => {
  const t = shown()
  expect(t.update(false, 399, DEFAULTS)).toBe(true)
  expect(t.update(false, 400, DEFAULTS)).toBe(false)
})
test('falha curta da detecção não pisca', () => {
  const t = shown()
  expect(t.update(false, 300, DEFAULTS)).toBe(true)
  expect(t.update(true, 350, DEFAULTS)).toBe(true)
  expect(t.update(false, 600, DEFAULTS)).toBe(true)
})
test('duração zero é imediata', () => expect(new Trigger().update(true, 0, { ...DEFAULTS, showDelayMs: 0 })).toBe(true))
