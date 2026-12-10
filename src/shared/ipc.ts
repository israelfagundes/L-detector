import type { Settings } from './settings'

export interface CamStatus { state: 'ok' | 'missing' | 'error'; message: string }
export interface StoredImage { name: string; bytes: Uint8Array }

export interface LdApi {
  sendFrame(frame: Uint8Array): void
  onStatus(cb: (s: CamStatus) => void): void
  loadSettings(): Promise<Settings>
  saveSettings(s: Settings): void
  pickImage(): Promise<StoredImage | null>
  saveImage(img: StoredImage): void
  loadImage(): Promise<StoredImage | null>
}
