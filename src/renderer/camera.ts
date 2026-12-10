import type { Box } from '../core/face'
import { DEVICE_NAME, FPS, HEIGHT, WIDTH } from '../shared/video'

export interface CameraOption { deviceId: string; label: string }

// Ainda fora das definições de DOM do TypeScript.
declare class MediaStreamTrackProcessor {
  constructor(init: { track: MediaStreamTrack; maxBufferSize?: number })
  readonly readable: ReadableStream<VideoFrame>
}

/** A própria webcam virtual fica de fora, senão o vídeo entraria em laço. */
export function usableCameras(devices: { kind: string; label: string; deviceId: string }[]): CameraOption[] {
  return devices
    .filter((d) => d.kind === 'videoinput' && !d.label.includes(DEVICE_NAME))
    .map(({ deviceId, label }) => ({ deviceId, label }))
}

/** Trecho da origem que preenche a saída sem distorcer. */
export function coverCrop(srcW: number, srcH: number): Box {
  const scale = Math.max(WIDTH / srcW, HEIGHT / srcH)
  const w = WIDTH / scale
  const h = HEIGHT / scale
  return { x: (srcW - w) / 2, y: (srcH - h) / 2, w, h }
}

export class Camera {
  /** Quem recebe o quadro não precisa fechá-lo. */
  onFrame: (f: VideoFrame) => void = () => {}
  onLost: () => void = () => {}
  private stream: MediaStream | null = null
  private generation = 0

  async start(deviceId: string): Promise<void> {
    this.stop()
    const mine = this.generation
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { deviceId: { exact: deviceId }, width: { ideal: WIDTH }, height: { ideal: HEIGHT }, frameRate: { ideal: FPS } },
    })
    if (mine !== this.generation) {
      stream.getTracks().forEach((t) => t.stop())
      return
    }
    this.stream = stream
    // Lê os quadros direto da câmera: requestAnimationFrame para quando a janela está oculta.
    const { readable } = new MediaStreamTrackProcessor({ track: stream.getVideoTracks()[0], maxBufferSize: 1 })
    void this.pump(readable.getReader(), mine)
  }

  stop(): void {
    this.generation++
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
  }

  private async pump(reader: ReadableStreamDefaultReader<VideoFrame>, mine: number): Promise<void> {
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        try {
          if (mine === this.generation) this.onFrame(value)
        } finally {
          value.close()
        }
      }
    } catch (e) {
      console.error(e)
    }
    if (mine === this.generation) {
      this.stop()
      this.onLost()
    }
  }
}
