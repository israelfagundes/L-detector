import { expect, test } from 'vitest'
import { analyzeHand } from '../src/core/gesture'
import { DEFAULTS } from '../src/shared/settings'
import { hand } from './hand'

const analyze = (o = {}, s = {}, score = 0.9) => analyzeHand(hand(o), score, { ...DEFAULTS, ...s })

test('reconhece o L e mede o ângulo', () => {
  const r = analyze()
  expect(r).toMatchObject({ isL: true, reason: 'ok', extended: [true, true, false, false, false] })
  expect(r.angle).toBeCloseTo(90)
  expect(r.rotation).toBeCloseTo(0)
})
test('reconhece o L da outra mão', () => expect(analyze({ mirror: true }).isL).toBe(true))
test.each([
  ['mão aberta', { others: true }],
  ['punho', { thumb: false, index: false }],
  ['só indicador', { thumb: false }],
  ['só polegar', { index: false }],
])('recusa %s', (_n, o) => expect(analyze(o)).toMatchObject({ isL: false, reason: 'dedos' }))
test('recusa polegar esticado, mas cruzado sobre a palma', () => expect(analyze({ angle: -55 }).reason).toBe('dedos'))
test('recusa ângulo fechado', () => expect(analyze({ angle: 30 }).reason).toBe('angulo'))
test('recusa confiança baixa', () => expect(analyze({}, {}, 0.4).reason).toBe('confianca'))
test.each([
  [0, 30, 20, 'ok'], [0, 30, 90, 'rotacao'], [0, 30, -90, 'rotacao'], [170, 30, -170, 'ok'],
  [90, 30, 90, 'ok'], [90, 30, -90, 'rotacao'],
  [0, 180, 0, 'ok'], [0, 180, 90, 'ok'], [0, 180, 180, 'ok'], [0, 180, -90, 'ok'],
])('centro %d tolerância %d rotação %d: %s', (rotationCenter, rotationTolerance, rotate, reason) => {
  expect(analyze({ rotate }, { rotationCenter, rotationTolerance }).reason).toBe(reason)
})
test('pontos iguais não geram L nem NaN', () => {
  const r = analyzeHand(Array(21).fill({ x: 5, y: 5 }), 1, DEFAULTS)
  expect(r.isL).toBe(false)
  expect(r.angle).not.toBeNaN()
  expect(r.rotation).not.toBeNaN()
})
