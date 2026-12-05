// Uses an existing Playwright installation; no project dependency is added.
// PLAYWRIGHT_MODULE=/path/to/playwright/index.js BROWSER_EXECUTABLE=/path/to/chrome node ai-preneur-frontend/tests/registration-flow.browser.mjs
import assert from 'node:assert/strict'
import { readFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const imported = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const { chromium } = imported.default ?? imported
const browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) })
const base = process.env.REGISTRATION_BASE_URL || 'http://127.0.0.1:5174/'
const screenshots = process.env.REGISTRATION_SCREENSHOTS
if (screenshots) mkdirSync(screenshots, { recursive: true })
const catalog = JSON.parse(readFileSync(new URL('../src/translations.json', import.meta.url)))
const translate = (text, language = 'en') => language === 'en' ? text : catalog[text]?.[language === 'fr' ? 0 : 1] ?? text
const event = { name: 'AI-PRENEUR', venue: 'Université Constantine 2 — Abdelhamid Mehri', starts_on: '2026-12-13', ends_on: '2026-12-16', registration_open: true, registration_available: true, registration_deadline: '2026-12-03', capacity: 0, max_clubs: 20, members_per_club: 3, hackathon_per_club: 2, hackathon_cover: '', partner_logos: [], guest_clubs: [], participating_clubs: [] }
const pass = { code: '12345678-1234-4234-8234-123456789abc', name: 'Test Participant', status: 'confirmed' }
const fullPass = 'Full Event Pass'
const hackathon = 'BankTech AI & Deep Tech Hackathon'
let groups = 0

async function setup({ width = 1280, language = 'en', theme = 'light', contentFailure = false, eventFailure = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
  await context.addInitScript(({ language, theme }) => {
    localStorage.setItem('ai-preneur-language', language)
    localStorage.setItem('ai-preneur-theme', theme)
  }, { language, theme })
  const state = { posts: 0, events: 0, tokens: 0, available: true, eventFailure, payloads: [], onPost: undefined, respond: route => route.fulfill({ status: 201, json: { ...pass, name: route.request().postDataJSON().name } }) }
  // Every API request is intercepted; registration fixtures never reach a database.
  await context.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/csrf/')) { state.tokens++; return route.fulfill({ json: { csrfToken: `mock-${state.tokens}` } }) }
    if (path.endsWith('/event/')) { state.events++; return route.fulfill({ status: state.eventFailure ? 503 : 200, json: state.eventFailure ? { error: 'Unavailable' } : { ...event, registration_available: state.available } }) }
    if (path.endsWith('/registrations/')) { state.posts++; state.payloads.push(route.request().postDataJSON()); state.onPost?.(); return state.respond(route) }
    if (path.endsWith('/program/') || path.endsWith('/speakers/')) return route.fulfill({ status: contentFailure ? 503 : 200, json: contentFailure ? { error: 'Content unavailable' } : [] })
    if (path.endsWith('/statistics/')) return route.fulfill({ json: { registered: 0, attendees: 0, confirmed_attendees: 0, by_day: [] } })
    return route.fulfill({ status: 404, json: { error: 'Unconfigured mock endpoint' } })
  })
  if (process.env.NETWORK_ISOLATED_SCREENSHOTS === '1') await context.route(/https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com)\/.*/, route => route.abort())
  const page = await context.newPage()
  const runtimeErrors = []
  page.on('pageerror', error => runtimeErrors.push(error.message))
  await page.goto(base, { waitUntil: 'domcontentloaded' })
  await page.locator('.event-header-main .event-register').waitFor({ state: 'attached' })
  return { context, page, state, language, theme, width, runtimeErrors }
}
async function enter(run, hack = false) {
  const { page } = run
  if (hack) await page.locator('.hackathon-feature-enter').click()
  else if (await page.locator('.event-header-main .event-register').isVisible()) await page.locator('.event-header-main .event-register').click()
  else { await page.locator('.event-menu-trigger').click(); await page.locator('.event-mobile-menu .event-register').click() }
  await page.locator('.registration-journey').waitFor()
  if (!run.state.eventFailure) await page.waitForFunction(() => { const button = document.querySelector('.registration-journey-primary'); return button && !button.disabled })
}
async function expectStep(run, number) {
  const name = ['Participation', 'Personal details', 'Review and confirm'][number]
  await run.page.waitForFunction(expected => document.querySelector('#registration-step-title')?.textContent === expected, translate(name, run.language))
}
async function next(run) { await run.page.locator('.registration-journey-primary').click() }
async function fill(run, withClub = false) {
  const values = { name: run.language === 'ar' ? 'سارة Benali' : 'Test Participant', email: 'participant@example.com', phone: '+213 555 000 000', organization: 'University', student_id: 'TEST-43', ...(withClub ? { club: run.language === 'ar' ? 'نادي Code' : 'Code Club' } : {}) }
  for (const [name, value] of Object.entries(values)) await run.page.locator(`#registration-${name}`).fill(value)
}
async function review(run, withClub = false) { await next(run); await expectStep(run, 1); await fill(run, withClub); await next(run); await expectStep(run, 2) }
async function assertLayout(run) {
  const result = await run.page.evaluate(() => ({
    width: innerWidth, scroll: document.documentElement.scrollWidth,
    overflow: [...document.querySelectorAll('.registration-journey input, .registration-journey select, .registration-journey button')].filter(element => {
      const r = element.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1)
    }).map(element => element.id || element.textContent),
    shortButtons: [...document.querySelectorAll('.registration-journey button, .registration-journey select')].filter(element => {
      const r = element.getBoundingClientRect(); return r.width && r.height < 43
    }).map(element => element.textContent),
  }))
  assert.ok(result.scroll <= result.width + 1, JSON.stringify(result))
  assert.deepEqual(result.overflow, [])
  assert.deepEqual(result.shortButtons, [])
}
async function snap(run, step) {
  if (screenshots && ((run.width === 1440 && run.language === 'en') || (run.width === 320 && run.language === 'fr' && run.theme === 'light') || (run.width === 390 && run.language === 'ar' && run.theme === 'dark'))) {
    await run.page.screenshot({ path: join(screenshots, `${run.width}-${run.language}-${run.theme}-step${step}.png`), fullPage: true })
  }
}

