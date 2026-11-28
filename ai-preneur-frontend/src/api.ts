let csrfToken: Promise<string> | undefined

async function loadCsrfToken(): Promise<string> {
  const response = await fetch('/api/csrf/', { credentials: 'same-origin', cache: 'no-store' })
  if (!response.ok) throw new Error('Could not initialize secure session.')
  const { csrfToken: token } = await response.json()
  if (typeof token !== 'string' || !token) throw new Error('Could not initialize secure session.')
  return token
}

async function request<T>(path: string, method: string, payload: unknown, retryCsrf: boolean): Promise<T> {
  const pendingToken = method === 'GET' ? undefined : (csrfToken ??= loadCsrfToken())
  const token = await pendingToken?.catch(error => {
    if (csrfToken === pendingToken) csrfToken = undefined
    throw error
  })
  const image = payload instanceof Blob ? payload : undefined
  const response = await fetch(`/api/${path}`, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { ...(payload !== undefined ? { 'Content-Type': image?.type || 'application/json' } : {}),
      ...(token ? { 'X-CSRFToken': token } : {}) },
    ...(payload === undefined ? {} : { body: image ?? JSON.stringify(payload) }),
  })
  let result: any
  try { result = await response.json() } catch { throw new Error(`Server returned HTTP ${response.status}.`) }
  if (response.status === 403 && result.code === 'csrf_failed' && pendingToken) {
    if (csrfToken === pendingToken) csrfToken = undefined
    if (retryCsrf) return request<T>(path, method, payload, false)
  }
  if (!response.ok) throw new Error(result.error || result.detail || Object.values(result).flat().filter(value => typeof value === 'string').join(' ') || `Request failed (${response.status}).`)
  if (path === 'auth/login/' && typeof result.csrfToken === 'string') {
    csrfToken = Promise.resolve(result.csrfToken)
  }
  if (path === 'auth/logout/') csrfToken = undefined
  return result as T
}

export function api<T>(path: string, method = 'GET', payload?: unknown): Promise<T> {
  return request<T>(path, method, payload, true)
}
