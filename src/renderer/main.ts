import type { LdApi } from '../shared/ipc'
import { FrameReader } from './frameReader'
declare global { interface Window { ld: LdApi; stats: number[] } }
const ctx = document.querySelector<HTMLCanvasElement>('#c')!.getContext('2d')!
const reader = new FrameReader()
window.stats = []
let i = 0
setInterval(async () => {
  const t = performance.now()
  ;['red', 'lime', 'blue', 'white'].forEach((c, k) => { ctx.fillStyle = c; ctx.fillRect(k * 320, 0, 320, 720) })
  ctx.fillStyle = 'black'; ctx.fillRect((i++ * 8) % 1280, 300, 60, 60)
  const b = await reader.read(ctx.canvas)
  if (b) { window.ld.sendFrame(b); window.stats.push(performance.now() - t) }
}, 1000 / 30)
