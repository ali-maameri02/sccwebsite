import { useEffect, useState } from 'react'
import { Icon } from './Icon'
import { passCode } from './workspace'

export function Pass({ id }: { id: string }) {
  const [source, setSource] = useState('')
  const [error, setError] = useState(false)
  const code = passCode(id)
  useEffect(() => {
    let active = true
    void import('qrcode').then(({ toDataURL }) => toDataURL(code, { width: 256, margin: 2 })).then(url => { if (active) setSource(url) }).catch(() => { if (active) setError(true) })
    return () => { active = false }
  }, [code])
  return <div className="mt-5 rounded-xl border border-[#ebe4f4] bg-white p-4 text-center">
    {source ? <img src={source} alt="QR code for this demo event pass" className="mx-auto size-40" width="160" height="160" /> : <p className="text-sm">{error ? 'QR image unavailable. Use the code below.' : 'Generating QR code…'}</p>}
    <code className="block break-all text-xs text-[#5b209c]">{code}</code>
    {source && <a href={source} download="scc-demo-pass.png" className="dash-button mt-3"><Icon name="download" className="size-4" /> Download QR pass</a>}
  </div>
}
