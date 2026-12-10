# L-detector Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App Electron que publica a câmera como webcam virtual e cobre o rosto com uma imagem enquanto o usuário faz um "L".

**Architecture:** O renderer lê quadros com `MediaStreamTrackProcessor` (sem `requestAnimationFrame`, que para em janela oculta), compõe num canvas de saída 1280x720 e manda RGBA ao processo main, que alimenta o ffmpeg. A detecção roda em laço próprio sobre o quadro mais recente. O debug usa um segundo canvas, que nunca é lido para a saída.

**Tech Stack:** TypeScript, Electron, electron-vite, vitest, TensorFlow.js 4.22 (webgl), hand-pose-detection 2.0.1, face-detection 1.0.3, ffmpeg.

**Spec:** `docs/superpowers/specs/2026-12-10-l-detector-design.md`

## Global Constraints

- Saída: 1280x720, 30 fps, yuv420p, sem espelhar; prévia espelhada.
- Destino: o dispositivo chamado `L-detector` em `/sys/class/video4linux/*/name`.
- Offline em execução: modelos servidos localmente, nenhuma requisição externa.
- Debug nunca entra na saída.
- Ajustes valem na hora e persistem; faixas e padrões são os da tabela da spec.
- Interface em português. `contextIsolation` e `sandbox` ligados; só a permissão `media` é concedida.

## Review Focus

1. Câmera desconectada no meio da call: mensagem e reconexão automática (Task 4).
2. Ajustes salvos inválidos ou mínimo > máximo: voltam ao padrão, o app abre (Task 1).
3. Detector lança exceção: o vídeo continua e o erro aparece na janela (Task 4).
4. Imagem corrompida: mensagem, mantém a anterior (Task 4).
5. App aberto duas vezes ou "L-detector" escolhida como câmera de entrada: instância única; a webcam virtual não aparece na lista (Tasks 2 e 4).

## Arquivos

```
src/shared/settings.ts    tipos, faixas, padrões, validação
src/core/gesture.ts       geometria: é um "L"?
src/core/trigger.ts       temporização mostrar/esconder
src/core/face.ts          maior rosto, suavização, posição da imagem
src/main/index.ts         janela, protocolo app://, IPC
src/main/virtualCamera.ts acha o dispositivo, processo ffmpeg
src/preload/index.ts      API window.ld
src/renderer/             index.html, style.css, main.ts (liga tudo),
                          camera.ts, detector.ts, panel.ts, debug.ts
src/renderer/stubs/mediapipe.ts
scripts/fetch-models.sh -> src/renderer/public/models/{hand-detector,hand-landmark,face}
tests/*.test.ts
```

---

### Task 1: Núcleo testável

**Files:** Create `package.json`, `tsconfig.json`, `.gitignore`, `src/shared/settings.ts`, `src/core/{gesture,trigger,face}.ts`; Test `tests/{settings,gesture,trigger,face}.test.ts`

**Interfaces (Produces):**

```ts
// settings.ts
interface Settings { rotationCenter: number; rotationTolerance: number; minAngle: number; maxAngle: number;
  showDelayMs: number; hideDelayMs: number; minConfidence: number; imageScale: number; smoothing: number;
  debug: boolean; cameraId: string | null }
const DEFAULTS: Settings; const RANGES: Record<NumericKey, { min: number; max: number; step: number; label: string }>
function parseSettings(raw: unknown): Settings
// gesture.ts
interface Point { x: number; y: number }
type Reason = 'ok' | 'confianca' | 'dedos' | 'angulo' | 'rotacao'
interface LResult { isL: boolean; reason: Reason; angle: number; rotation: number; extended: boolean[] /* polegar..mindinho */ }
function analyzeHand(points: Point[] /* 21 */, score: number, s: Settings): LResult
// trigger.ts
class Trigger { update(isL: boolean, now: number, s: Settings): boolean; progress(now: number, s: Settings): number /* 0..1 */ }
// face.ts
interface Box { x: number; y: number; w: number; h: number }
function largest(boxes: Box[]): Box | null
class FaceTracker { update(boxes: Box[], now: number, smoothing: number): void; current(now: number): Box | null }
function placeImage(face: Box, imgW: number, imgH: number, scale: number): Box
```

Regras que os testes não determinam:
- Índices MediaPipe: polegar 1-4, indicador 5-8, médio 9-12, anelar 13-16, mindinho 17-20, pulso 0.
- Indicador esticado: ângulo interno em 6 (5-6-8) > 150. Polegar: em 3 (2-3-4) > 145. Demais esticados: dist(ponta, pulso) > 1,1 x dist(PIP, pulso).
- `angle`: entre 5→8 e 2→4. `rotation`: `atan2(-dx, -dy)` de 5→8 em graus, isto é, 0 = para cima e positivo = direita *na prévia espelhada*. Compara com o centro pela menor diferença circular; 180 aceita tudo.
- `progress`: fração de `showDelayMs` já cumprida; 1 quando visível.
- Suavização: `novo = anterior * s + lido * (1 - s)`. Sem rosto há mais de 1000 ms, `current` é `null` e a suavização recomeça.
- `placeImage`: altura = `face.h * scale`, proporção mantida, centrada no rosto.

