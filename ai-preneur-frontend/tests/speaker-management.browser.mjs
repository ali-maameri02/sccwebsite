import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'

const imported = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const { chromium } = imported.default ?? imported
const browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) })
const base = process.env.DASHBOARD_BASE_URL || 'http://127.0.0.1:5174/'
const output = process.env.SPEAKER_SCREENSHOTS || '/tmp/phase65-speakers'
const event = { name: 'AI-PRENEUR', venue: 'Université Constantine 2', starts_on: '2026-12-13', ends_on: '2026-12-16', registration_open: true, registration_available: true, registration_deadline: '2026-12-03', capacity: 0, hackathon_cover: '', partner_logos: [], guest_clubs: [], participating_clubs: [], max_clubs: 20, members_per_club: 3, hackathon_per_club: 2 }
const sample = { id: 7, name: 'Amina Benali', initials: 'AB', photo: '', linkedin: 'https://linkedin.com/in/amina', instagram: 'https://instagram.com/amina', facebook: 'https://facebook.com/amina', github: 'https://github.com/amina', x: 'https://x.com/amina', website: 'https://amina.example', role: 'AI Researcher', org: 'University of Constantine', kind: 'Keynote speaker', bio: 'Researches applied AI.', session: 'AI and entrepreneurship', time: '10:00', position: 2, published: true }
const portrait = readFileSync(new URL('../src/assets/fintech-hero.webp', import.meta.url))
const errors = []
let groups = 0

async function setup({ width = 1440, language = 'en', theme = 'light', scenario = '' } = {}) {
  const context = await browser.newContext({ viewport: { width, height: width < 500 ? 900 : 960 }, reducedMotion: 'reduce' })
  await context.addInitScript(({ language, theme }) => { localStorage.setItem('ai-preneur-language', language); localStorage.setItem('ai-preneur-theme', theme) }, { language, theme })
  await context.addInitScript(() => {
    const read = FileReader.prototype.readAsDataURL
    FileReader.prototype.readAsDataURL = function (file) {
      const reader = this, onload = reader.onload
      if (onload) reader.onload = event => { window.__speakerFileReady = () => onload.call(reader, event) }
      return read.call(reader, file)
    }
  })
  const directory = scenario === 'empty' ? [] : scenario === 'multiple'
    ? Array.from({ length: 8 }, (_, index) => ({ ...sample, id: sample.id + index, name: index === 0 ? sample.name : `Speaker ${index + 1}`, initials: index === 0 ? sample.initials : `S${index + 1}`, position: sample.position + index }))
    : [{ ...sample }]
  const state = { rows: directory, calls: [], failRefresh: false, validation: false, uncertain: false }
  await context.route('**/api/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname, method = route.request().method()
    if (path.endsWith('/csrf/')) return route.fulfill({ json: { csrfToken: 'speaker-test' } })
    if (path.endsWith('/access/')) return route.fulfill({ json: { authenticated: true, can_manage: true } })
    if (path.endsWith('/event/')) return route.fulfill({ json: event })
    if (path.endsWith('/statistics/')) return route.fulfill({ json: { registered: 3, attendees: 1, confirmed_attendees: 1, checkins: 1, cancelled: 0, by_day: [] } })
    if (path.endsWith('/speakers/') && method === 'GET') {
      state.calls.push({ method, path })
      if (state.failRefresh) { state.failRefresh = false; return route.fulfill({ status: 503, json: { error: 'Directory refresh failed' } }) }
      return route.fulfill({ json: state.rows })
    }
    if (/\/speakers\/\d+\/$/.test(path) && method === 'PATCH' || path.endsWith('/speakers/') && method === 'POST') {
      const body = route.request().postDataJSON()
      state.calls.push({ method, path, body })
      if (state.validation) return route.fulfill({ status: 400, json: { name: ['This field is required.'] } })
      if (state.uncertain) return route.abort('failed')
      const prior = state.rows.find(row => path.includes(`/${row.id}/`))
      const updated = { ...(prior ?? sample), ...body, id: prior?.id ?? 9 }
      if (prior) state.rows = state.rows.map(row => row.id === prior.id ? updated : row)
      else state.rows = [...state.rows, updated]
      state.failRefresh = scenario === 'refresh-error'
      return route.fulfill({ status: method === 'POST' ? 201 : 200, json: updated })
    }
    if (path.endsWith('/program/')) return route.fulfill({ json: [] })
    if (path.endsWith('/participants/')) return route.fulfill({ json: { items: [], total: 0 } })
    if (path.endsWith('/logout/')) return route.fulfill({ json: { ok: true } })
    if (path.endsWith('/attendance/')) return route.fulfill({ json: [] })
    return route.fulfill({ status: 404, json: { error: `Unexpected mocked request ${method} ${path}` } })
  })
  if (process.env.NETWORK_ISOLATED_SCREENSHOTS === '1') await context.route(/https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com)\/.*/, route => route.abort())
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  await page.clock.setFixedTime(new Date('2026-12-14T08:00:00Z'))
  await page.goto(`${base}control?view=speakers`)
  await page.locator('.speaker-management').waitFor()
  await page.waitForFunction(() => document.querySelector('.speaker-management')?.getAttribute('aria-busy') === 'false')
  return { context, page, state, language, theme }
}
async function close(run) { assert.deepEqual(errors.splice(0), []); await run.context.close(); groups++ }
async function noOverflow(page) { assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `horizontal overflow at ${await page.evaluate(() => innerWidth)}px`) }
async function fillRequired(page) {
  await page.getByLabel('Full name').fill('Leila Haddad')
  await page.getByLabel('Portrait initials').fill('LH')
  await page.getByLabel('Professional title').fill('Founder')
  await page.getByLabel('Affiliation').fill('FinTech Lab')
  await page.getByLabel('Speaker category').fill('Panelist')
  await page.getByLabel('Biography').fill('Works on responsible financial technology.')
  await page.getByLabel('Session title or description').fill('AI in finance')
  await page.getByLabel('Session display time').fill('12:30')
}

