import { useCallback, useEffect, useRef, useState } from 'react'
import { generatePassQR } from './passQRCode'

export type PassQRState = { status: 'generating' | 'ready' | 'failed' | 'disabled'; code: string; image?: string }

export function usePassQRCode(code: string, authorized: boolean) {
  const [state, setState] = useState<PassQRState>({ status: 'generating', code })
  const sequence = useRef(0)
  const generate = useCallback(async () => {
    const request = ++sequence.current
    if (!authorized) { setState({ status: 'disabled', code }); return }
    setState({ status: 'generating', code })
    try {
      const image = await generatePassQR(code)
      if (request === sequence.current) setState({ status: 'ready', code, image })
    } catch {
      if (request === sequence.current) setState({ status: 'failed', code })
    }
  }, [code, authorized])
  useEffect(() => {
    void generate()
    return () => { sequence.current++ }
  }, [generate])
  // Never expose an old QR during a credential/status change before effects run.
  const current: PassQRState = !authorized ? { status: 'disabled', code } : state.code === code ? state : { status: 'generating', code }
  return { ...current, retry: generate }
}
