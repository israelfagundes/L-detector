import { contextBridge, ipcRenderer } from 'electron'
import type { LdApi } from '../shared/ipc'

const api: LdApi = {
  sendFrame: (frame) => ipcRenderer.send('frame', frame),
  onStatus: (cb) => {
    ipcRenderer.on('status', (_e, s) => cb(s))
    ipcRenderer.send('status:get')
  },
  loadSettings: () => ipcRenderer.invoke('settings:load'),
  saveSettings: (s) => ipcRenderer.send('settings:save', s),
  pickImage: () => ipcRenderer.invoke('image:pick'),
  saveImage: (img) => ipcRenderer.send('image:save', img),
  loadImage: () => ipcRenderer.invoke('image:load'),
}

contextBridge.exposeInMainWorld('ld', api)
