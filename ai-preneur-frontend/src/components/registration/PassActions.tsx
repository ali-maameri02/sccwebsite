import { useRef, useState } from 'react'
import { usePreferences } from '../../preferences'
import { Icon } from '../Icon'

export function PassActions({ code, image, onExit }: { code: string; image?: string; onExit: () => void }) {
  const { t } = usePreferences()
  const [feedback, setFeedback] = useState('')
  const [copying, setCopying] = useState(false)
  const copyingRef = useRef(false)
  async function copy() {
    if (copyingRef.current) return
    copyingRef.current = true
    setCopying(true)
    setFeedback('')
    try {
      if (!navigator.clipboard?.writeText) throw new Error()
      await navigator.clipboard.writeText(code)
      setFeedback('Registration code copied.')
    } catch {
      setFeedback('Could not copy the code. Select and copy the readable registration code on your pass.')
    } finally {
      copyingRef.current = false
      setCopying(false)
    }
  }
  function print() {
    setFeedback('')
    try {
      if (typeof window.print !== 'function') throw new Error()
      window.print()
      setFeedback('Use your browser’s print dialog to print or save as PDF. Closing the dialog does not confirm that a file was saved.')
    } catch { setFeedback('Printing could not be started. Use your browser’s print menu.') }
  }
  return <div className="confirmation-actions">
    <div className="confirmation-action-buttons">
      <button className="registration-journey-primary" type="button" disabled={!image} onClick={print}>{t('Print / Save as PDF')}</button>
      {image && <a className="registration-journey-secondary" href={image} download="AI-PRENEUR-QR.png"><Icon name="download" size={18} />{t('Download QR code (PNG)')}</a>}
      <button className="confirmation-tertiary" type="button" disabled={copying} onClick={() => void copy()} aria-describedby="confirmation-action-feedback">{t(copying ? 'Copying…' : 'Copy registration code')}</button>
    </div>
    <p id="confirmation-action-feedback" role="status" aria-live="polite">{t(feedback)}</p>
    {!image && <p className="confirmation-action-help">{t('QR download and printing become available when the QR code is ready. You can copy your registration code now.')}</p>}
    <button className="confirmation-back" type="button" onClick={onExit}>{t('Back to event')}<Icon name="arrow" size={18} /></button>
  </div>
}
