import { FaceTracker, placeImage } from '../core/face'
import { analyzeHand, type LResult } from '../core/gesture'
import { Trigger } from '../core/trigger'
import type { LdApi, StoredImage } from '../shared/ipc'
import type { Settings } from '../shared/settings'
import { HEIGHT, WIDTH } from '../shared/video'
import { Camera, usableCameras } from './camera'
import { drawOutput, type Overlay } from './compose'
import { drawDebug } from './debug'
import { createDetector, type Detection, type Detector } from './detector'
import { FrameReader, GpuLostError } from './frameReader'
import { TimeoutError, detectLoop, withTimeout } from './loop'
import { mountPanel } from './panel'

declare global {
  interface Window { ld: LdApi }
}

const SAVE_MS = 300
const CAMERA_RETRY_MS = 2000
const DETECT_TIMEOUT_MS = 5000
const RELOAD_MS = 1000

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))

const output = $<HTMLCanvasElement>('output')
const outputCtx = output.getContext('2d')!
const debugCanvas = $<HTMLCanvasElement>('debug')
const debugCtx = debugCanvas.getContext('2d')!
// Quadro sem a imagem por cima: é o que o TensorFlow analisa.
const raw = document.createElement('canvas')
raw.width = WIDTH
raw.height = HEIGHT
const rawCtx = raw.getContext('2d')!

// ---- avisos ----
const notices = new Map<string, string>()
function notice(key: string, message: string | null): void {
  if ((notices.get(key) ?? null) === message) return
  if (message) notices.set(key, message)
  else notices.delete(key)
  $('notices').replaceChildren(...[...notices.values()].map((m) => Object.assign(document.createElement('li'), { textContent: m })))
}

// Depois que a GPU reinicia, nem o vídeo nem o TensorFlow se recuperam: só recarregando a janela.
let reloading = false
function reload(): void {
  if (reloading) return
  reloading = true
  notice('gpu', 'A GPU parou de responder. Reiniciando o vídeo…')
  setTimeout(() => location.reload(), RELOAD_MS)
}

// ---- ajustes ----
let settings: Settings = await window.ld.loadSettings()
let saveTimer = 0
function changeSettings(s: Settings): void {
  // O painel não conhece a câmera, escolhida fora dele.
  settings = { ...s, cameraId: settings.cameraId }
  debugCanvas.hidden = !settings.debug
  saveSoon()
}
function saveSoon(): void {
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => window.ld.saveSettings(settings), SAVE_MS)
}
window.addEventListener('pagehide', () => window.ld.saveSettings(settings))
debugCanvas.hidden = !settings.debug
mountPanel($('panel'), settings, changeSettings)

// ---- imagem ----
let image: ImageBitmap | null = null
async function useImage(stored: StoredImage): Promise<boolean> {
  try {
    const next = await createImageBitmap(new Blob([stored.bytes as BlobPart]))
    image?.close()
    image = next
    $('image-name').textContent = stored.name
    notice('image', null)
    return true
  } catch {
    notice('image', `Não consegui abrir "${stored.name}". Escolha uma imagem PNG, JPG ou WebP.`)
    return false
  }
}
$('pick').addEventListener('click', async () => {
  const picked = await window.ld.pickImage()
  if (picked && (await useImage(picked))) window.ld.saveImage(picked)
})
notice('image', 'Escolha uma imagem para cobrir o rosto.')
void window.ld.loadImage().then((stored) => stored && useImage(stored))

// ---- webcam virtual ----
window.ld.onStatus((s) => {
  $('status').textContent = s.message
  $('status').dataset.state = s.state
})

// ---- vídeo ----
const trigger = new Trigger()
const tracker = new FaceTracker()
const reader = new FrameReader()
const camera = new Camera()
let visible = false
let frames = 0
let fps = 0

function overlay(): Overlay | null {
  const face = visible && image ? tracker.current(performance.now()) : null
  return face && image ? { image, box: placeImage(face, image.width, image.height, settings.imageScale) } : null
}

