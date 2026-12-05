export type RequestOutcome = 'rejected' | 'not-sent' | 'uncertain'
export type FieldErrors = Record<string, string[]>
export type RequestOptions = { timeoutMs?: number; retryCsrf?: boolean }

export class ApiError extends Error {
  status?: number
  fieldErrors: FieldErrors
  outcome: RequestOutcome
  constructor(message: string, outcome: RequestOutcome, status?: number, fieldErrors: FieldErrors = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fieldErrors = fieldErrors
    this.outcome = outcome
  }
}

export function isSessionFailure(reason: unknown): reason is ApiError {
  return reason instanceof ApiError && (reason.status === 401 || reason.status === 403) && !reason.fieldErrors.code?.includes('csrf_failed')
}

function messages(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(messages)
  if (value && typeof value === 'object') return Object.values(value).flatMap(messages)
  return []
}

let csrfToken: Promise<string> | undefined

// The timer covers both response headers and body, including stalled JSON responses.
async function boundedFetch(url: string, init: RequestInit, timeoutMs: number) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { ...init, signal: controller.signal })
    let result: unknown
    try { result = await response.json() } catch {
      if (response.ok) throw new ApiError('The server response could not be read.', 'uncertain', response.status)
    }
    return { response, result }
  } finally {
    clearTimeout(timer)
  }
}

async function loadCsrfToken(timeoutMs: number): Promise<string> {
  try {
    const { response, result } = await boundedFetch('/api/csrf/', { credentials: 'same-origin', cache: 'no-store' }, timeoutMs)
    const token = result && typeof result === 'object' && 'csrfToken' in result ? result.csrfToken : undefined
    if (!response.ok || typeof token !== 'string' || !token) throw new Error()
    return token
  } catch {
    throw new ApiError('Could not initialize secure session.', 'not-sent')
  }
}

async function request<T>(path: string, method: string, payload: unknown, retryCsrf: boolean, timeoutMs: number): Promise<T> {
  const pendingToken = method === 'GET' ? undefined : (csrfToken ??= loadCsrfToken(timeoutMs))
  const token = await pendingToken?.catch(error => {
    if (csrfToken === pendingToken) csrfToken = undefined
    throw error
  })
  const image = payload instanceof Blob ? payload : undefined
  let exchange
  try {
    exchange = await boundedFetch(`/api/${path}`, {
      method, credentials: 'same-origin', cache: 'no-store',
      headers: { ...(payload !== undefined ? { 'Content-Type': image?.type || 'application/json' } : {}), ...(token ? { 'X-CSRFToken': token } : {}) },
      ...(payload === undefined ? {} : { body: image ?? JSON.stringify(payload) }),
    }, timeoutMs)
  } catch (reason) {
    if (reason instanceof ApiError) throw reason
    throw new ApiError('The request could not be completed.', method === 'GET' ? 'not-sent' : 'uncertain')
  }
  const { response, result } = exchange
  const body = result && typeof result === 'object' ? result as Record<string, unknown> : {}
  if (response.status === 403 && body.code === 'csrf_failed' && pendingToken) {
    if (csrfToken === pendingToken) csrfToken = undefined
    if (retryCsrf) return request<T>(path, method, payload, false, timeoutMs)
  }
  if (!response.ok) {
    const fieldErrors = Object.fromEntries(Object.entries(body).map(([key, value]) => [key, messages(value)]).filter(([, value]) => value.length)) as FieldErrors
    throw new ApiError(messages(body.error || body.detail || result).join(' ') || `Request failed (${response.status}).`,
      response.status >= 500 || response.status === 408 ? 'uncertain' : 'rejected', response.status, fieldErrors)
  }
  if (path === 'auth/login/' && typeof body.csrfToken === 'string') csrfToken = Promise.resolve(body.csrfToken)
  if (path === 'auth/logout/') csrfToken = undefined
  return result as T
}

export function api<T>(path: string, method = 'GET', payload?: unknown, options: RequestOptions = {}): Promise<T> {
  // Registration is never replayed automatically, including after a CSRF rejection.
  const retryCsrf = path !== 'ai-preneur/registrations/' && options.retryCsrf !== false
  return request<T>(path, method, payload, retryCsrf, options.timeoutMs ?? 15_000)
}
