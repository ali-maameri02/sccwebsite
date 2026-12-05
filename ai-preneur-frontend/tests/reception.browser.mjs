// All API traffic is intercepted. No operational records are accessed or written.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
const imported = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const { chromium } = imported.default ?? imported
const browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) })
const base = process.env.RECEPTION_BASE_URL || 'http://127.0.0.1:5174/'
const artifacts = process.env.RECEPTION_SCREENSHOTS
if (artifacts) mkdirSync(artifacts, { recursive: true })
const catalog = JSON.parse(readFileSync(new URL('../src/translations.json', import.meta.url)))
const tr = (text, language) => language === 'en' ? text : catalog[text]?.[language === 'fr' ? 0 : 1] ?? text
const code = '12345678-1234-4234-8234-123456789abc'
const row = { id: 1, code, name: 'Test Participant', organization: 'Test University', club: '', status: 'confirmed', checkins: [], email: 'private@example.test', phone: 'PRIVATE_PHONE', student_id: 'PRIVATE_ID' }
const event = { name: 'AI-PRENEUR', venue: 'Université Constantine 2', starts_on: '2026-12-13', ends_on: '2026-12-16', registration_open: true, registration_available: true, capacity: 0, max_clubs: 20, members_per_club: 3, hackathon_per_club: 2, partner_logos: [], guest_clubs: [], participating_clubs: [] }
let groups = 0
async function openDashboardSection(page, language, label) {
  if (await page.locator('.dashboard-menu-toggle').isVisible()) {
    await page.getByRole('button', { name: tr('Open navigation', language), exact: true }).click()
    await page.getByRole('dialog').getByRole('navigation', { name: tr('Event management', language) }).getByRole('button', { name: tr(label, language), exact: true }).click()
  } else {
    await page.locator('.dashboard-sidebar').getByRole('navigation', { name: tr('Event management', language) }).getByRole('button', { name: tr(label, language), exact: true }).click()
  }
}
async function setup({ width = 1440, language = 'en', theme = 'light', today = '2026-12-14T08:00:00Z', access = { authenticated: true, can_manage: true } } = {}) {
  const context = await browser.newContext({ viewport: { width, height: width <= 430 ? 844 : 1000 }, reducedMotion: 'reduce' })
  await context.addInitScript(({ language, theme }) => { localStorage.setItem('ai-preneur-language', language); localStorage.setItem('ai-preneur-theme', theme) }, { language, theme })
  const state = { posts: [], lookups: [], participant: { ...row, checkins: [] }, attendance: new Map(), uncertain: false, reject: 0, refreshFails: false, delay: 0, paginate: false }
  state.recordAttendance = (day = '2026-12-14', uuid = code, name = row.name) => {
    const key = `${uuid}:${day}`
    if (!state.attendance.has(key)) state.attendance.set(key, { registration__name: name, registration__code: uuid, day, checked_at: `${day}T08:00:00Z` })
    return state.attendance.get(key)
  }
  await context.route('**/api/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname, method = route.request().method()
    if (path.endsWith('/csrf/')) return route.fulfill({ json: { csrfToken: 'mock' } })
    if (path.endsWith('/access/')) return route.fulfill({ json: access })
    if (path.endsWith('/event/')) return route.fulfill({ json: event })
    if (path.endsWith('/statistics/')) {
      const records = [...state.attendance.values()], totals = new Map()
      for (const record of records) totals.set(record.day, (totals.get(record.day) || 0) + 1)
      return route.fulfill({ status: state.refreshFails ? 503 : 200, json: { registered: state.participant?.status === 'confirmed' ? 1 : 0, attendees: new Set(records.map(item => item.registration__code)).size, checkins: records.length, cancelled: state.participant?.status === 'cancelled' ? 1 : 0, by_day: [...totals].map(([day, total]) => ({ day, total })) } })
    }
    if (path.endsWith('/participants/')) {
      state.lookups.push(url.search)
      const participant = state.participant && { ...state.participant, checkins: [...new Set([...state.participant.checkins, ...[...state.attendance.values()].filter(item => item.registration__code === state.participant.code).map(item => item.day)])] }
      if (state.delay) await new Promise(resolve => setTimeout(resolve, state.delay))
      if (state.reject) return route.fulfill({ status: state.reject, json: { error: 'Access denied' } })
      const page = url.searchParams.get('page')
      return route.fulfill({ json: state.paginate && page === '1' ? { items: [{ ...row, code: '00000000-0000-4000-8000-000000000000' }], total: 2 } : { items: participant ? [participant] : [], total: state.paginate ? 2 : participant ? 1 : 0 } })
    }
    if (path.endsWith('/attendance/') && method === 'GET') return route.fulfill({ json: [...state.attendance.values()].slice(-100).reverse() })
    if ((path.endsWith('/attendance/') || path.endsWith('/walk-in/')) && method === 'POST') {
      const payload = route.request().postDataJSON(); state.posts.push(payload)
      if (state.uncertain) return route.abort('failed')
      await new Promise(resolve => setTimeout(resolve, 100))
      const uuid = payload.code || 'aaaaaaaa-1234-4234-8234-123456789abc'
      const duplicate = state.attendance.has(`${uuid}:${payload.day}`)
      const record = state.recordAttendance(payload.day, uuid, payload.name || state.participant.name)
      return route.fulfill({ status: duplicate ? 200 : 201, json: { day: record.day, checked_at: record.checked_at, duplicate } })
    }
    if (path.endsWith('/logout/')) return route.fulfill({ json: { ok: true } })
    return route.fulfill({ status: 404, json: { error: 'Unconfigured mock endpoint' } })
  })
  if (process.env.NETWORK_ISOLATED_SCREENSHOTS === '1') await context.route(/https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com)\/.*/, route => route.abort())
  const page = await context.newPage(); await page.clock.setFixedTime(new Date(today))
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  await page.goto(new URL('control', base).href)
  if (access.can_manage) { await page.locator('.dashboard-header-title h1').waitFor(); await openDashboardSection(page, language, 'Reception'); await page.locator('.reception-workspace').waitFor() }
  return { page, context, state, language, errors }
}
async function lookup(run) { await run.page.locator('#reception-code').fill(code); await run.page.locator('.reception-manual button').click(); await run.page.locator('.reception-status[data-phase="preview"]').waitFor(); await run.page.waitForFunction(() => { const el = document.querySelector('.reception-status'); const box = el.getBoundingClientRect(); return document.activeElement === el && box.top >= -1 && box.bottom <= innerHeight + 1 }) }
async function expectCount(run, count) {
  await run.page.waitForFunction(expected => document.querySelector('.reception-metrics strong')?.textContent === expected, new Intl.NumberFormat(run.language).format(count))
}
async function close(run) { assert.deepEqual(run.errors, []); await run.context.close(); groups++ }
async function shot(run, name) {
  assert.deepEqual(await run.page.evaluate(() => [...document.querySelectorAll('body *')].filter(el => { const r = el.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) }).map(el => [el.tagName, el.className, el.getBoundingClientRect().width]).slice(0, 12)), [], 'horizontal overflow')
  if (artifacts) await run.page.screenshot({ path: `${artifacts}/${name}.png`, fullPage: true })
}
try {
  let run = await setup(); run.state.paginate = true; await lookup(run); assert.equal(run.state.lookups.length, 2); assert.equal(run.state.posts.length, 0); assert.ok(!(await run.page.locator('.reception-preview').innerText()).includes('private@')); await run.page.getByRole('button', { name: 'Confirm attendance', exact: true }).evaluate(button => { button.click(); button.click() }); await run.page.locator('[data-phase="recorded"]').waitFor(); assert.deepEqual(run.state.posts, [{ code, day: '2026-12-14' }]); await expectCount(run, 1); assert.equal(run.state.attendance.size, 1); assert.equal(await run.page.locator('.reception-preview').getAttribute('data-result'), 'success'); await shot(run, 'desktop-success'); await close(run)
  run = await setup({ today: '2026-12-03T08:00:00Z' }); assert.equal(await run.page.locator('#reception-day').inputValue(), ''); assert.ok(await run.page.locator('.reception-manual button').isDisabled()); await run.page.locator('#reception-day').selectOption('2026-12-13'); await lookup(run); await close(run)
  for (const options of [{ width: 1440 }, { width: 390, language: 'ar', theme: 'dark' }, { width: 320, language: 'fr' }]) {
    const prefix = `${options.width}-${options.language || 'en'}`
    run = await setup(options); run.state.participant.status = 'cancelled'; await lookup(run); assert.equal(await run.page.getByRole('button', { name: tr('Confirm attendance', run.language), exact: true }).count(), 0); assert.equal(await run.page.locator('.reception-preview').getAttribute('data-result'), 'error'); await shot(run, `${prefix}-cancelled`); await close(run)
    run = await setup(options); await lookup(run); run.state.recordAttendance(); await run.page.getByRole('button', { name: tr('Confirm attendance', run.language), exact: true }).click(); await run.page.locator('[data-phase="recorded"]').waitFor(); assert.ok((await run.page.locator('.reception-status').innerText()).includes(tr('Already checked in', run.language))); await expectCount(run, 1); assert.equal(run.state.attendance.size, 1); assert.equal(await run.page.locator('.reception-preview').getAttribute('data-result'), 'duplicate'); await shot(run, `${prefix}-duplicate`); await close(run)
    run = await setup(options); await run.page.addInitScript(() => {}); await run.page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Denied', 'NotAllowedError') } }); await run.page.getByRole('button', { name: tr('Start camera', run.language), exact: true }).click(); await run.page.locator('[data-camera-state="error"]').waitFor(); await shot(run, `${prefix}-camera-error`); await close(run)
  }
  run = await setup(); run.state.recordAttendance(); await lookup(run); assert.ok(await run.page.getByRole('button', { name: 'Confirm attendance', exact: true }).isDisabled()); assert.equal(run.state.posts.length, 0); await close(run)
  run = await setup(); run.state.participant = null; await run.page.locator('#reception-code').fill(code); await run.page.locator('.reception-manual button').click(); await run.page.locator('[data-phase="error"]').waitFor(); assert.equal(run.state.posts.length, 0); await shot(run, 'desktop-unknown'); await run.page.getByRole('button', { name: 'Check another registration' }).click(); assert.equal(await run.page.locator('#reception-code').evaluate(el => el === document.activeElement), true); await close(run)
  run = await setup(); run.state.delay = 250; await run.page.locator('#reception-code').fill(code); await run.page.locator('.reception-manual button').click(); await run.page.locator('#reception-code').fill('new input'); await run.page.waitForTimeout(350); assert.equal(await run.page.locator('.reception-preview dl').count(), 0); await close(run)
  run = await setup(); run.state.uncertain = true; await lookup(run); await run.page.getByRole('button', { name: 'Confirm attendance', exact: true }).click(); await run.page.locator('[data-phase="uncertain"]').waitFor(); assert.equal(run.state.posts.length, 1); run.state.recordAttendance(); await run.page.getByRole('button', { name: 'Recheck participant record' }).click(); await run.page.locator('[data-phase="recorded"]').waitFor(); assert.equal(run.state.posts.length, 1); await close(run)
  run = await setup(); await lookup(run); run.state.refreshFails = true; await run.page.getByRole('button', { name: 'Confirm attendance', exact: true }).click(); await run.page.getByText('Attendance was saved, but the overview could not be refreshed.').waitFor(); assert.equal(await run.page.locator('[data-phase="recorded"]').count(), 1); await expectCount(run, 0); run.state.refreshFails = false; await run.page.getByRole('button', { name: 'Refresh attendance', exact: true }).click(); await expectCount(run, 1); assert.equal(run.state.posts.length, 1); await close(run)
  for (const reject of [401, 403]) { run = await setup(); run.state.reject = reject; await run.page.locator('#reception-code').fill(code); await run.page.locator('.reception-manual button').click(); await run.page.getByRole('button', { name: 'Sign in', exact: true }).waitFor(); assert.equal(await run.page.locator('.reception-workspace').count(), 0); await close(run) }
  for (const access of [{ authenticated: false, can_manage: false }, { authenticated: true, can_manage: false }]) { run = await setup({ access }); assert.equal(await run.page.locator('.reception-workspace').count(), 0); await close(run) }
  run = await setup({ width: 390, language: 'ar', theme: 'dark' }); await lookup(run); await run.page.getByRole('button', { name: tr('Confirm attendance', run.language), exact: true }).click(); await run.page.locator('[data-phase="recorded"]').waitFor(); await expectCount(run, 1); await shot(run, '390-ar-success'); await close(run)
  run = await setup(); run.state.uncertain = true; await lookup(run); await run.page.getByRole('button', { name: 'Confirm attendance', exact: true }).click(); await run.page.locator('[data-phase="uncertain"]').waitFor(); await run.page.getByRole('button', { name: 'Recheck participant record' }).click(); await run.page.locator('[data-phase="preview"]').waitFor(); assert.equal(run.state.posts.length, 1); await close(run)
  run = await setup(); run.state.delay = 250; await run.page.locator('#reception-code').fill(code); await run.page.locator('.reception-manual button').click(); await run.page.locator('#reception-day').selectOption('2026-12-15'); await run.page.waitForTimeout(350); assert.equal(await run.page.locator('.reception-preview dl').count(), 0); assert.equal(await run.page.locator('#reception-day').inputValue(), '2026-12-15'); await close(run)
  run = await setup(); await run.page.locator('.reception-walkin summary').click(); for (const [key, value] of Object.entries({ name: 'Walk In', email: 'walkin@example.test', organization: 'University' })) await run.page.locator(`.reception-walkin input[name="${key}"]`).fill(value); await run.page.getByRole('button', { name: 'Register and check in', exact: true }).click(); await run.page.locator('[data-phase="recorded"]').waitFor(); assert.deepEqual(run.state.posts, [{ name: 'Walk In', email: 'walkin@example.test', organization: 'University', day: '2026-12-14' }]); await close(run)
  run = await setup(); await run.page.locator('#reception-code').fill(code); await run.page.locator('#reception-code').press('Enter'); await run.page.locator('[data-phase="preview"]').waitFor(); assert.equal(await run.page.locator('.reception-status').evaluate(el => el === document.activeElement), true); assert.equal(run.state.posts.length, 0); await close(run)
  // A stopped camera can receive a late native permission response; those tracks must end.
  for (const exit of ['stop', 'hidden', 'tab', 'logout']) {
    run = await setup({ width: 390, language: 'fr' }); await run.page.evaluate(() => { navigator.mediaDevices.getUserMedia = () => new Promise(resolve => { window.grantCamera = () => { const canvas = document.createElement('canvas'); const stream = canvas.captureStream(); window.lateCamera = stream; resolve(stream) } }) }); await run.page.getByRole('button', { name: tr('Start camera', run.language), exact: true }).click(); await run.page.locator('[data-camera-state="starting"]').waitFor();
    if (exit === 'stop') await shot(run, '390-fr-camera-loading')
    if (exit === 'stop') await run.page.getByRole('button', { name: tr('Stop camera', run.language), exact: true }).click()
    if (exit === 'hidden') await run.page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
    if (exit === 'tab') await openDashboardSection(run.page, run.language, 'Overview')
    if (exit === 'logout') {
      if (await run.page.locator('.dashboard-menu-toggle').isVisible()) await run.page.getByRole('button', { name: tr('Open navigation', run.language), exact: true }).click()
      await run.page.getByRole('button', { name: tr('Sign out', run.language), exact: true }).click()
    }
    await run.page.evaluate(() => window.grantCamera()); await run.page.waitForFunction(() => window.lateCamera.getTracks().every(track => track.readyState === 'ended')); assert.equal(run.state.posts.length, 0); await close(run)
  }
  console.log(`PASS ${groups} reception browser scenario groups`)
} finally { await browser.close() }
