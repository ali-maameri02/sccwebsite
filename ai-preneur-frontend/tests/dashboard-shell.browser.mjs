import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const imported = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const { chromium } = imported.default ?? imported
const browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) })
const base = process.env.DASHBOARD_BASE_URL || 'http://127.0.0.1:5174/'
const output = process.env.DASHBOARD_SCREENSHOTS || '/tmp/phase62-dashboard'
const event = { name: 'AI-PRENEUR', venue: 'Université Constantine 2', starts_on: '2026-12-13', ends_on: '2026-12-16', registration_open: true, registration_available: true, registration_deadline: '2026-12-03', capacity: 0, hackathon_cover: '', partner_logos: [], guest_clubs: [], participating_clubs: [], max_clubs: 20, members_per_club: 3, hackathon_per_club: 2 }
const translations = {
  en: { 'Open navigation': 'Open navigation', 'Event management': 'Event management', Reception: 'Reception', Overview: 'Overview', Speakers: 'Speakers', Participants: 'Participants', Program: 'Program', 'Save or discard your changes before leaving this section.': 'Save or discard your changes before leaving this section.' },
  fr: { 'Open navigation': 'Ouvrir la navigation', 'Event management': 'Gestion de l’événement', Reception: 'Accueil', Overview: 'Accueil', Speakers: 'Intervenants', Participants: 'Participants', Program: 'Programme', 'Save or discard your changes before leaving this section.': 'Enregistrez ou annulez vos modifications avant de quitter cette section.' },
  ar: { 'Open navigation': 'فتح التنقل', 'Event management': 'إدارة الملتقى', Reception: 'الاستقبال', Overview: 'الرئيسية', Speakers: 'المتحدثون', Participants: 'المشاركون', Program: 'البرنامج', 'Save or discard your changes before leaving this section.': 'احفظ تغييراتك أو تخلّص منها قبل مغادرة هذا القسم.' },
}
let groups = 0
const errors = []

async function setup({ width = 1440, language = 'en', theme = 'light', startView = 'overview' } = {}) {
  const context = await browser.newContext({ viewport: { width, height: width <= 430 ? 844 : 900 }, reducedMotion: 'reduce' })
  await context.addInitScript(({ language, theme }) => { localStorage.setItem('ai-preneur-language', language); localStorage.setItem('ai-preneur-theme', theme) }, { language, theme })
  const state = { accessRequests: 0, speakerRequests: 0, forceExpiredSpeakers: false, holdAttendance: false, releaseAttendance: undefined, posts: [] }
  await context.route('**/api/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname, method = route.request().method()
    if (path.endsWith('/csrf/')) return route.fulfill({ json: { csrfToken: 'mock' } })
    if (path.endsWith('/access/')) {
      state.accessRequests++
      if (state.accessRequests > 1) state.forceExpiredSpeakers = false
      return route.fulfill({ json: { authenticated: true, can_manage: true } })
    }
    if (path.endsWith('/event/')) return route.fulfill({ json: event })
    if (path.endsWith('/statistics/')) return route.fulfill({ json: { registered: 5, attendees: 1, confirmed_attendees: 1, checkins: 1, cancelled: 0, by_day: [] } })
    if (path.endsWith('/participants/') && method === 'GET') {
      const q = url.searchParams.get('q') || ''
      const item = { id: 1, name: 'Sample Participant', email: 'person@example.test', organization: 'University', club: '', phone: '', code: '12345678-1234-4234-8234-123456789abc', status: 'confirmed', checkins: [], activities: [] }
      return route.fulfill({ json: { items: q ? [item] : [], total: q ? 1 : 0 } })
    }
    if (path.endsWith('/speakers/') && url.searchParams.has('manage')) {
      state.speakerRequests++
      if (state.forceExpiredSpeakers) {
        return route.fulfill({ status: 401, json: { error: 'Session expired' } })
      }
    }
    if (path.endsWith('/speakers/') || path.endsWith('/program/')) return route.fulfill({ json: [] })
    if (path.endsWith('/attendance/') && method === 'POST') {
      state.posts.push(route.request().postDataJSON())
      if (state.holdAttendance) await new Promise(resolve => { state.releaseAttendance = resolve })
      const day = route.request().postDataJSON().day
      return route.fulfill({ status: 201, json: { day, checked_at: `${day}T08:00:00Z`, duplicate: false } })
    }
    if (path.endsWith('/attendance/')) return route.fulfill({ json: [] })
    if (path.endsWith('/logout/')) return route.fulfill({ json: { ok: true } })
    return route.fulfill({ status: 404, json: { error: `Unexpected mocked request: ${path}` } })
  })
  if (process.env.NETWORK_ISOLATED_SCREENSHOTS === '1') await context.route(/https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com)\/.*/, route => route.abort())
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  await page.clock.setFixedTime(new Date('2026-12-14T08:00:00Z'))
  await page.goto(`${base}control?view=${startView}`)
  await page.locator('.dashboard-header-title h1').waitFor()
  return { context, page, state, width, language, theme }
}

