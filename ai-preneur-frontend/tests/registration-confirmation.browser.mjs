// Opt-in browser checks using an existing Playwright installation; every API request is blocked.
// Set PLAYWRIGHT_MODULE, BROWSER_EXECUTABLE, and optionally CONFIRMATION_ARTIFACTS.
import assert from 'node:assert/strict'
import { readFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
const imported = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const { chromium } = imported.default ?? imported
const browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) })
const base = process.env.REGISTRATION_BASE_URL || 'http://127.0.0.1:5174/'
const artifacts = process.env.CONFIRMATION_ARTIFACTS || '/tmp/ai-preneur-confirmation-tests'
mkdirSync(artifacts, { recursive: true })
const catalog = JSON.parse(readFileSync(new URL('../src/translations.json', import.meta.url)))
const t = (key, language) => language === 'en' ? key : catalog[key]?.[language === 'fr' ? 0 : 1] ?? key
const event = { name: 'AI-PRENEUR', venue: 'Université Constantine 2 — Abdelhamid Mehri', starts_on: '2026-12-13', ends_on: '2026-12-16', registration_open: true, registration_available: true, registration_deadline: '2026-12-03', capacity: 0, max_clubs: 20, members_per_club: 3, hackathon_per_club: 2, hackathon_cover: '', partner_logos: [], guest_clubs: [], participating_clubs: [] }
const pass = { code: '12345678-ABCD-4234-8234-123456789ABC', name: 'Test Participant', status: 'confirmed' }
let groups = 0

