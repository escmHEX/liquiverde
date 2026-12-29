// Allow the API to return its structured timeout before cancelling an unresponsive connection.
const requestTimeoutMs = 8_000

export function fetchApi(url: string, options: RequestInit = {}) {
  const timeout = AbortSignal.timeout(requestTimeoutMs)
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout
  return fetch(url, { ...options, signal })
}
