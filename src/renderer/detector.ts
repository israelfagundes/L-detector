import '@tensorflow/tfjs-backend-webgl'
import * as tf from '@tensorflow/tfjs-core'
import * as faces from '@tensorflow-models/face-detection'
import * as hands from '@tensorflow-models/hand-pose-detection'
import type { Box } from '../core/face'
import type { Point } from '../core/gesture'
import { HEIGHT, WIDTH } from '../shared/video'

export interface DetectedHand { points: Point[]; score: number; side: 'Left' | 'Right' }
export interface Detection { hands: DetectedHand[]; faces: Box[]; ms: number }
export interface Detector { detect(src: HTMLCanvasElement): Promise<Detection> }

const model = (name: string) => new URL(`/models/${name}/model.json`, location.href).href

export async function createDetector(): Promise<Detector> {
  if (!(await tf.setBackend('webgl'))) throw new Error('A GPU não está disponível para o TensorFlow')
  await tf.ready()

  const [hand, face] = await Promise.all([
    hands.createDetector(hands.SupportedModels.MediaPipeHands, {
      runtime: 'tfjs',
      maxHands: 2,
      detectorModelUrl: model('hand-detector'),
      landmarkModelUrl: model('hand-landmark'),
    }),
    faces.createDetector(faces.SupportedModels.MediaPipeFaceDetector, {
      runtime: 'tfjs',
      maxFaces: 4,
      detectorModelUrl: model('face'),
    }),
  ])

  const detector: Detector = {
    async detect(src) {
      const start = performance.now()
      const foundHands = await hand.estimateHands(src)
      const foundFaces = await face.estimateFaces(src)
      return {
        hands: foundHands.map((h) => ({ points: h.keypoints.map(({ x, y }) => ({ x, y })), score: h.score, side: h.handedness })),
        faces: foundFaces.map(({ box }) => ({ x: box.xMin, y: box.yMin, w: box.width, h: box.height })),
        ms: performance.now() - start,
      }
    },
  }

  // Aquecimento: a primeira execução compila os shaders e é bem mais lenta.
  const blank = document.createElement('canvas')
  blank.width = WIDTH
  blank.height = HEIGHT
  blank.getContext('2d')!.fillRect(0, 0, WIDTH, HEIGHT)
  await detector.detect(blank)
  return detector
}
