import type { Settings } from '../shared/settings'

export interface Point { x: number; y: number }
export type Reason = 'ok' | 'confianca' | 'dedos' | 'angulo' | 'rotacao'
export interface LResult {
  isL: boolean
  reason: Reason
  /** Abertura entre polegar e indicador, em graus. */
  angle: number
  /** Direção do indicador: 0 = para cima, positivo = direita na prévia espelhada. */
  rotation: number
  /** Polegar, indicador, médio, anelar, mindinho. */
  extended: boolean[]
}

const DEG = 180 / Math.PI
const WRIST = 0
const PINKY_MCP = 17
const THUMB = { mcp: 2, ip: 3, tip: 4 }
const INDEX = { mcp: 5, pip: 6, tip: 8 }
const OTHERS = [{ pip: 10, tip: 12 }, { pip: 14, tip: 16 }, { pip: 18, tip: 20 }]

const minus = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
const length = (v: Point) => Math.hypot(v.x, v.y)

function angleBetween(a: Point, b: Point): number {
  const product = length(a) * length(b)
  if (product === 0) return 0
  return Math.acos(Math.max(-1, Math.min(1, (a.x * b.x + a.y * b.y) / product))) * DEG
}

export function analyzeHand(points: Point[], score: number, s: Settings): LResult {
  const jointAngle = (a: number, joint: number, b: number) =>
    angleBetween(minus(points[a], points[joint]), minus(points[b], points[joint]))
  const fromPinky = (i: number) => length(minus(points[i], points[PINKY_MCP]))
  const fromWrist = (i: number) => length(minus(points[i], points[WRIST]))

  const extended = [
    // Reto e apontando para fora: cruzado sobre a palma não conta como aberto.
    jointAngle(THUMB.mcp, THUMB.ip, THUMB.tip) > 145 && fromPinky(THUMB.tip) > fromPinky(THUMB.ip),
    jointAngle(INDEX.mcp, INDEX.pip, INDEX.tip) > 150,
    ...OTHERS.map((f) => fromWrist(f.tip) > 1.1 * fromWrist(f.pip)),
  ]
  const index = minus(points[INDEX.tip], points[INDEX.mcp])
  const thumb = minus(points[THUMB.tip], points[THUMB.mcp])
  const angle = angleBetween(index, thumb)
  const rotation = length(index) === 0 ? 0 : Math.atan2(-index.x, -index.y) * DEG
  const offCenter = Math.abs(((rotation - s.rotationCenter + 540) % 360) - 180)

  const [thumbOut, indexOut, ...othersOut] = extended
  let reason: Reason = 'ok'
  if (score < s.minConfidence) reason = 'confianca'
  else if (!thumbOut || !indexOut || othersOut.some(Boolean)) reason = 'dedos'
  else if (angle < s.minAngle || angle > s.maxAngle) reason = 'angulo'
  // A folga evita que erro de ponto flutuante recuse algo exatamente no limite.
  else if (offCenter > s.rotationTolerance + 1e-6) reason = 'rotacao'

  return { isL: reason === 'ok', reason, angle, rotation, extended }
}
