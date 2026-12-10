import type { Box } from '../core/face'
import { HEIGHT, WIDTH } from '../shared/video'
import { coverCrop } from './camera'

export interface Overlay { image: ImageBitmap; box: Box }

export function drawOutput(ctx: CanvasRenderingContext2D, source: VideoFrame | HTMLCanvasElement, overlay: Overlay | null): void {
  const crop = source instanceof HTMLCanvasElement
    ? coverCrop(source.width, source.height)
    : coverCrop(source.displayWidth, source.displayHeight)
  ctx.drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, WIDTH, HEIGHT)
  if (overlay) {
    const { x, y, w, h } = overlay.box
    ctx.drawImage(overlay.image, x, y, w, h)
  }
}
