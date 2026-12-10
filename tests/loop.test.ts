import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { TimeoutError, detectLoop, withTimeout } from '../src/renderer/loop'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

test('continua depois de uma exceção, com espera, e para ao abortar', async () => {
  const abort = new AbortController()
  const errors: unknown[] = []
  let calls = 0
  const done = detectLoop(async () => {
    calls++
    if (calls === 1) throw new Error('falhou')
    if (calls === 3) abort.abort()
  }, (e) => errors.push(e), abort.signal)
  await vi.advanceTimersByTimeAsync(499)
  expect(calls).toBe(1)
  await vi.advanceTimersByTimeAsync(1)
  await done
  expect(calls).toBe(3)
  expect(errors).toEqual([new Error('falhou')])
})

test('operação travada vira TimeoutError', async () => {
  const result = expect(withTimeout(new Promise(() => {}), 5000)).rejects.toBeInstanceOf(TimeoutError)
  await vi.advanceTimersByTimeAsync(5000)
  await result
})
test('operação rápida passa o resultado e não deixa timer', async () => {
  expect(await withTimeout(Promise.resolve(7), 5000)).toBe(7)
  expect(vi.getTimerCount()).toBe(0)
})
