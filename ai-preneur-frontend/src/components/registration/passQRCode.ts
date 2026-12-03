import QR from 'qrcode'
import type { Pass } from '../../event'

export const passQROptions = {
  width: 672,
  margin: 4,
  errorCorrectionLevel: 'M' as const,
  color: { dark: '#000000FF', light: '#FFFFFFFF' },
}

export function canDisplayParticipantPass(pass: Pass) {
  return pass.status === 'confirmed' && !!pass.name?.trim() && typeof pass.code === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pass.code)
}

export function generatePassQR(code: string): Promise<string> {
  // Encode the exact credential: no URL, normalization, participant data, or branding.
  return QR.toDataURL(code, passQROptions)
}
