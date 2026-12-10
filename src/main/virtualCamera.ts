import { spawn, type ChildProcess } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { CamStatus } from '../shared/ipc'
import { DEVICE_NAME, FPS, FRAME_BYTES, HEIGHT, WIDTH } from '../shared/video'

export type { CamStatus }
export { FRAME_BYTES }

export function findDevice(sysDir = '/sys/class/video4linux'): string | null {
  try {
    for (const id of readdirSync(sysDir)) {
      if (readFileSync(join(sysDir, id, 'name'), 'utf8').trim() === DEVICE_NAME) return `/dev/${id}`
    }
  } catch {
    // Sem módulo de vídeo carregado, o diretório não existe.
  }
  return null
}

export function ffmpegArgs(device: string): string[] {
  return [
    '-hide_banner', '-loglevel', 'error',
    '-f', 'rawvideo', '-pixel_format', 'yuv420p', '-video_size', `${WIDTH}x${HEIGHT}`, '-framerate', String(FPS), '-i', 'pipe:0',
    '-f', 'v4l2', device,
  ]
}

interface Options {
  find: () => string | null
  command: (device: string) => [string, string[]]
  retryMs: number
  settleMs: number
}

export class VirtualCamera {
  onStatus: (s: CamStatus) => void = () => {}
  private child: ChildProcess | null = null
  private busy = false
  private stopped = true
  private retry: NodeJS.Timeout | null = null
  private readonly options: Options

  constructor(options: Partial<Options> = {}) {
    this.options = { find: findDevice, command: (d) => ['ffmpeg', ffmpegArgs(d)], retryMs: 2000, settleMs: 500, ...options }
  }

  start(): void {
    this.stopped = false
    this.open()
  }

  /** Devolve false se o quadro foi descartado: nunca enfileira, para não acumular atraso. */
  write(frame: Uint8Array): boolean {
    const stdin = this.child?.stdin
    if (!stdin?.writable || this.busy || frame.byteLength !== FRAME_BYTES) return false
    this.busy = !stdin.write(frame)
    return true
  }

  stop(): void {
    this.stopped = true
    if (this.retry) clearTimeout(this.retry)
    this.child?.kill()
    this.child = null
  }

  private open(): void {
    const device = this.options.find()
    if (!device) {
      this.fail({ state: 'missing', message: 'Webcam virtual não encontrada. Rode: sudo modprobe v4l2loopback' })
      return
    }
    const [command, args] = this.options.command(device)
    const child = spawn(command, args, { stdio: ['pipe', 'ignore', 'pipe'] })
    this.child = child
    this.busy = false

    let detail = ''
    let ended = false
    const settled = setTimeout(() => {
      if (!this.stopped) this.onStatus({ state: 'ok', message: `Transmitindo para "${DEVICE_NAME}"` })
    }, this.options.settleMs)
    const end = (reason: string) => {
      if (ended) return
      ended = true
      clearTimeout(settled)
      if (this.child === child) this.child = null
      if (!this.stopped) this.fail({ state: 'error', message: `A transmissão parou: ${reason}. Tentando de novo…` })
    }
    child.stdin!.on('drain', () => { if (this.child === child) this.busy = false })
    child.stdin!.on('error', () => {}) // O evento close já trata a queda.
    child.stderr!.on('data', (d) => { detail = (detail + d).slice(-300) })
    child.on('error', (e) => end(e.message))
    child.on('close', (code) => end(detail.trim() || `ffmpeg encerrou (código ${code})`))
  }

  private fail(status: CamStatus): void {
    this.onStatus(status)
    this.retry = setTimeout(() => this.open(), this.options.retryMs)
  }
}
