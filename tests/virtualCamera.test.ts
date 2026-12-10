import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { FRAME_BYTES, VirtualCamera, ffmpegArgs, findDevice, type CamStatus } from '../src/main/virtualCamera'

function sysDir(devices: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'ld-'))
  for (const [id, name] of Object.entries(devices)) {
    mkdirSync(join(dir, id))
    writeFileSync(join(dir, id, 'name'), name + '\n')
  }
  return dir
}

let cam: VirtualCamera | null = null
afterEach(() => cam?.stop())

function run(command: [string, string[]], device: string | null = '/dev/null') {
  const seen: CamStatus[] = []
  cam = new VirtualCamera({ find: () => device, command: () => command, retryMs: 20, settleMs: 20 })
  cam.onStatus = (s) => seen.push(s)
  cam.start()
  return { cam, seen }
}

test('acha o dispositivo pelo nome', () => {
  expect(findDevice(sysDir({ video0: 'Integrated Camera', video10: 'L-detector' }))).toBe('/dev/video10')
})
test('sem dispositivo ou sem diretório devolve null', () => {
  expect(findDevice(sysDir({ video0: 'Integrated Camera' }))).toBeNull()
  expect(findDevice('/nao/existe')).toBeNull()
})
test('argumentos do ffmpeg', () => {
  const args = ffmpegArgs('/dev/video10')
  expect(args).toEqual(expect.not.arrayContaining(['rgba']))
  expect(args).toEqual(expect.arrayContaining(['1280x720', 'yuv420p', 'v4l2']))
  expect(FRAME_BYTES).toBe(1280 * 720 * 1.5)
  expect(args.at(-1)).toBe('/dev/video10')
})
test('avisa quando o dispositivo não existe e continua procurando', async () => {
  const { seen } = run(['cat', []], null)
  await vi.waitFor(() => expect(seen.filter((s) => s.state === 'missing').length).toBeGreaterThan(1))
})
test('processo que cai gera erro e nova tentativa', async () => {
  const { seen } = run(['false', []])
  await vi.waitFor(() => expect(seen.filter((s) => s.state === 'error').length).toBeGreaterThan(1))
})
test('programa inexistente vira erro, sem derrubar o app', async () => {
  const { seen } = run(['programa-que-nao-existe', []])
  await vi.waitFor(() => expect(seen.at(-1)?.state).toBe('error'))
})
test('descarta quadros enquanto o consumidor está parado', async () => {
  const { cam, seen } = run(['sleep', ['5']])
  await vi.waitFor(() => expect(seen.at(-1)?.state).toBe('ok'))
  expect(cam.write(new Uint8Array(FRAME_BYTES))).toBe(true)
  expect(cam.write(new Uint8Array(FRAME_BYTES))).toBe(false)
})
test('recusa quadro de tamanho errado', async () => {
  const { cam, seen } = run(['sleep', ['5']])
  await vi.waitFor(() => expect(seen.at(-1)?.state).toBe('ok'))
  expect(cam.write(new Uint8Array(10))).toBe(false)
})
