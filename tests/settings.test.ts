import { expect, test } from 'vitest'
import { DEFAULTS, parseSettings } from '../src/shared/settings'

test.each([null, undefined, 'lixo', [], { showDelayMs: 'x' }, { showDelayMs: NaN }])('entrada inválida %j vira padrão', (raw) => {
  expect(parseSettings(raw)).toEqual(DEFAULTS)
})
test('limita à faixa', () => {
  expect(parseSettings({ showDelayMs: 99999 }).showDelayMs).toBe(2000)
  expect(parseSettings({ imageScale: 0 }).imageScale).toBe(0.5)
})
test('mínimo maior que máximo restaura os dois ângulos', () => {
  expect(parseSettings({ minAngle: 120, maxAngle: 60 })).toMatchObject({ minAngle: 50, maxAngle: 130 })
})
test('ida e volta preserva', () => {
  const s = { ...DEFAULTS, rotationCenter: -45, debug: true, cameraId: 'abc' }
  expect(parseSettings(JSON.parse(JSON.stringify(s)))).toEqual(s)
})