try {
  await mkdir(output, { recursive: true })
  let run = await setup({ scenario: 'multiple' })
  assert.equal(await run.page.locator('.speaker-management .speaker-card').count(), 8)
  assert.equal(await run.page.getByRole('heading', { name: 'Amina Benali' }).count(), 1)
  assert.equal(await run.page.getByText('Published', { exact: true }).count(), 8)
  const initialGets = run.state.calls.filter(call => call.method === 'GET').length
  await run.page.screenshot({ path: `${output}/desktop-1440-en-light.png` })
  await run.page.getByRole('button', { name: 'Edit', exact: true }).first().click()
  assert.equal(await run.page.getByLabel('Biography').inputValue(), sample.bio)
  assert.equal(await run.page.getByLabel('Linkedin URL').inputValue(), sample.linkedin)
  assert.equal(await run.page.getByLabel('Instagram URL').inputValue(), sample.instagram)
  assert.equal(await run.page.getByLabel('Facebook URL').inputValue(), sample.facebook)
  assert.equal(await run.page.getByLabel('Github URL').inputValue(), sample.github)
  assert.equal(await run.page.getByLabel('X profile URL').inputValue(), sample.x)
  assert.equal(await run.page.getByLabel('Website URL').inputValue(), sample.website)
  assert.equal(await run.page.getByLabel('Display order').inputValue(), '2')
  assert.equal(await run.page.getByLabel('Published on the event website').isChecked(), true)
  await run.page.screenshot({ path: `${output}/edit-speaker-form.png` })
  await run.page.getByLabel('Full name').fill('Amina B.')
  await run.page.getByRole('button', { name: 'Save speaker' }).click()
  await run.page.getByRole('status').getByText('Speaker changes saved.').waitFor()
  assert.equal(run.state.calls.filter(call => call.method === 'PATCH').length, 1)
  assert.equal(run.state.calls.filter(call => call.method === 'GET').length, initialGets + 1)
  assert.equal(run.state.rows[0].id, sample.id, 'editing must preserve the speaker identifier')
  await run.page.getByRole('button', { name: 'Hide Amina B. from event website' }).click()
  await run.page.getByRole('status').getByText('Speaker hidden.').waitFor()
  assert.equal(run.state.rows[0].published, false)
  assert.equal(run.state.calls.at(-2).body.published, false)
  await run.page.screenshot({ path: `${output}/desktop-hidden-state.png` })
  for (const width of [320, 390, 430, 768, 1024, 1280, 1440]) { await run.page.setViewportSize({ width, height: 900 }); await noOverflow(run.page) }
  await close(run)

  run = await setup({ width: 390, language: 'ar', theme: 'dark', scenario: 'multiple' })
  assert.equal(await run.page.locator('html').getAttribute('dir'), 'rtl')
  assert.equal(await run.page.locator('html').getAttribute('data-theme'), 'dark')
  await run.page.screenshot({ path: `${output}/mobile-390-ar-dark.png` })
  await run.page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const headerState = await run.page.evaluate(() => ({ count: document.querySelectorAll('.control-header').length, top: document.querySelector('.control-header')?.getBoundingClientRect().top, scrollY: window.scrollY }))
  assert.equal(headerState.count, 1, 'the dashboard header must exist only once in the document')
  assert.ok(headerState.scrollY > 0, 'the long mobile directory should be scrollable')
  assert.ok(Math.abs(headerState.top ?? 99) < 1, 'the sticky dashboard header should remain at the viewport top')
  await run.page.screenshot({ path: `${output}/mobile-390-ar-dark-scrolled.png` })
  await run.page.getByRole('button', { name: /تعديل/ }).first().click()
  assert.equal(await run.page.locator('.speaker-editor').isVisible(), true)
  await close(run)

  run = await setup({ scenario: 'empty' })
  await run.page.getByRole('heading', { name: 'No speaker profiles yet' }).waitFor()
  await run.page.getByRole('button', { name: 'Add speaker' }).click()
  for (const legend of ['Professional profile', 'Featured session', 'Speaker portrait', 'Professional links', 'Public visibility']) await run.page.locator('.speaker-editor').getByText(legend, { exact: true }).waitFor()
  await run.page.screenshot({ path: `${output}/add-speaker-form.png` })
  await run.page.getByLabel('Upload portrait').setInputFiles({ name: 'portrait.webp', mimeType: 'image/webp', buffer: portrait })
  await run.page.waitForFunction(() => typeof window.__speakerFileReady === 'function')
  const lateRead = await run.page.evaluate(() => window.__speakerFileReady.toString())
  assert.ok(lateRead.includes('onload'))
  await run.page.getByLabel('Image URL').fill('https://example.test/new-portrait.webp')
  await run.page.evaluate(() => window.__speakerFileReady())
  assert.equal(await run.page.getByLabel('Image URL').inputValue(), 'https://example.test/new-portrait.webp', 'late file reads cannot overwrite a newer image URL')
  await run.page.getByLabel('Upload portrait').setInputFiles({ name: 'portrait.webp', mimeType: 'image/webp', buffer: portrait })
  await run.page.waitForFunction(() => typeof window.__speakerFileReady === 'function')
  await run.page.evaluate(() => window.__speakerFileReady())
  await run.page.locator('.speaker-photo-preview img').waitFor()
  assert.match(await run.page.locator('.speaker-photo-preview img').getAttribute('src'), /^data:image\/webp;base64,/)
  await run.page.screenshot({ path: `${output}/speaker-portrait-preview.png` })
  await run.page.getByRole('button', { name: 'Remove portrait' }).click()
  assert.equal(await run.page.locator('.speaker-photo-preview img').count(), 0)
  await run.page.getByLabel('Upload portrait').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') })
  await run.page.getByRole('alert').getByText('Choose a JPG, PNG or WebP image up to 1 MB.').waitFor()
  await fillRequired(run.page)
  await run.page.getByRole('button', { name: 'Save speaker' }).click()
  await run.page.getByRole('heading', { name: 'Leila Haddad' }).waitFor()
  assert.equal(run.state.rows[0].id, 9)
  assert.equal(run.state.rows[0].published, true, 'new profiles retain the backend published default')
  await close(run)

  run = await setup()
  await run.page.getByRole('button', { name: 'Edit', exact: true }).click()
  run.state.validation = true
  await run.page.getByRole('button', { name: 'Save speaker' }).click()
  await run.page.getByText('This field is required.').waitFor()
  assert.equal(await run.page.getByLabel('Full name').getAttribute('aria-invalid'), 'true')
  await run.page.waitForFunction(() => document.activeElement?.id === 'speaker-name')
  assert.equal(run.state.calls.filter(call => call.method === 'PATCH').length, 1)
  await close(run)

  run = await setup({ scenario: 'refresh-error' })
  await run.page.getByRole('button', { name: 'Hide Amina Benali from event website' }).click()
  await run.page.getByText('The speaker change was saved, but the directory could not be refreshed. Retry the directory refresh.').waitFor()
  assert.equal(run.state.rows[0].published, false, 'successful PATCH remains reflected when GET refresh fails')
  const mutations = run.state.calls.filter(call => call.method !== 'GET').length
  await run.page.getByRole('button', { name: 'Refresh directory' }).click()
  await run.page.getByRole('status').getByText('Speaker hidden.').waitFor()
  assert.equal(run.state.calls.filter(call => call.method !== 'GET').length, mutations, 'refresh retry must not repeat the mutation')
  await close(run)

  run = await setup({ width: 390, theme: 'dark', scenario: 'multiple' })
  await run.page.setViewportSize({ width: 320, height: 820 }); await noOverflow(run.page)
  await run.page.setViewportSize({ width: 390, height: 844 })
  await run.page.screenshot({ path: `${output}/mobile-390-en-dark.png` })
  await run.page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const englishHeader = await run.page.evaluate(() => ({ count: document.querySelectorAll('.control-header').length, top: document.querySelector('.control-header')?.getBoundingClientRect().top, scrollY: window.scrollY }))
  assert.equal(englishHeader.count, 1, 'the English mobile page must have one dashboard header')
  assert.ok(englishHeader.scrollY > 0 && Math.abs(englishHeader.top ?? 99) < 1, 'the dashboard header stays sticky without duplication')
  await run.page.screenshot({ path: `${output}/mobile-390-en-dark-scrolled.png` })
  for (const language of ['en', 'fr', 'ar']) for (const theme of ['light', 'dark']) {
    const variant = await setup({ width: 390, language, theme })
    assert.equal(await variant.page.locator('html').getAttribute('lang'), language)
    assert.equal(await variant.page.locator('html').getAttribute('dir'), language === 'ar' ? 'rtl' : 'ltr')
    await noOverflow(variant.page); await close(variant)
  }
  await close(run)
  console.log(`Speaker management browser tests passed: ${groups} scenario groups.`)
} finally { await browser.close() }