- [ ] **Step 1:** `git init`, `npm init`, instalar `typescript vitest` (dev); `.gitignore` com `node_modules out src/renderer/public/models`; scripts `test` (`vitest run`) e `typecheck` (`tsc --noEmit`, strict).
- [ ] **Step 2: Testes que falham.** Fixture `hand({thumb, index, others, rotate, mirror})` gera 21 pontos em `tests/hand.ts`.
  - settings: `parseSettings(null)` e `parseSettings({showDelayMs:'x'})` dão os padrões; `showDelayMs: 99999` vira 2000; `minAngle:120,maxAngle:60` restaura 50/130; ida e volta por JSON preserva.
  - gesture: L a 90 graus → ok; espelhado (outra mão) → ok; mão aberta, punho, só indicador → `dedos`; ângulo 30 → `angulo`; score 0,4 → `confianca`; tolerância 30 com centro 0: rotação 20 ok, 90 → `rotacao`; centro 170, tolerância 30: rotação -170 ok; tolerância 180: 0/90/180/-90 ok; pontos todos iguais → não L, sem NaN.
  - trigger (100/300): `false` em t=0 e `true` em t=100; piscada de 50 ms antes não dispara; visível, some só após 300 ms sem L; recupera aos 200 ms sem esconder; `showDelayMs: 0` é imediato.
  - face: maior de dois; suavização 0,5 fica no meio; 0 pula direto; aos 900 ms sem rosto ainda há posição, aos 1100 é null; rosto 100x100 em (0,0), imagem 200x100, escala 1,4 → `{x:-90,y:-20,w:280,h:140}`.
- [ ] **Step 3:** `npm test` → falha por módulos ausentes.
- [ ] **Step 4:** Implementar os quatro módulos.
- [ ] **Step 5:** `npm test && npm run typecheck` → passa. Commit `feat: gesture core`.

---

### Task 2: Webcam virtual e janela

**Files:** Create `electron.vite.config.ts`, `src/main/{index,virtualCamera}.ts`, `src/preload/index.ts`, `src/renderer/{index.html,main.ts}`; Test `tests/virtualCamera.test.ts`

**Interfaces (Produces):**

```ts
type CamStatus = { state: 'ok' | 'missing' | 'error'; message: string }
function findDevice(sysDir?: string /* '/sys/class/video4linux' */): string | null   // '/dev/video10'
function ffmpegArgs(device: string): string[]
class VirtualCamera { start(): void; write(frame: Uint8Array): boolean /* false = descartado */; stop(): void; onStatus: (s: CamStatus) => void }
// preload
window.ld: { sendFrame(f: Uint8Array): void; onStatus(cb: (s: CamStatus) => void): void;
  loadSettings(): Promise<Settings>; saveSettings(s: Settings): void;
  pickImage(): Promise<StoredImage | null>; saveImage(img: StoredImage): void; loadImage(): Promise<StoredImage | null> }
type StoredImage = { name: string; bytes: Uint8Array }
```

- `ffmpegArgs`: rawvideo rgba 1280x720 a 30 por stdin, saída `-pix_fmt yuv420p -f v4l2 <device>`.
- `write` descarta o quadro enquanto o stdin espera `drain`: atraso nunca acumula. Se o ffmpeg cair, status `error` e nova tentativa a cada 2 s.
- Esquema `app://` privilegiado (standard, secure, supportFetchAPI) serve `out/renderer`, recusando caminhos fora dele.
- `backgroundThrottling: false`; `requestSingleInstanceLock`; fechar a janela chama `stop()` e encerra.
- `pickImage` abre o diálogo (png, jpg, jpeg, webp) e só devolve os bytes. Salvar é outra chamada: `saveImage(img: StoredImage): void`, feita após a imagem decodificar, gravando em `userData`.

- [ ] **Step 1: Testes que falham:** `findDevice` em diretório temporário acha por nome, devolve null sem correspondência ou sem diretório; `ffmpegArgs('/dev/video10')` contém `1280x720`, `rgba`, `yuv420p` e termina no dispositivo.
- [ ] **Step 2:** `npm test` → falha.
- [ ] **Step 3:** Instalar `electron electron-vite vite`; implementar. `npm start` = `electron-vite build && electron .`. O renderer, por ora, envia um padrão colorido em movimento a 30 fps.
- [ ] **Step 4:** Testes passam. `npm start` e `ffmpeg -f v4l2 -i /dev/video10 -frames:v 1 out.png` mostra o padrão com cores certas; medir fps e CPU. Se não sustentar 30 fps, trocar o transporte por JPEG (`image2pipe`) antes de seguir.
- [ ] **Step 5:** Commit `feat: virtual camera output`.

