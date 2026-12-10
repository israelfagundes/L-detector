import { expect, test } from 'vitest'
import { FaceTracker, largest, placeImage } from '../src/core/face'

const box = (x: number, w = 100) => ({ x, y: 0, w, h: w })

test('maior rosto', () => { expect(largest([box(0, 50), box(9, 80)])).toEqual(box(9, 80)); expect(largest([])).toBeNull() })
test('suaviza', () => {
  const t = new FaceTracker(); t.update([box(0)], 0, 0.5); t.update([box(100)], 10, 0.5)
  expect(t.current(10)).toEqual(box(50))
})
test('sem suavização pula direto', () => {
  const t = new FaceTracker(); t.update([box(0)], 0, 0); t.update([box(100)], 10, 0)
  expect(t.current(10)).toEqual(box(100))
})
test('mantém a última posição por 1 s e depois recomeça', () => {
  const t = new FaceTracker(); t.update([box(0)], 0, 0.5); t.update([], 500, 0.5)
  expect(t.current(900)).toEqual(box(0))
  expect(t.current(1100)).toBeNull()
  t.update([box(100)], 1200, 0.5)
  expect(t.current(1200)).toEqual(box(100))
})
test('posiciona a imagem', () => {
  expect(placeImage({ x: 0, y: 0, w: 100, h: 100 }, 200, 100, 1.4)).toEqual({ x: -90, y: -20, w: 280, h: 140 })
})