async function setup({ width = 1440, language = 'en', theme = 'light', status = 'confirmed', code = pass.code, deferred = false, failQR = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 1000 }, acceptDownloads: true, reducedMotion: 'reduce' })
  await context.addInitScript(({ language, theme, deferred, failQR }) => {
    localStorage.setItem('ai-preneur-language', language); localStorage.setItem('ai-preneur-theme', theme)
    window.__deferQR = deferred; window.__failQR = failQR; window.__qrCalls = 0; window.__copied = []; window.__printCalls = 0
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async code => { if (window.__failCopy) throw new Error('Simulated copy failure'); window.__copied.push(code) } } })
    window.print = () => { if (window.__failPrint) throw new Error('Simulated print failure'); window.__printCalls++ }
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (...args) { if (window.__failQR) throw new Error('Simulated QR rendering failure'); return getContext.apply(this, args) }
  }, { language, theme, deferred, failQR })
  const apiCalls = []
  await context.route('**/api/**', route => { apiCalls.push(route.request().url()); return route.fulfill({ status: 500, json: { error: 'No operational API calls allowed in confirmation tests' } }) })
  if (process.env.NETWORK_ISOLATED_SCREENSHOTS === '1') await context.route(/https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com)\/.*/, route => route.abort())
  // Wrap the real QR generator in the browser only to observe calls and defer completion.
  await context.route('**/src/components/registration/passQRCode.ts*', async route => {
    const response = await route.fetch()
    const source = await response.text()
    assert.ok(source.includes('function generatePassQR('))
    const body = source.replace('function generatePassQR(', 'function originalGeneratePassQR(') + `\nexport function generatePassQR(code) { window.__qrCalls++; if (window.__deferQR) return new Promise((resolve, reject) => { window.__releaseQR = () => originalGeneratePassQR(code).then(resolve, reject) }); return originalGeneratePassQR(code) }\n`
    await route.fulfill({ response, body, contentType: 'application/javascript' })
  })
  const fixture = { ...pass, code, status, name: language === 'ar' ? 'سارة Benali' : pass.name }
  await context.route('**/__confirmation-test', route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module">
    import RefreshRuntime from '/@react-refresh'; RefreshRuntime.injectIntoGlobalHook(window); window.$RefreshReg$ = () => {}; window.$RefreshSig$ = () => type => type; window.__vite_plugin_react_preamble_installed__ = true;
    const React = (await import('/node_modules/.vite/deps/react.js')).default;
    const domModule = await import('/node_modules/.vite/deps/react-dom_client.js'); const { createRoot } = domModule.default ?? domModule;
    const { PreferencesProvider } = await import('/src/preferences.tsx');
    const { RegistrationConfirmation } = await import('/src/components/registration/RegistrationConfirmation.tsx');
    await import('/src/index.css'); await import('/src/experience.css');
    const root = createRoot(document.getElementById('root')); let pass = ${JSON.stringify(fixture)};
    const render = () => root.render(React.createElement(PreferencesProvider, null, React.createElement(RegistrationConfirmation, {event: ${JSON.stringify(event)}, pass, onExit: () => { window.__exited = true }})));
    window.__updatePass = next => {pass = {...pass, ...next}; render()}; render();
    </script></body></html>` }))
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => { errors.push(error.message); console.error('Confirmation harness error:', error.message) })
  await page.goto(new URL('__confirmation-test', base).href, { waitUntil: 'domcontentloaded' })
  await page.locator('.confirmation-intro h1').waitFor()
  await page.waitForFunction(language => document.documentElement.lang === language && document.documentElement.dir === (language === 'ar' ? 'rtl' : 'ltr'), language)
  return { page, context, apiCalls, errors, width, language, theme }
}
async function ready(run) { await run.page.locator('.participant-pass-qr').waitFor() }
async function finish(run) {
  assert.deepEqual(run.apiCalls, [])
  assert.deepEqual(run.errors, [])
  const storage = await run.page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))
  assert.deepEqual(Object.keys(storage.local).sort(), ['ai-preneur-language', 'ai-preneur-theme'])
  assert.deepEqual(storage.session, {})
  await run.context.close(); groups++
}
try {
  {
    const run = await setup({ deferred: true })
    const { page } = run
    await page.getByText('Generating your QR code…', { exact: true }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'Print / Save as PDF', exact: true }).isDisabled(), true)
    assert.equal(await page.locator('#participant-pass-code').innerText(), pass.code)
    await page.getByRole('button', { name: 'Copy registration code', exact: true }).click()
    await page.getByText('Registration code copied.', { exact: true }).waitFor()
    assert.deepEqual(await page.evaluate(() => window.__copied), [pass.code])
    await page.evaluate(() => { window.__failCopy = true })
    await page.getByRole('button', { name: 'Copy registration code', exact: true }).click()
    await page.getByText('Could not copy the code. Select and copy the readable registration code on your pass.', { exact: true }).waitFor()
    await page.evaluate(() => window.__releaseQR())
    await ready(run)
    assert.equal(await page.evaluate(() => window.__qrCalls), 1)
    const downloadEvent = page.waitForEvent('download')
    await page.getByRole('link', { name: 'Download QR code (PNG)', exact: true }).click()
    const download = await downloadEvent
    assert.equal(download.suggestedFilename(), 'AI-PRENEUR-QR.png')
    await download.saveAs(join(artifacts, 'registration-qr.png'))
    const png = readFileSync(join(artifacts, 'registration-qr.png'))
    assert.equal(png.readUInt32BE(16), 672); assert.equal(png.readUInt32BE(20), 672)
    assert.equal(await page.locator('.participant-pass-qr').getAttribute('src'), 'data:image/png;base64,' + png.toString('base64'))
    await page.getByRole('button', { name: 'Print / Save as PDF', exact: true }).click()
    assert.equal(await page.evaluate(() => window.__printCalls), 1)
    await page.getByText('Use your browser’s print dialog to print or save as PDF. Closing the dialog does not confirm that a file was saved.', { exact: true }).waitFor()
    await page.evaluate(() => { window.__failPrint = true })
    await page.getByRole('button', { name: 'Print / Save as PDF', exact: true }).click()
    await page.getByText('Printing could not be started. Use your browser’s print menu.', { exact: true }).waitFor()
    await page.emulateMedia({ media: 'print' })
    assert.equal(await page.locator('.registration-journey-header').isVisible(), false)
    assert.equal(await page.locator('.confirmation-actions').isVisible(), false)
    assert.equal(await page.locator('.confirmation-intro').isVisible(), false)
    assert.equal(await page.locator('.participant-pass').isVisible(), true)
    assert.equal(await page.locator('.participant-pass-brand img').isVisible(), true)
    assert.equal(await page.locator('#participant-pass-code').innerText(), pass.code)
    await page.pdf({ path: join(artifacts, 'participant-pass-test.pdf'), preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false })
    await page.emulateMedia({ media: 'screen' })
    await page.getByRole('button', { name: 'Back to event', exact: true }).click()
    assert.equal(await page.evaluate(() => window.__exited), true)
    await finish(run)
    console.log('PASS: generating/ready states, copy success/failure, exact PNG download, print success/failure and print-only pass, return action')
  }
  {
    const run = await setup({ failQR: true })
    await run.page.getByRole('button', { name: 'Retry QR code', exact: true }).waitFor()
    assert.equal(await run.page.locator('.confirmation-intro h1').innerText(), 'Registration confirmed')
    assert.equal(await run.page.locator('#participant-pass-code').innerText(), pass.code)
    assert.equal(await run.page.locator('.participant-pass-qr').count(), 0)
    assert.equal(await run.page.getByRole('button', { name: 'Print / Save as PDF', exact: true }).isDisabled(), true)
    await run.page.evaluate(() => { window.__failQR = false })
    await run.page.getByRole('button', { name: 'Retry QR code', exact: true }).click()
    await ready(run)
    assert.equal(await run.page.evaluate(() => window.__qrCalls), 2)
    await finish(run)
    console.log('PASS: QR failure keeps confirmed registration and UUID; QR-only retry succeeds with zero API calls')
  }
  {
    const run = await setup({ status: 'cancelled' })
    assert.equal(await run.page.locator('.confirmation-intro h1').innerText(), 'Registration cancelled')
    assert.equal(await run.page.locator('.participant-pass').count(), 0)
    assert.equal(await run.page.locator('.confirmation-actions').count(), 0)
    assert.equal(await run.page.evaluate(() => window.__qrCalls), 0)
    await run.page.evaluate(() => window.__updatePass({ status: 'confirmed' }))
    await ready(run)
    await run.page.evaluate(() => window.__updatePass({ status: 'cancelled' }))
    await run.page.getByRole('heading', { name: 'Registration cancelled', exact: true }).waitFor()
    assert.equal(await run.page.locator('.participant-pass').count(), 0)
    await finish(run)
    console.log('PASS: cancelled status withholds pass, QR and exports, including after a previously ready pass')
  }
  {
    const run = await setup({ deferred: true })
    await run.page.getByText('Generating your QR code…', { exact: true }).waitFor()
    await run.page.evaluate(() => window.__updatePass({ status: 'cancelled' }))
    await run.page.getByRole('heading', { name: 'Registration cancelled', exact: true }).waitFor()
    await run.page.evaluate(() => window.__releaseQR())
    assert.equal(await run.page.locator('.participant-pass').count(), 0)
    await run.page.evaluate(() => window.__updatePass({ status: 'unexpected-status' }))
    await run.page.getByRole('heading', { name: 'Participant pass unavailable', exact: true }).waitFor()
    assert.equal(await run.page.locator('.participant-pass').count(), 0)
    await run.page.evaluate(() => window.__updatePass({ status: 'confirmed', code: 'invalid-code' }))
    assert.equal(await run.page.locator('.participant-pass').count(), 0)
    await finish(run)
    console.log('PASS: stale QR completion, unknown statuses and invalid credentials cannot expose an active pass')
  }
  for (const [width, language, theme] of [[320, 'fr', 'light'], [390, 'ar', 'dark'], [1440, 'en', 'light'], [1440, 'en', 'dark'], [768, 'ar', 'light'], [1024, 'fr', 'dark']]) {
    const run = await setup({ width, language, theme })
    await ready(run)
    await run.page.evaluate(() => document.fonts.ready)
    const layout = await run.page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth, qr: document.querySelector('.participant-pass-qr').getBoundingClientRect().width,
      short: [...document.querySelectorAll('.registration-confirmation button, .registration-confirmation a, .registration-confirmation select')].filter(element => {const r = element.getBoundingClientRect(); return r.width && r.height < 43}).length,
      direction: getComputedStyle(document.querySelector('.participant-pass-qr')).direction,
      transform: getComputedStyle(document.querySelector('.participant-pass-qr')).transform,
      headerVisible: !!document.querySelector('.registration-journey-header'),
    }))
    assert.ok(layout.scroll <= layout.width + 1, JSON.stringify(layout))
    assert.ok(layout.qr >= 208 && layout.qr <= 240, JSON.stringify(layout))
    assert.equal(layout.short, 0); assert.equal(layout.direction, 'ltr'); assert.equal(layout.transform, 'none')
    const actions = await run.page.locator('.confirmation-action-buttons > *').evaluateAll(elements => elements.map(element => ({ text: element.textContent, className: element.className, background: getComputedStyle(element).backgroundColor })))
    assert.equal(actions[0].text, t('Print / Save as PDF', language))
    assert.equal(actions[0].className, 'registration-journey-primary')
    assert.equal(actions[0].background, 'rgb(22, 93, 255)')
    assert.equal(actions[1].text.trim(), t('Download QR code (PNG)', language))
    assert.equal(actions[1].className, 'registration-journey-secondary')
    assert.equal(actions[2].text, t('Copy registration code', language))
    assert.equal(actions[2].className, 'confirmation-tertiary')
    const backArrow = await run.page.locator('.confirmation-back svg').evaluate(element => getComputedStyle(element).transform)
    assert.equal(backArrow, language === 'ar' ? 'none' : 'matrix(-1, 0, 0, 1, 0, 0)')
    assert.equal(await run.page.locator('.confirmation-intro h1').innerText(), t('Registration confirmed', language))
    const passText = await run.page.locator('.participant-pass').innerText()
    assert.ok(passText.includes(pass.code)); assert.ok(passText.includes(event.venue))
    assert.ok(!passText.includes('participant@example.com') && !passText.includes('TEST-43'))
    if (width === 320 || width === 390 || width === 1440) await run.page.screenshot({ path: join(artifacts, `${width}-${language}-${theme}-confirmation.png`), fullPage: true })
    await finish(run)
    console.log(`PASS: ${width}px / ${language} / ${theme}: readable pass, 224px QR, touch targets, localization and no overflow`)
  }
  console.log(`${groups} confirmation browser scenario groups passed. No API writes or participant persistence.`)
} finally { await browser.close() }
