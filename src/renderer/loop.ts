const ERROR_WAIT_MS = 500

/** Repete `step` até abortar. Uma exceção é avisada e não encerra o laço. */
export async function detectLoop(step: () => Promise<void>, onError: (e: unknown) => void, signal: AbortSignal): Promise<void> {
  while (!signal.aborted) {
    try {
      await step()
    } catch (e) {
      onError(e)
      await new Promise((done) => setTimeout(done, ERROR_WAIT_MS))
    }
  }
}

export class TimeoutError extends Error {}

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(`sem resposta em ${ms / 1000} s`)), ms)
  })
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer))
}
