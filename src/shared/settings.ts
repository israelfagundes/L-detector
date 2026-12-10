export interface Settings {
  rotationCenter: number
  rotationTolerance: number
  minAngle: number
  maxAngle: number
  showDelayMs: number
  hideDelayMs: number
  minConfidence: number
  imageScale: number
  smoothing: number
  debug: boolean
  cameraId: string | null
}

export type NumericKey = Exclude<keyof Settings, 'debug' | 'cameraId'>

export const DEFAULTS: Settings = {
  rotationCenter: 0,
  rotationTolerance: 180,
  minAngle: 50,
  maxAngle: 130,
  showDelayMs: 100,
  hideDelayMs: 300,
  minConfidence: 0.5,
  imageScale: 1.4,
  smoothing: 0.5,
  debug: false,
  cameraId: null,
}

export interface Range { min: number; max: number; step: number; label: string; unit: string; hint: string }

export const RANGES: Record<NumericKey, Range> = {
  rotationCenter: { min: -180, max: 180, step: 5, label: 'Direção do gesto', unit: '°', hint: 'Para onde o indicador aponta na prévia. 0 é para cima, 90 é para a direita.' },
  rotationTolerance: { min: 10, max: 180, step: 5, label: 'Tolerância de rotação', unit: '°', hint: 'Quanto o gesto pode desviar dessa direção. 180 aceita qualquer rotação.' },
  minAngle: { min: 20, max: 160, step: 1, label: 'Ângulo mínimo do L', unit: '°', hint: 'Menor abertura aceita entre polegar e indicador.' },
  maxAngle: { min: 20, max: 160, step: 1, label: 'Ângulo máximo do L', unit: '°', hint: 'Maior abertura aceita entre polegar e indicador.' },
  showDelayMs: { min: 0, max: 2000, step: 50, label: 'Duração para mostrar', unit: ' ms', hint: 'Quanto tempo o L precisa durar até a imagem aparecer.' },
  hideDelayMs: { min: 0, max: 2000, step: 50, label: 'Tempo para esconder', unit: ' ms', hint: 'Quanto tempo a imagem fica depois que o L se desfaz.' },
  minConfidence: { min: 0, max: 1, step: 0.05, label: 'Confiança mínima', unit: '', hint: 'Quão seguro o modelo precisa estar sobre a mão.' },
  imageScale: { min: 0.5, max: 3, step: 0.05, label: 'Tamanho da imagem', unit: 'x', hint: 'Altura da imagem em relação ao rosto.' },
  smoothing: { min: 0, max: 0.95, step: 0.05, label: 'Suavização', unit: '', hint: 'Mais alto treme menos, mas demora mais a seguir o rosto.' },
}

export const NUMERIC_KEYS = Object.keys(RANGES) as NumericKey[]

export function parseSettings(raw: unknown): Settings {
  const input = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const s: Settings = { ...DEFAULTS }
  for (const key of NUMERIC_KEYS) {
    const value = input[key]
    if (typeof value === 'number' && Number.isFinite(value)) {
      s[key] = Math.min(RANGES[key].max, Math.max(RANGES[key].min, value))
    }
  }
  if (s.minAngle > s.maxAngle) {
    s.minAngle = DEFAULTS.minAngle
    s.maxAngle = DEFAULTS.maxAngle
  }
  if (typeof input.debug === 'boolean') s.debug = input.debug
  if (typeof input.cameraId === 'string') s.cameraId = input.cameraId
  return s
}
