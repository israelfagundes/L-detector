import type { Point } from '../src/core/gesture'

interface HandOptions { angle?: number; thumb?: boolean; index?: boolean; others?: boolean; rotate?: number; mirror?: boolean }

/** 21 pontos no layout do MediaPipe. Indicador para cima; rotate positivo = direita na prévia espelhada. */
export function hand({ angle = 90, thumb = true, index = true, others = false, rotate = 0, mirror = false }: HandOptions = {}): Point[] {
  const a = (angle * Math.PI) / 180
  const along = (d: number): Point => ({ x: 30 + Math.sin(a) * d, y: -50 - Math.cos(a) * d })
  const finger = (x: number, open: boolean): Point[] =>
    (open ? [-100, -140, -165, -185] : [-100, -130, -105, -80]).map((y) => ({ x, y }))
  const points: Point[] = [
    { x: 0, y: 0 },
    { x: 15, y: -25 }, ...(thumb ? [along(0), along(35), along(65)] : [{ x: 30, y: -50 }, { x: 40, y: -80 }, { x: 10, y: -85 }]),
    ...finger(0, index), ...finger(-20, others), ...finger(-40, others), ...finger(-60, others),
  ]
  const r = (rotate * Math.PI) / 180
  return points
    .map((p) => (mirror ? { x: -p.x, y: p.y } : p))
    .map((p) => ({ x: 300 + p.x * Math.cos(r) + p.y * Math.sin(r), y: 300 - p.x * Math.sin(r) + p.y * Math.cos(r) }))
}
