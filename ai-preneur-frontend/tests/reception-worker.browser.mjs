// Run against a production Vite preview. Decode actual QR pixels through the bundled worker.
import assert from 'node:assert/strict'
import QRCode from 'qrcode'
import { mkdirSync } from 'node:fs'
const imported = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const { chromium } = imported.default ?? imported
const browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) })
const code = '12345678-ABCD-4234-8234-123456789ABC'
const image = await QRCode.toDataURL(code, { width: 360, margin: 4 })
try {
  const context = await browser.newContext()
  await context.addInitScript(() => { localStorage.setItem('ai-preneur-language', 'en'); localStorage.setItem('ai-preneur-theme', 'light'); delete window.BarcodeDetector })
  let posts = 0, searches = 0
  await context.route('**/api/**', route => {
    const url = new URL(route.request().url())
    if (route.request().method() === 'POST') { posts++; return route.fulfill({ status: 500, json: {} }) }
    let json
    if (url.pathname.endsWith('/access/')) json = { authenticated: true, can_manage: true }
    else if (url.pathname.endsWith('/event/')) json = { name: 'AI-PRENEUR', starts_on: '2026-12-13', ends_on: '2026-12-16' }
    else if (url.pathname.endsWith('/statistics/')) json = { registered: 1, attendees: 0, by_day: [] }
    else if (url.pathname.endsWith('/attendance/')) json = []
    else if (url.pathname.endsWith('/participants/')) { searches++; assert.equal(url.searchParams.get('q'), code); json = { items: [{ id: 1, code, name: 'Worker Test', organization: 'University', club: '', status: 'confirmed', checkins: [] }], total: 1 } }
    else throw new Error(`Unexpected API ${url}`)
    return route.fulfill({ json })
  })
  if (process.env.NETWORK_ISOLATED_SCREENSHOTS === '1') await context.route(/https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com)\/.*/, route => route.abort())
  const page = await context.newPage(), chunks = []
  page.on('response', response => { if (/qr-scanner.*\.js/.test(response.url())) chunks.push([response.url(), response.status()]) })
  await page.clock.setFixedTime(new Date('2026-12-14T08:00:00Z'))
  await page.goto(new URL('control', process.env.RECEPTION_BASE_URL || 'http://127.0.0.1:5175/').href)
  await page.locator('.dashboard-sidebar').getByRole('navigation', { name: 'Event management' }).getByRole('button', { name: 'Reception', exact: true }).click(); await page.locator('.reception-workspace').waitFor()
  assert.equal(chunks.length, 0, 'scanner must remain lazy before camera use')
  await page.evaluate(async image => {
    const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 480
    const ctx = canvas.getContext('2d'), qr = new Image(); qr.src = image; await qr.decode()
    const draw = () => { ctx.fillStyle = 'white'; ctx.fillRect(0, 0, 640, 480); if (window.showTestQR) ctx.drawImage(qr, 140, 60, 360, 360) }; draw()
    window.testDrawTimer = setInterval(draw, 50)
    navigator.mediaDevices.getUserMedia = async constraints => { window.testCameraConstraints = constraints; const stream = canvas.captureStream(20); window.testCameraStream = stream; return stream }
    navigator.mediaDevices.enumerateDevices = async () => []
  }, image)
  await page.getByRole('button', { name: 'Start camera', exact: true }).click()
  await page.locator('[data-camera-state="scanning"]').waitFor()
  if (process.env.RECEPTION_SCREENSHOTS) {
    mkdirSync(process.env.RECEPTION_SCREENSHOTS, { recursive: true })
    await page.screenshot({ path: `${process.env.RECEPTION_SCREENSHOTS}/desktop-camera-active.png`, fullPage: true })
  }
  await page.evaluate(() => { window.showTestQR = true })
  try { await page.locator('[data-phase="preview"]').waitFor({ timeout: 20000 }) } catch (error) { console.log(await page.locator('.reception-workspace').innerText(), chunks); console.log(await page.evaluate(() => ({ ready: document.querySelector('video').readyState, width: document.querySelector('video').videoWidth, stream: window.testCameraStream?.getTracks().map(t => t.readyState) }))); throw error }
  assert.equal(await page.locator('#reception-code').inputValue(), code, 'preserve exact issued payload and case')
  assert.equal(posts, 0); assert.equal(searches, 1)
  assert.ok(chunks.some(([url, status]) => /qr-scanner-worker.*\.js/.test(url) && status === 200), JSON.stringify(chunks))
  assert.equal(await page.evaluate(() => window.testCameraStream.getTracks().every(track => track.readyState === 'ended')), true)
  await page.evaluate(() => clearInterval(window.testDrawTimer))
  console.log('PASS production lazy scanner + worker decoding, exact UUID, stopped tracks, zero attendance POSTs')
  await context.close()
} finally { await browser.close() }
