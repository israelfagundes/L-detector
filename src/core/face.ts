export interface Box { x: number; y: number; w: number; h: number }

const KEEP_MS = 1000

export function largest(boxes: Box[]): Box | null {
  return boxes.reduce<Box | null>((best, b) => (!best || b.w * b.h > best.w * best.h ? b : best), null)
}

export class FaceTracker {
  private box: Box | null = null
  private seenAt = 0

  update(boxes: Box[], now: number, smoothing: number): void {
    const read = largest(boxes)
    if (!read) return
    const before = this.current(now)
    const mix = (a: number, b: number) => a * smoothing + b * (1 - smoothing)
    this.box = before
      ? { x: mix(before.x, read.x), y: mix(before.y, read.y), w: mix(before.w, read.w), h: mix(before.h, read.h) }
      : read
    this.seenAt = now
  }

  current(now: number): Box | null {
    return this.box && now - this.seenAt <= KEEP_MS ? this.box : null
  }
}

export function placeImage(face: Box, imgW: number, imgH: number, scale: number): Box {
  const h = face.h * scale
  const w = (h * imgW) / imgH
  return { x: face.x + (face.w - w) / 2, y: face.y + (face.h - h) / 2, w, h }
}