---

### Task 3: Detecção com TensorFlow

**Files:** Create `scripts/fetch-models.sh`, `src/renderer/detector.ts`, `src/renderer/stubs/mediapipe.ts`; Modify `electron.vite.config.ts`, `package.json`

**Interfaces (Produces):**

```ts
interface Detection { hands: { points: Point[]; score: number; side: 'Left' | 'Right' }[]; faces: Box[]; ms: number }
async function createDetector(): Promise<{ detect(src: HTMLCanvasElement): Promise<Detection> }>
```

- Baixar, com `?tfjs-format=compressed` (conferidos, respondem 200): `https://tfhub.dev/mediapipe/tfjs-model/handpose_3d/detector/full/1`, `.../handpose_3d/landmark/full/1`, `.../face_detection/short/1`. Extrair só se `model.json` faltar. `prestart` chama o script.
- `detectorModelUrl`/`landmarkModelUrl` apontam para `app://.../models/*/model.json`; `maxHands: 2`, `runtime: 'tfjs'`, backend webgl.
- Os pacotes importam `@mediapipe/*`, que não exportam ESM: alias para o stub, com `Hands` e `FaceDetection` vazios.

- [ ] **Step 1:** Instalar dependências, criar script e stub, implementar `createDetector`, com uma detecção de aquecimento.
- [ ] **Step 2:** Rodar numa foto com rosto e mão em "L": 21 pontos, ao menos um rosto, coordenadas dentro da imagem; nenhuma requisição fora de `app://`. Anotar `ms`; se a média passar de 100, trocar para os modelos `lite`.
- [ ] **Step 3:** Commit `feat: hand and face detection`.

---

### Task 4: Câmera, composição e erros

**Files:** Create `src/renderer/camera.ts`, `src/renderer/compose.ts`; Modify `src/renderer/{main.ts,index.html}`, `style.css`; Test `tests/{camera,loop}.test.ts`

**Interfaces (Produces):**

```ts
function usableCameras(d: { kind: string; label: string; deviceId: string }[]): { deviceId: string; label: string }[]
class Camera { start(id: string | null): Promise<void>; onFrame: (f: VideoFrame) => void; onLost: () => void }
function drawOutput(ctx: CanvasRenderingContext2D, frame: CanvasImageSource, overlay: { image: ImageBitmap; box: Box } | null): void
async function detectLoop(step: () => Promise<void>, onError: (e: unknown) => void, signal: AbortSignal): Promise<void>
```

- A câmera é pedida em 1280x720 a 30; todo `VideoFrame` é fechado após o uso; quadro de outro tamanho preenche a saída cortando as sobras.
- `detectLoop` sobrevive a exceções, com 500 ms de espera após cada uma.
- Câmera perdida: mensagem e nova tentativa a cada 2 s. Imagem que não decodifica: mensagem, mantém a anterior.

- [ ] **Step 1: Testes que falham:** `usableCameras` remove microfones e `L-detector`; `detectLoop` continua após `step` lançar e chama `onError`; para ao abortar.
- [ ] **Step 2:** Implementar; ligar câmera → detector → `Trigger`/`FaceTracker` → `drawOutput` → `sendFrame`; seletor de câmera, botão de imagem e status.
- [ ] **Step 3:** Testes passam. Na saída lida de `/dev/video10`: vídeo sem espelhar e, com estado "L" forçado, imagem sobre o rosto.
- [ ] **Step 4:** Commit `feat: camera pipeline`.

---

### Task 5: Painel, debug e verificação

**Files:** Create `src/renderer/{panel,debug}.ts`, `README.md`; Modify `src/renderer/{main.ts,index.html,style.css}`

**Interfaces (Produces):**

```ts
function mountPanel(el: HTMLElement, initial: Settings, onChange: (s: Settings) => void): void
interface DebugState { detection: Detection; results: LResult[]; face: Box | null; progress: number; videoFps: number }
function drawDebug(ctx: CanvasRenderingContext2D, s: DebugState): void
```

- Um slider com valor visível por entrada de `RANGES`, checkbox de debug e "Restaurar padrões". Mínimo e máximo do ângulo não se cruzam. Salva 300 ms após a última mudança.
- `drawDebug` desenha em canvas transparente sobre a prévia. O texto fica legível apesar do espelhamento: espelham-se as coordenadas, não o canvas.

- [ ] **Step 1:** Implementar painel e debug.
- [ ] **Step 2:** `npm test && npm run typecheck && npm start`; mudar um slider altera o comportamento na hora e sobrevive ao reinício; com debug ligado, um quadro de `/dev/video10` não tem marcações.
- [ ] **Step 3:** Com o usuário: L em cada mão, rotação restrita, gesto → imagem em menos de 0,3 s, janela minimizada ou em outro workspace, webcam no Meet (Chromium) e no Zoom.
- [ ] **Step 4:** README com instalação e uso. Commit `feat: settings panel and debug overlay`.
