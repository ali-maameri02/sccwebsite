import { useEffect, useRef, useState } from 'react'
import { usePreferences } from '../../preferences'
import { ReceptionCameraController, type CameraStatus, type CameraDevice } from './cameraController'

export function CameraScanner({ enabled, sessionKey, onCode }: { enabled: boolean; sessionKey: string; onCode: (code: string) => void }) {
  const { t } = usePreferences()
  const video = useRef<HTMLVideoElement>(null)
  const controller = useRef<ReceptionCameraController | null>(null)
  const callback = useRef(onCode); callback.current = onCode
  const [status, setStatus] = useState<CameraStatus>('idle')
  const [message, setMessage] = useState('')
  const [cameras, setCameras] = useState<CameraDevice[]>([])
  const [camera, setCamera] = useState('environment')
  useEffect(() => {
    if (!video.current) return
    const session = new ReceptionCameraController(video.current, code => callback.current(code), (next, error = '', devices) => { setStatus(next); setMessage(error); if (devices) setCameras(devices) })
    controller.current = session
    const hide = () => { if (document.hidden) session.stop() }
    const leave = () => session.stop()
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', leave)
    return () => { session.stop(false); controller.current = null; document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', leave) }
  }, [])
  useEffect(() => { controller.current?.stop() }, [enabled, sessionKey])
  return <section className="reception-camera" aria-labelledby="reception-camera-title">
    <h3 id="reception-camera-title">{t('Camera scanner')}</h3>
    <p>{t('Camera frames stay on this device. Scanning never records attendance automatically.')}</p>
    <p className="reception-camera-state" data-state={status}>{t(status === 'scanning' ? 'Camera active' : status === 'starting' ? 'Starting camera…' : status === 'error' ? 'Camera unavailable' : 'Camera stopped')}</p>
    <div className="reception-camera-view" data-camera-state={status}><video ref={video} muted playsInline autoPlay aria-label={t('QR camera preview')} />{status !== 'scanning' && <span>{t(status === 'starting' ? 'Waiting for camera permission…' : status === 'error' ? 'Use manual UUID entry below.' : 'Camera stopped')}</span>}<div className="reception-scan-frame" aria-hidden="true"><i /><i /><i /><i /></div></div>
    <div className="reception-buttons">
      <button type="button" className="reception-primary" disabled={!enabled || status === 'starting' || status === 'scanning'} onClick={() => void controller.current?.start(camera)}>{t('Start camera')}</button>
      <button type="button" className="reception-secondary" disabled={status !== 'starting' && status !== 'scanning'} onClick={() => controller.current?.stop()}>{t('Stop camera')}</button>
    </div>
    {cameras.length > 1 && <label>{t('Camera')}<select value={camera} disabled={!enabled || status === 'starting'} onChange={e => { setCamera(e.target.value); if (status === 'scanning') void controller.current?.start(e.target.value) }}><option value="environment">{t('Rear camera preferred')}</option>{cameras.map((item, index) => <option key={item.deviceId} value={item.deviceId}>{item.label || `${t('Camera')} ${index + 1}`}</option>)}</select></label>}
    <p role={status === 'error' ? 'alert' : 'status'}>{t(message || (status === 'scanning' ? 'Point the camera at an AI-PRENEUR QR code.' : status === 'starting' ? 'You can stop waiting and enter the UUID manually.' : 'Use Start camera or enter a registration UUID below.'))}</p>
  </section>
}