camera.onFrame = (frame) => {
  frames++
  drawOutput(rawCtx, frame, null)
  drawOutput(outputCtx, raw, overlay())
  reader.read(output).then(
    (pixels) => {
      if (pixels) window.ld.sendFrame(pixels)
      notice('output', null)
    },
    (e) => (e instanceof GpuLostError ? reload() : notice('output', `Falha ao preparar o vídeo: ${e.message}`)),
  )
}

let countedAt = performance.now()
let counted = 0
setInterval(() => {
  const now = performance.now()
  fps = ((frames - counted) * 1000) / (now - countedAt)
  counted = frames
  countedAt = now
}, 1000)

// ---- câmera ----
const select = $<HTMLSelectElement>('camera')
let retry = 0

async function listCameras() {
  const cameras = usableCameras(await navigator.mediaDevices.enumerateDevices())
  select.replaceChildren(...cameras.map((c) => new Option(c.label || 'Câmera', c.deviceId)))
  if (settings.cameraId && !cameras.some((c) => c.deviceId === settings.cameraId)) {
    select.prepend(new Option('Câmera desconectada', settings.cameraId))
  }
  if (settings.cameraId) select.value = settings.cameraId
  return cameras
}

async function connect(): Promise<void> {
  clearTimeout(retry)
  try {
    const cameras = await listCameras()
    const id = settings.cameraId ?? cameras[0]?.deviceId
    if (!id) throw new DOMException('', 'NotFoundError')
    select.value = id
    await camera.start(id)
    // Fixa a câmera padrão: sem isso, desconectá-la abriria outra no meio da call.
    if (settings.cameraId === null) {
      settings = { ...settings, cameraId: id }
      saveSoon()
    }
    notice('camera', null)
  } catch (e) {
    const { name, message } = e as DOMException
    const text: Record<string, string> = {
      NotFoundError: 'Nenhuma câmera encontrada. Conecte uma câmera.',
      OverconstrainedError: 'A câmera escolhida não está conectada. Conecte-a ou escolha outra.',
      NotReadableError: 'A câmera está em uso por outro programa. Feche-o ou escolha outra.',
    }
    lostCamera(text[name] ?? `Não consegui abrir a câmera: ${message}`)
  }
}
function lostCamera(message: string): void {
  notice('camera', message)
  clearTimeout(retry)
  retry = window.setTimeout(connect, CAMERA_RETRY_MS)
}
camera.onLost = () => lostCamera('A câmera foi desconectada. Tentando de novo…')
select.addEventListener('change', () => {
  settings = { ...settings, cameraId: select.value }
  saveSoon()
  void connect()
})
navigator.mediaDevices.addEventListener('devicechange', () => void listCameras())
void connect()

// ---- detecção ----
let detector: Detector | null = null
let analyzed = 0

function applyDetection(detection: Detection): void {
  const now = performance.now()
  const results: LResult[] = detection.hands.map((h) => analyzeHand(h.points, h.score, settings))
  tracker.update(detection.faces, now, settings.smoothing)
  visible = trigger.update(results.some((r) => r.isL), now, settings)
  if (settings.debug) {
    drawDebug(debugCtx, {
      detection, results, visible, videoFps: fps,
      face: tracker.current(now),
      progress: trigger.progress(now, settings),
    })
  }
}

notice('detector', 'Carregando o TensorFlow…')
void detectLoop(
  async () => {
    detector ??= await createDetector()
    if (frames === analyzed) {
      await sleep(5)
      return
    }
    analyzed = frames
    applyDetection(await withTimeout(detector.detect(raw), DETECT_TIMEOUT_MS))
    notice('detector', null)
  },
  (e) => {
    console.error(e)
    visible = trigger.update(false, performance.now(), settings)
    if (e instanceof TimeoutError) return reload()
    notice('detector', `A detecção falhou: ${e instanceof Error ? e.message : e}. Tentando de novo…`)
  },
  new AbortController().signal,
)
