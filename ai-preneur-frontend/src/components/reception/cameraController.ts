export type CameraStatus = 'idle' | 'starting' | 'scanning' | 'error'
export type CameraDevice = { deviceId: string; label: string }
export type Decoder = { decode: (video: HTMLVideoElement) => Promise<string>; dispose: () => void }
export type CameraPorts = {
  secure: () => boolean
  getMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>
  list: () => Promise<MediaDeviceInfo[]>
  decoder: () => Promise<Decoder>
  permissionTimeout?: number
}

export async function loadReceptionDecoder(): Promise<Decoder> {
  const { default: QrScanner } = await import('qr-scanner')
  const engine = await QrScanner.createQrEngine()
  return {
    decode: async video => {
      const result = await QrScanner.scanImage(video, { qrEngine: engine, returnDetailedScanResult: true })
      // The library's native-detector fallback can return its legacy string shape.
      return typeof result === 'string' ? result : result.data
    },
    dispose: () => { if ('terminate' in engine) engine.terminate() },
  }
}
const browserPorts: CameraPorts = {
  secure: () => window.isSecureContext && !!navigator.mediaDevices?.getUserMedia,
  getMedia: constraints => navigator.mediaDevices.getUserMedia(constraints),
  list: () => navigator.mediaDevices.enumerateDevices(),
  decoder: loadReceptionDecoder,
}

export class ReceptionCameraController {
  private generation = 0
  private stream?: MediaStream
  private decoder?: Decoder
  private timer?: ReturnType<typeof setTimeout>
  private permissionTimer?: ReturnType<typeof setTimeout>
  constructor(private video: HTMLVideoElement, private onCode: (code: string) => void, private onState: (status: CameraStatus, message?: string, cameras?: CameraDevice[]) => void, private ports = browserPorts) {}

  stop(notify = true) {
    this.generation++
    clearTimeout(this.timer); clearTimeout(this.permissionTimer)
    this.stream?.getTracks().forEach(track => track.stop())
    if (this.video.srcObject === this.stream) this.video.srcObject = null
    this.stream = undefined
    this.decoder?.dispose(); this.decoder = undefined
    if (notify) this.onState('idle')
  }
  async start(device = 'environment') {
    this.stop(false)
    if (!this.ports.secure()) { this.onState('error', 'Camera access requires HTTPS and a supported browser. Use manual UUID entry.'); return }
    const generation = this.generation
    const current = () => generation === this.generation
    this.onState('starting')
    this.permissionTimer = setTimeout(() => {
      if (!current()) return
      this.stop(false)
      this.onState('error', 'Camera permission was not completed. Retry or enter the UUID manually.')
    }, this.ports.permissionTimeout ?? 20_000)
    try {
      const stream = await this.ports.getMedia({ audio: false, video: device === 'environment' ? { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } : { deviceId: { exact: device } } })
      if (!current()) { stream.getTracks().forEach(track => track.stop()); return }
      clearTimeout(this.permissionTimer)
      this.stream = stream
      this.video.srcObject = stream
      this.video.muted = true; this.video.playsInline = true
      await this.video.play()
      if (!current()) return
      const decoder = await this.ports.decoder()
      if (!current()) { decoder.dispose(); return }
      this.decoder = decoder
      this.onState('scanning')
      void this.ports.list().then(devices => { if (current()) this.onState('scanning', '', devices.filter(item => item.kind === 'videoinput').map(item => ({ deviceId: item.deviceId, label: item.label }))) }).catch(() => {})
      const scan = async () => {
        if (!current()) return
        if (this.video.readyState >= 2 && this.video.videoWidth) {
          try {
            const code = await decoder.decode(this.video)
            if (!current()) return
            this.stop()
            this.onCode(code)
            return
          } catch (reason) {
            if (!current()) return
            const message = reason instanceof Error ? reason.message : String(reason)
            if (!/No QR code found|No QR code/i.test(message)) { this.stop(false); this.onState('error', 'QR scanning is unavailable. Use manual UUID entry.'); return }
          }
        }
        if (current()) this.timer = setTimeout(() => void scan(), 150)
      }
      void scan()
    } catch (reason) {
      if (!current()) return
      this.stop(false)
      const name = reason instanceof Error ? reason.name : ''
      this.onState('error', name === 'NotAllowedError' || name === 'SecurityError' ? 'Camera permission denied. Enable camera access in browser settings or use manual UUID entry.' : name === 'NotFoundError' ? 'No camera was found. Use manual UUID entry.' : 'The camera could not be started. Close other camera apps or use manual UUID entry.')
    }
  }
}
