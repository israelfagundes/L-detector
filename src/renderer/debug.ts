import type { Box } from '../core/face'
import type { LResult, Reason } from '../core/gesture'
import { HEIGHT, WIDTH } from '../shared/video'
import type { Detection } from './detector'

export interface DebugState {
  detection: Detection
  results: LResult[]
  face: Box | null
  progress: number
  visible: boolean
  videoFps: number
}

const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]]
const FINGERS = ['polegar', 'indicador', 'médio', 'anelar', 'mindinho']
const REASONS: Record<Reason, string> = {
  ok: 'É UM L',
  confianca: 'não é L: confiança baixa',
  dedos: 'não é L: só polegar e indicador devem estar abertos',
  angulo: 'não é L: ângulo fora da faixa',
  rotacao: 'não é L: rotação fora da faixa',
}
const GREEN = '#6ee787'
const ORANGE = '#ffb454'
const BLUE = '#7cc7ff'

// A prévia é espelhada por CSS e este canvas não, para o texto ficar legível.
const mx = (x: number) => WIDTH - x

function text(ctx: CanvasRenderingContext2D, lines: string[], x: number, y: number, color: string): void {
  ctx.font = '20px ui-monospace, monospace'
  ctx.textBaseline = 'top'
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 16
  const h = lines.length * 26 + 10
  const left = Math.max(0, Math.min(WIDTH - w, x))
  const top = Math.max(0, Math.min(HEIGHT - h, y))
  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)'
  ctx.fillRect(left, top, w, h)
  ctx.fillStyle = color
  lines.forEach((l, i) => ctx.fillText(l, left + 8, top + 8 + i * 26))
}

function drawBox(ctx: CanvasRenderingContext2D, b: Box, color: string, dash: number[]): void {
  ctx.setLineDash(dash)
  ctx.strokeStyle = color
  ctx.strokeRect(mx(b.x + b.w), b.y, b.w, b.h)
  ctx.setLineDash([])
}

export function drawDebug(ctx: CanvasRenderingContext2D, s: DebugState): void {
  ctx.clearRect(0, 0, WIDTH, HEIGHT)
  ctx.lineWidth = 3

  for (const f of s.detection.faces) drawBox(ctx, f, BLUE, [8, 6])
  if (s.face) {
    drawBox(ctx, s.face, BLUE, [])
    text(ctx, ['rosto'], mx(s.face.x + s.face.w), s.face.y - 40, BLUE)
  }

  s.detection.hands.forEach((hand, i) => {
    const r = s.results[i]
    const color = r.isL ? GREEN : ORANGE
    ctx.strokeStyle = ctx.fillStyle = color
    for (const [a, b] of BONES) {
      ctx.beginPath()
      ctx.moveTo(mx(hand.points[a].x), hand.points[a].y)
      ctx.lineTo(mx(hand.points[b].x), hand.points[b].y)
      ctx.stroke()
    }
    for (const p of hand.points) {
      ctx.beginPath()
      ctx.arc(mx(p.x), p.y, 5, 0, Math.PI * 2)
      ctx.fill()
    }
    const open = FINGERS.filter((_, f) => r.extended[f]).join(', ') || 'nenhum'
    const left = Math.min(...hand.points.map((p) => mx(p.x)))
    const bottom = Math.max(...hand.points.map((p) => p.y))
    text(ctx, [
      REASONS[r.reason],
      `abertos: ${open}`,
      `ângulo ${r.angle.toFixed(0)}°  rotação ${r.rotation.toFixed(0)}°  confiança ${hand.score.toFixed(2)}`,
    ], left, bottom + 14, color)
  })

  text(ctx, [
    `vídeo ${s.videoFps.toFixed(0)} fps   detecção ${s.detection.ms.toFixed(0)} ms`,
    `mãos ${s.detection.hands.length}   rostos ${s.detection.faces.length}`,
    `gesto ${Math.round(s.progress * 100)}%${s.visible ? '   IMAGEM ATIVA' : ''}`,
  ], 12, 12, s.visible ? GREEN : '#ffffff')
}