try {
  {
    const run = await setup({ contentFailure: true, eventFailure: true })
    await run.page.getByRole('button', { name: 'Retry event data', exact: true }).waitFor()
    run.state.eventFailure = false
    await run.page.getByRole('button', { name: 'Retry event data', exact: true }).click()
    await enter(run, true)
    assert.ok(run.state.events >= 3)
    assert.equal(await run.page.locator(`.registration-journey-activity input[value="${hackathon}"]`).isChecked(), true)
    await run.page.locator('#registration-profile').selectOption('Hackathon participant')
    assert.equal(await run.page.locator(`.registration-journey-activity input[value="${hackathon}"]`).isDisabled(), true)
    await next(run); await expectStep(run, 1)
    await next(run)
    await run.page.locator('.registration-error-summary').waitFor()
    assert.equal(await run.page.evaluate(() => document.activeElement.className), 'registration-error-summary')
    assert.equal(await run.page.locator('#registration-club').getAttribute('aria-invalid'), 'true')
    assert.equal(run.state.posts, 0)
    await fill(run, true); await next(run); await expectStep(run, 2)
    await next(run)
    assert.equal(await run.page.locator('#registration-consent').getAttribute('aria-invalid'), 'true')
    await run.page.locator('#registration-consent').check()
    run.state.respond = route => route.fulfill({ status: 400, json: { email: ['Enter a valid email address.'], activities: ['Choose each activity once.'] } })
    await next(run); await expectStep(run, 0)
    await run.page.locator('.registration-error-summary button').filter({ hasText: 'Email address:' }).click()
    await expectStep(run, 1)
    assert.equal(await run.page.locator('#registration-name').inputValue(), 'Test Participant')
    assert.equal(await run.page.locator('#registration-email').getAttribute('aria-invalid'), 'true')
    assert.equal(await run.page.evaluate(() => document.activeElement.id), 'registration-email')
    await run.page.locator('#registration-email').fill('updated@example.com')
    await next(run); await expectStep(run, 2)
    run.state.respond = route => route.fulfill({ status: 400, json: { student_id: ['This value is too long.'] } })
    await next(run); await expectStep(run, 1)
    assert.equal(await run.page.locator('#registration-student_id').getAttribute('aria-invalid'), 'true')
    await run.page.locator('#registration-student_id').fill('FIXED')
    await next(run); await expectStep(run, 2)
    let release
    const sent = new Promise(resolve => { run.state.onPost = resolve })
    run.state.respond = async route => { await new Promise(resolve => { release = resolve }); return route.fulfill({ status: 201, json: pass }) }
    await run.page.evaluate(() => { const form = document.querySelector('.registration-journey-form'); form.requestSubmit(); form.requestSubmit() })
    await sent
    assert.equal(run.state.posts, 3)
    assert.equal(await run.page.locator('.registration-journey-form').getAttribute('aria-busy'), 'true')
    assert.equal(await run.page.locator('.registration-journey-tools > button').isDisabled(), true)
    assert.ok(await run.page.getByRole('status').filter({ hasText: 'Submitting your registration.' }).isVisible())
    release()
    await run.page.locator('.participant-pass-qr').waitFor()
    assert.equal(await run.page.locator('.confirmation-intro h1').innerText(), 'Registration confirmed')
    assert.equal(run.state.posts, 3)
    await run.page.getByRole('button', { name: 'Back to event', exact: true }).click()
    await run.page.locator('.event-header-main').waitFor()
    assert.equal(run.state.posts, 3)
    assert.deepEqual(run.runtimeErrors, [])
    await run.context.close(); groups++
    console.log('PASS: independent failures, Hackathon origin, conditional fields, per-step validation, server-error routing/focus, pending lock, duplicate suppression and QR success')
  }
  {
    const run = await setup()
    await enter(run); await review(run); await run.page.locator('#registration-consent').check()
    run.state.respond = route => { run.state.available = false; return route.fulfill({ status: 409, json: { error: 'Registration is closed.' } }) }
    const before = run.state.events
    await next(run)
    await run.page.getByText('Registration is currently closed.', { exact: true }).waitFor()
    assert.ok(run.state.events > before)
    assert.equal(await run.page.locator('.registration-journey-form').isVisible(), false)
    run.state.available = true
    await run.page.getByRole('button', { name: 'Check availability again' }).click()
    await run.page.waitForFunction(() => !document.querySelector('.registration-journey-primary').disabled)
    assert.ok((await run.page.locator('.registration-journey-review').last().innerText()).includes('participant@example.com'))
    run.state.respond = route => { run.state.eventFailure = true; return route.fulfill({ status: 409, json: { error: 'The event has reached capacity.' } }) }
    await next(run)
    await run.page.getByText('Registration availability could not be verified. Your details have been kept on this page.').waitFor()
    assert.equal(await run.page.locator('.registration-journey-primary').isDisabled(), true)
    run.state.eventFailure = false
    await run.page.getByRole('button', { name: 'Retry event data' }).click()
    await run.page.waitForFunction(() => !document.querySelector('.registration-journey-primary').disabled)
    assert.equal(run.state.posts, 2)
    run.state.respond = route => route.fulfill({ status: 403, json: { error: 'CSRF verification failed.', code: 'csrf_failed' } })
    await next(run)
    await run.page.getByText('CSRF verification failed.', { exact: true }).waitFor()
    await run.page.waitForFunction(() => !document.querySelector('.registration-journey-primary').disabled)
    assert.equal(run.state.posts, 3)
    run.state.respond = route => route.abort('failed')
    await next(run)
    await run.page.getByRole('heading', { name: 'Registration outcome unknown' }).waitFor()
    assert.equal(run.state.posts, 4)
    assert.equal(await run.page.locator('.registration-journey-primary').isDisabled(), true)
    await run.page.getByRole('button', { name: 'Exit registration' }).click()
    await run.page.locator('.event-header-main .event-register').click()
    await run.page.getByRole('heading', { name: 'Registration outcome unknown' }).waitFor()
    assert.equal(await run.page.locator('.registration-journey-primary').isDisabled(), true)
    assert.equal(run.state.posts, 4)
    await run.context.close(); groups++
    console.log('PASS: closure and unavailable refresh retain data; CSRF never replays; uncertain outcome remains locked across re-entry')
  }
  {
    const run = await setup()
    await enter(run)
    const selected = run.page.locator(`.registration-journey-activity input[value="${fullPass}"]`)
    await selected.focus(); await selected.press('Space')
    await next(run)
    await run.page.locator('.registration-error-summary').waitFor()
    assert.equal(await run.page.locator('#registration-activities').getAttribute('aria-invalid'), 'true')
    await selected.press('Space')
    await next(run); await expectStep(run, 1)
    await fill(run)
    await run.page.locator('#registration-phone').fill('bad number')
    await next(run)
    assert.equal(await run.page.locator('#registration-phone').getAttribute('aria-invalid'), 'true')
    assert.equal(run.state.posts, 0)
    await run.context.close(); groups++
    console.log('PASS: native keyboard activity selection, empty-category and phone validation prevent advancement')
  }
  for (const width of [320, 390, 768, 1024, 1440]) for (const language of ['en', 'fr', 'ar']) for (const theme of ['light', 'dark']) {
    const run = await setup({ width, language, theme })
    await enter(run); await expectStep(run, 0); await assertLayout(run); await snap(run, 1)
    assert.equal(await run.page.locator('html').getAttribute('dir'), language === 'ar' ? 'rtl' : 'ltr')
    assert.equal(await run.page.locator('html').getAttribute('data-theme'), theme)
    assert.equal(await run.page.locator(`.registration-journey-activity input[value="${fullPass}"]`).isChecked(), true)
    await next(run); await expectStep(run, 1); await fill(run, true); await assertLayout(run); await snap(run, 2)
    await run.page.locator('.registration-journey-actions .registration-journey-secondary').click(); await expectStep(run, 0)
    await next(run); await expectStep(run, 1)
    assert.equal(await run.page.locator('#registration-name').inputValue(), language === 'ar' ? 'سارة Benali' : 'Test Participant')
    assert.equal(await run.page.locator('#registration-club').inputValue(), language === 'ar' ? 'نادي Code' : 'Code Club')
    await next(run); await expectStep(run, 2); await assertLayout(run); await snap(run, 3)
    assert.equal(await run.page.getByRole('button', { name: translate('Edit personal details', language), exact: true }).innerText(), translate('Edit', language))
    const bidi = await run.page.evaluate(() => {
      const counter = document.querySelector('.registration-journey-step-heading p bdi')
      const range = document.createRange()
      range.setStart(counter.firstChild, 0); range.setEnd(counter.firstChild, 1)
      const first = range.getBoundingClientRect().left
      const last = counter.lastChild
      const length = last.textContent.length
      range.setStart(last, length - 1); range.setEnd(last, length)
      return {
        counterDirection: getComputedStyle(counter).direction,
        counterOrdered: first < range.getBoundingClientRect().left,
        valueDirections: [...document.querySelectorAll('.registration-journey-review dd bdi')].map(element => element.dir),
        valuesAligned: [...document.querySelectorAll('.registration-journey-review dd bdi')].every(element => {
          const label = element.closest('div').querySelector('dt')
          range.selectNodeContents(label)
          const labelRect = range.getBoundingClientRect()
          range.selectNodeContents(element)
          const valueRect = range.getBoundingClientRect()
          return Math.abs(labelRect.right - valueRect.right) < 2
        }),
      }
    })
    assert.equal(bidi.counterDirection, 'ltr')
    assert.equal(bidi.counterOrdered, true)
    assert.deepEqual(bidi.valueDirections, ['auto', 'ltr', 'ltr', 'auto', 'auto', 'ltr'])
    if (language === 'ar') assert.equal(bidi.valuesAligned, true)
    await run.page.locator('.registration-journey-review-heading button').last().click(); await expectStep(run, 1)
    await run.page.locator('#registration-organization').fill('Updated University')
    await next(run); await expectStep(run, 2)
    assert.ok((await run.page.locator('.registration-journey-review').last().innerText()).includes('Updated University'))
    await run.page.locator('#registration-consent').check()
    await run.page.locator('.registration-journey-progress button').first().click(); await expectStep(run, 0)
    await next(run); await expectStep(run, 1); await next(run); await expectStep(run, 2)
    assert.equal(await run.page.locator('#registration-consent').isChecked(), true)
    assert.equal(run.state.posts, 0)
    await next(run); await run.page.locator('.participant-pass-qr').waitFor()
    assert.equal(run.state.posts, 1)
    assert.deepEqual(run.state.payloads[0], { name: language === 'ar' ? 'سارة Benali' : 'Test Participant', email: 'participant@example.com', phone: '+213 555 000 000', organization: 'Updated University', club: language === 'ar' ? 'نادي Code' : 'Code Club', student_id: 'TEST-43', profile: 'Student visitor', consent: true, activities: [fullPass] })
    assert.deepEqual(run.runtimeErrors, [])
    await run.context.close(); groups++
    console.log(`PASS: ${width}px / ${language} / ${theme}: all steps, layout, back/edit retention, consent and successful payload`)
  }
  console.log(`${groups} mocked browser scenario groups passed. No operational API writes.`)
} finally { await browser.close() }
