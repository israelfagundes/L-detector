import { expect, test } from 'vitest'
import { coverCrop, usableCameras } from '../src/renderer/camera'

test('lista só câmeras reais', () => {
  const d = (kind: string, label: string) => ({ kind, label, deviceId: label })
  expect(usableCameras([d('audioinput', 'Mic'), d('videoinput', 'USB Live camera'), d('videoinput', 'L-detector (platform:v4l2loopback-010)')]))
    .toEqual([{ deviceId: 'USB Live camera', label: 'USB Live camera' }])
})
test('corta o excedente para preencher 16:9', () => {
  expect(coverCrop(1280, 720)).toEqual({ x: 0, y: 0, w: 1280, h: 720 })
  expect(coverCrop(640, 480)).toEqual({ x: 0, y: 60, w: 640, h: 360 })
  expect(coverCrop(2560, 720)).toEqual({ x: 640, y: 0, w: 1280, h: 720 })
})
