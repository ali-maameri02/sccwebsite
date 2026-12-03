import { useCallback, useEffect, useRef, useState } from 'react'
import { eventApi } from '../event'

type Resource<T> = { status: 'loading' | 'ready' | 'error'; data?: T; error?: Error }

export function useEventResource<T>(path: string) {
  const [state, setState] = useState<Resource<T>>({ status: 'loading' })
  const sequence = useRef(0)
  const reload = useCallback(async () => {
    const request = ++sequence.current
    setState(previous => ({ status: 'loading', data: previous.data }))
    try {
      const data = await eventApi<T>(path)
      if (request === sequence.current) setState({ status: 'ready', data })
      return data
    } catch (reason) {
      if (request === sequence.current) setState(previous => ({ status: 'error', data: previous.data, error: reason instanceof Error ? reason : new Error('Event data unavailable.') }))
      return undefined
    }
  }, [path])
  useEffect(() => {
    void reload()
    return () => { sequence.current++ }
  }, [reload])
  return { ...state, reload }
}