async function goTo(run, label) {
  const target = translations[run.language][label] || label
  if (await run.page.locator('.dashboard-menu-toggle').isVisible()) {
    if (await run.page.locator('.dashboard-menu-toggle').getAttribute('aria-expanded') !== 'true') await run.page.getByRole('button', { name: translations[run.language]['Open navigation'], exact: true }).click()
    await run.page.getByRole('dialog').getByRole('navigation', { name: translations[run.language]['Event management'] }).getByRole('button', { name: target, exact: true }).click()
  } else {
    await run.page.locator('.dashboard-sidebar').getByRole('navigation', { name: translations[run.language]['Event management'] }).getByRole('button', { name: target, exact: true }).click()
  }
}
async function close(run) { assert.deepEqual(errors.splice(0), []); await run.context.close(); groups++ }
async function noOverflow(page) { assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `horizontal overflow at ${await page.evaluate(() => innerWidth)}px`) }
async function screenshot(run, name) { await noOverflow(run.page); await run.page.screenshot({ path: `${output}/${name}.png`, fullPage: true }) }

try {
  await mkdir(output, { recursive: true })

  // Responsive and visual matrix: both themes, all three languages, all approved widths.
  for (const language of ['en', 'fr', 'ar']) for (const theme of ['light', 'dark']) {
    const run = await setup({ width: 390, language, theme })
    assert.equal(await run.page.locator('html').getAttribute('lang'), language)
    assert.equal(await run.page.locator('html').getAttribute('dir'), language === 'ar' ? 'rtl' : 'ltr')
    assert.equal(await run.page.locator('html').getAttribute('data-theme'), theme)
    await screenshot(run, `mobile-390-${language}-${theme}`)
    for (const width of [320, 430, 768, 1024, 1280, 1440]) { await run.page.setViewportSize({ width, height: 900 }); await noOverflow(run.page) }
    await close(run)
  }
  for (const theme of ['light', 'dark']) {
    const run = await setup({ width: 1440, language: 'en', theme })
    await screenshot(run, `desktop-1440-en-${theme}`)
    await close(run)
  }

  // Mobile drawer: initial focus, Shift+Tab/Tab wrapping, focus containment, Escape, restoration.
  let run = await setup({ width: 390 })
  const menu = run.page.getByRole('button', { name: 'Open navigation', exact: true })
  await menu.click()
  const drawer = run.page.getByRole('dialog', { name: 'Event management' })
  await drawer.waitFor()
  await drawer.getByRole('link', { name: /Return to event website|Retour au site de l’événement|العودة إلى موقع الملتقى/ }).waitFor()
  await screenshot(run, 'mobile-390-en-light-drawer')
  const closeButton = drawer.getByRole('button', { name: 'Close navigation', exact: true })
  assert.equal(await closeButton.evaluate(element => element === document.activeElement), true)
  await closeButton.press('Shift+Tab')
  assert.equal(await drawer.getByRole('button', { name: 'Sign out', exact: true }).evaluate(element => element === document.activeElement), true)
  await run.page.keyboard.press('Tab')
  assert.equal(await closeButton.evaluate(element => element === document.activeElement), true)
  await run.page.locator('.dashboard-header-title h1').focus()
  assert.equal(await closeButton.evaluate(element => element === document.activeElement), true, 'focus must remain in drawer')
  await run.page.keyboard.press('Escape')
  await drawer.waitFor({ state: 'detached' })
  assert.equal(await menu.evaluate(element => element === document.activeElement), true, 'focus returns to drawer trigger')
  await goTo(run, 'Speakers')
  assert.equal(new URL(run.page.url()).searchParams.get('view'), 'speakers')
  await menu.click()
  assert.equal(await drawer.getByRole('navigation', { name: 'Event management' }).locator('[aria-current="page"]:visible').count(), 1)
  await run.page.keyboard.press('Escape')
  await run.page.goBack()
  await run.page.waitForFunction(() => new URL(location.href).searchParams.get('view') === 'overview')
  await run.page.goForward()
  await run.page.waitForFunction(() => new URL(location.href).searchParams.get('view') === 'speakers')
  await close(run)

  // Unsaved content and participant-search state block sidebar and browser-history transitions.
  run = await setup({ width: 1440 })
  await goTo(run, 'Speakers')
  await run.page.getByRole('button', { name: 'Add speaker', exact: true }).click()
  await goTo(run, 'Participants')
  assert.equal(new URL(run.page.url()).searchParams.get('view'), 'speakers')
  await run.page.getByText('Save or discard your changes before leaving this section.', { exact: true }).waitFor()
  await run.page.getByRole('button', { name: 'Cancel editing', exact: true }).click()
  await goTo(run, 'Participants')
  await run.page.getByLabel('Search by name, email, club, organization, or pass code').fill('pending query')
  await goTo(run, 'Overview')
  assert.equal(new URL(run.page.url()).searchParams.get('view'), 'participants')
  await run.page.locator('.dashboard-return-header a').click()
  assert.equal(new URL(run.page.url()).pathname, '/control', 'return link is protected while form search is dirty')
  await run.page.goBack()
  await run.page.waitForFunction(() => new URL(location.href).searchParams.get('view') === 'participants')
  assert.equal(await run.page.evaluate(() => new URL(location.href).searchParams.get('view')), 'participants', 'browser history is protected while search is dirty')
  await run.page.getByLabel('Search by name, email, club, organization, or pass code').fill('')
  await run.page.getByRole('button', { name: 'Search', exact: true }).click()
  await goTo(run, 'Settings')
  await run.page.getByLabel('Event name').fill('Changed unsaved event name')
  await goTo(run, 'Speakers')
  assert.equal(new URL(run.page.url()).searchParams.get('view'), 'settings')
  await run.page.getByLabel('Event name').fill(event.name)
  await run.page.getByRole('button', { name: 'Save settings' }).click()
  await run.page.getByText('Event settings saved.', { exact: true }).waitFor()
  await goTo(run, 'Overview')
  await goTo(run, 'Organizations')
  await run.page.getByRole('button', { name: 'Add organization', exact: true }).click()
  await run.page.getByRole('textbox', { name: 'Name', exact: true }).fill('Unsaved organization')
  await goTo(run, 'Program')
  assert.equal(new URL(run.page.url()).searchParams.get('view'), 'organizations')
  run.page.once('dialog', dialog => dialog.accept())
  await run.page.getByRole('button', { name: 'Guest clubs', exact: true }).click()
  await goTo(run, 'Program')
  assert.equal(new URL(run.page.url()).searchParams.get('view'), 'program')
  await goTo(run, 'Settings')
  await run.page.getByLabel('Image URL').fill('https://example.test/cover.webp')
  await goTo(run, 'Overview')
  assert.equal(new URL(run.page.url()).searchParams.get('view'), 'settings')
  await close(run)

  // Both public-site entry points remain guarded on mobile and work when clean.
  run = await setup({ width: 390 })
  await goTo(run, 'Participants')
  await run.page.getByLabel('Search by name, email, club, organization, or pass code').fill('pending query')
  await run.page.getByRole('button', { name: 'Open navigation', exact: true }).click()
  await run.page.getByRole('dialog').getByRole('link', { name: /Return to event website/ }).click()
  assert.equal(await run.page.evaluate(() => location.pathname), '/control')
  await run.page.keyboard.press('Escape')
  await run.page.getByLabel('Search by name, email, club, organization, or pass code').fill('')
  await run.page.getByRole('button', { name: 'Search', exact: true }).click()
  await run.page.getByRole('button', { name: 'Open navigation', exact: true }).click()
  await run.page.getByRole('dialog').getByRole('link', { name: /Return to event website/ }).click()
  await run.page.waitForFunction(() => location.pathname === '/')
  await close(run)

  run = await setup({ width: 1280 })
  await run.page.locator('.dashboard-return-header a').click()
  await run.page.waitForFunction(() => location.pathname === '/')
  await close(run)

  // Shared session expiry: protected editor failure returns to sign-in and Retry session restores access.
  run = await setup({ width: 1280 })
  run.state.forceExpiredSpeakers = true
  await goTo(run, 'Speakers')
  await run.page.waitForTimeout(1200)
  assert.ok(run.state.speakerRequests >= 1, `speaker request missing: ${await run.page.locator('body').innerText()}`)
  assert.equal(await run.page.getByRole('button', { name: 'Sign in', exact: true }).count(), 1, `session recovery state missing: ${await run.page.locator('body').innerText()}`)
  await run.page.getByText('Your session expired or reception access is unavailable. Sign in again.', { exact: true }).waitFor()
  await run.page.getByRole('button', { name: 'Retry session', exact: true }).click()
  await run.page.getByRole('button', { name: 'Add speaker', exact: true }).waitFor()
  assert.ok(run.state.accessRequests >= 2)
  await close(run)

  // Pending reception attendance writes block section changes until resolved.
  run = await setup({ width: 1024 })
  await goTo(run, 'Reception')
  await run.page.locator('#reception-day').selectOption('2026-12-14')
  await run.page.locator('#reception-code').fill('12345678-1234-4234-8234-123456789abc')
  await run.page.getByRole('button', { name: 'Look up participant', exact: true }).click()
  await run.page.locator('[data-phase="preview"]').waitFor()
  run.state.holdAttendance = true
  await run.page.getByRole('button', { name: 'Confirm attendance', exact: true }).click()
  await run.page.waitForFunction(() => document.querySelector('[data-phase="pending"]'))
  await goTo(run, 'Program')
  assert.equal(new URL(run.page.url()).searchParams.get('view'), 'reception')
  await run.page.getByText('Finish or reconcile the current reception operation before leaving.', { exact: true }).waitFor()
  run.state.holdAttendance = false
  run.state.releaseAttendance?.()
  await run.page.locator('[data-phase="recorded"]').waitFor()
  await goTo(run, 'Program')
  assert.equal(new URL(run.page.url()).searchParams.get('view'), 'program')
  assert.deepEqual(run.state.posts, [{ code: '12345678-1234-4234-8234-123456789abc', day: '2026-12-14' }])
  await close(run)

  console.log(`PASS ${groups} dashboard browser scenario groups; screenshots: ${output}`)
} finally { await browser.close() }
