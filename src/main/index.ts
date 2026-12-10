import { readFileSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { basename, isAbsolute, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { BrowserWindow, app, dialog, ipcMain, net, protocol, session } from 'electron'
import type { CamStatus, StoredImage } from '../shared/ipc'
import { parseSettings } from '../shared/settings'
import { VirtualCamera } from './virtualCamera'

const HOME = 'app://l-detector/'
const RENDERER = join(app.getAppPath(), 'out/renderer')
const userFile = (name: string) => join(app.getPath('userData'), name)

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
])

let win: BrowserWindow | null = null
const camera = new VirtualCamera()
let status: CamStatus = { state: 'missing', message: 'Iniciando…' }

function sendStatus(): void {
  if (win && !win.isDestroyed()) win.webContents.send('status', status)
}

function readJson(name: string): unknown {
  try {
    return JSON.parse(readFileSync(userFile(name), 'utf8'))
  } catch {
    return null
  }
}

function serveRenderer(request: Request): Response | Promise<Response> {
  const pathname = decodeURIComponent(new URL(request.url).pathname)
  const file = resolve(RENDERER, '.' + (pathname === '/' ? '/index.html' : pathname))
  const inside = relative(RENDERER, file)
  if (!inside || inside.startsWith('..') || isAbsolute(inside)) return new Response('bad', { status: 400 })
  return net.fetch(pathToFileURL(file).toString())
}

function registerIpc(): void {
  ipcMain.on('frame', (_e, frame: Uint8Array) => camera.write(frame))
  ipcMain.on('status:get', sendStatus)
  ipcMain.handle('settings:load', () => parseSettings(readJson('settings.json')))
  ipcMain.on('settings:save', (_e, s: unknown) => {
    writeFileSync(userFile('settings.json'), JSON.stringify(parseSettings(s), null, 2))
  })
  ipcMain.handle('image:pick', async (): Promise<StoredImage | null> => {
    const { filePaths } = await dialog.showOpenDialog(win!, {
      title: 'Escolher imagem',
      properties: ['openFile'],
      filters: [{ name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
    })
    if (!filePaths[0]) return null
    return { name: basename(filePaths[0]), bytes: await readFile(filePaths[0]) }
  })
  ipcMain.on('image:save', (_e, img: StoredImage) => {
    writeFileSync(userFile('image.bin'), img.bytes)
    writeFileSync(userFile('image.json'), JSON.stringify({ name: img.name }))
  })
  ipcMain.handle('image:load', async (): Promise<StoredImage | null> => {
    const meta = readJson('image.json') as { name?: unknown } | null
    if (typeof meta?.name !== 'string') return null
    try {
      return { name: meta.name, bytes: await readFile(userFile('image.bin')) }
    } catch {
      return null
    }
  })
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 1120,
    height: 760,
    title: 'L-detector',
    autoHideMenuBar: true,
    backgroundColor: '#14171a',
    webPreferences: {
      preload: join(app.getAppPath(), 'out/preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      // A transmissão precisa seguir com a janela minimizada ou em outro workspace.
      backgroundThrottling: false,
    },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => {
    // Recarregar a própria página é como o vídeo se recupera de uma queda da GPU.
    if (e.url !== HOME) e.preventDefault()
  })
  win.on('closed', () => {
    win = null
    app.quit()
  })
  void win.loadURL(HOME)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore()
    win?.focus()
  })
  app.on('will-quit', () => camera.stop())
  void app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_wc, permission, done) => done(permission === 'media'))
    session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media')
    protocol.handle('app', serveRenderer)
    registerIpc()
    camera.onStatus = (s) => {
      status = s
      sendStatus()
    }
    camera.start()
    createWindow()
  })
}
