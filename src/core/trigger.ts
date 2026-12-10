import type { Settings } from '../shared/settings'

/** Exige que o L dure antes de mostrar e tolera falhas curtas antes de esconder. */
export class Trigger {
  private visible = false
  private since: number | null = null
  private lastL = 0

  update(isL: boolean, now: number, s: Settings): boolean {
    if (isL) {
      this.lastL = now
      this.since ??= now
      if (now - this.since >= s.showDelayMs) this.visible = true
    } else if (!this.visible) {
      this.since = null
    } else if (now - this.lastL >= s.hideDelayMs) {
      this.visible = false
      this.since = null
    }
    return this.visible
  }

  progress(now: number, s: Settings): number {
    if (this.visible) return 1
    if (this.since === null) return 0
    return s.showDelayMs === 0 ? 1 : Math.min(1, (now - this.since) / s.showDelayMs)
  }
}
