import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const imported = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const { chromium } = imported.default ?? imported
const browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) })
const base = process.env.DASHBOARD_BASE_URL || 'http://127.0.0.1:5176/'
const output = process.env.OVERVIEW_SCREENSHOTS || '/tmp/phase63-overview'
const event = { name: 'AI-PRENEUR', venue: 'Université Constantine 2', starts_on: '2026-12-13', ends_on: '2026-12-16', registration_open: true, registration_available: true, registration_deadline: '2026-12-03', capacity: 20, hackathon_cover: '', partner_logos: [], guest_clubs: [], participating_clubs: [], max_clubs: 20, members_per_club: 3, hackathon_per_club: 2 }
const normal = { registered: 10, attendees: 4, confirmed_attendees: 4, checkins: 6, cancelled: 2, by_day: [{ day: '2026-12-13', total: 2 }, { day: '2026-12-14', total: 4 }] }
let groups = 0
const errors = []

async function setup({ width = 1440, language = 'en', theme = 'light', scenario = 'normal' } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 980 }, reducedMotion: 'reduce' })
  await context.addInitScript(({ language, theme }) => { localStorage.setItem('ai-preneur-language', language); localStorage.setItem('ai-preneur-theme', theme) }, { language, theme })
  const state = { eventRequests: 0, statsRequests: 0, releases: [] }
  await context.route('**/api/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname
    if (path.endsWith('/csrf/')) return route.fulfill({ json: { csrfToken: 'mock' } })
    if (path.endsWith('/access/')) return route.fulfill({ json: { authenticated: true, can_manage: true } })
    if (path.endsWith('/event/')) {
      state.eventRequests++
      if (scenario === 'event-error') return route.fulfill({ status: 503, json: { error: 'Event data unavailable' } })
      if (scenario === 'loading') await new Promise(resolve => { state.releases.push(resolve) })
      return route.fulfill({ json: scenario === 'unlimited' ? { ...event, capacity: 0 } : event })
    }
    if (path.endsWith('/statistics/')) {
      state.statsRequests++
      if (scenario === 'session-error') return route.fulfill({ status: 401, json: { error: 'Session expired' } })
      if (scenario === 'stats-error' && state.statsRequests === 1) return route.fulfill({ status: 503, json: { error: 'Statistics unavailable' } })
      if (scenario === 'stale-error' && state.statsRequests > 1) return route.fulfill({ status: 503, json: { error: 'Statistics unavailable' } })
      if (scenario === 'loading' || scenario === 'slow-stats') await new Promise(resolve => { state.releases.push(resolve) })
      if (scenario === 'empty') return route.fulfill({ json: { registered: 0, attendees: 0, confirmed_attendees: 0, checkins: 0, cancelled: 0, by_day: [] } })
      if (scenario === 'inconsistent') return route.fulfill({ json: { registered: 2, attendees: 5, confirmed_attendees: 4, checkins: 3, cancelled: 0, by_day: [{ day: '2026-12-13', total: 8 }] } })
      return route.fulfill({ json: normal })
    }
    if (path.endsWith('/logout/')) return route.fulfill({ json: { ok: true } })
    return route.fulfill({ status: 404, json: { error: `Unexpected mocked request: ${path}` } })
  })
  // Set NETWORK_ISOLATED_SCREENSHOTS=1 only when capturing offline layout snapshots; those captures use fallback fonts.
  if (process.env.NETWORK_ISOLATED_SCREENSHOTS === '1') await context.route(/https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com)\/.*/, route => route.abort())
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  await page.clock.setFixedTime(new Date('2026-12-14T08:00:00Z'))
  await page.goto(`${base}control?view=overview`)
  if (scenario === 'session-error') await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  else {
    await page.locator('.event-overview').waitFor()
    if (scenario !== 'loading' && scenario !== 'slow-stats') await page.waitForFunction(() => document.querySelector('.event-overview')?.getAttribute('aria-busy') === 'false')
  }
  return { context, page, state, width, language, theme, scenario }
}

async function close(run) { assert.deepEqual(errors.splice(0), []); await run.context.close(); groups++ }
async function noOverflow(page) { assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `horizontal overflow at ${await page.evaluate(() => innerWidth)}px`) }
async function screenshot(run, name) { await noOverflow(run.page); await run.page.screenshot({ path: `${output}/${name}.png`, fullPage: true }) }

try {
  await mkdir(output, { recursive: true })

  // Metric calculations run against the Vite-compiled source module used by the page.
  if (!process.env.OVERVIEW_SKIP_SOURCE_METRICS) {
    const run = await setup()
    const calculations = await run.page.evaluate(async () => {
      const { overviewMetrics, capacityMetrics } = await import('/src/components/dashboard/overviewMetrics.ts')
      const base = { registered: 10, attendees: 4, confirmed_attendees: 4, checkins: 6, cancelled: 2, by_day: [{ day: '2026-12-13', total: 2 }, { day: '2026-12-14', total: 4 }] }
      const rate = overviewMetrics(base)
      const zero = overviewMetrics({ ...base, registered: 0, confirmed_attendees: 0, checkins: 0, by_day: [] })
      const mismatch = overviewMetrics({ ...base, confirmed_attendees: 14, checkins: 3, by_day: [{ day: '2026-99-99', total: 8 }] })
      return { rate: rate.rate, zeroRate: zero.rate, warnings: mismatch.warnings, visibleMismatchDays: mismatch.days.length, limited: capacityMetrics({ capacity: 20 }, 10), unlimited: capacityMetrics({ capacity: 0 }, 10), overCapacity: capacityMetrics({ capacity: 5 }, 6) }
    })
    assert.equal(calculations.rate, 40)
    assert.equal(calculations.zeroRate, undefined)
    assert.ok(calculations.warnings.includes('confirmed-attendees-exceed-registrations'))
    assert.ok(calculations.warnings.includes('daily-total-mismatch'))
    assert.equal(calculations.visibleMismatchDays, 0)
    assert.equal(calculations.limited.utilization, 50)
    assert.equal(calculations.unlimited.utilization, undefined)
    assert.equal(calculations.overCapacity.inconsistent, true)
    await close(run)
  }

  // Normal values, correct definitions, capacity/open distinction, actual bar chart and guarded quick actions.
  const normalRun = await setup()
  const fontFamilies = await normalRun.page.evaluate(() => ({ body: getComputedStyle(document.body).fontFamily, latin: getComputedStyle(document.documentElement).getPropertyValue('--font-latin'), arabic: getComputedStyle(document.documentElement).getPropertyValue('--font-arabic') }))
  assert.match(fontFamilies.body, /Space Grotesk/)
  assert.match(fontFamilies.latin, /Space Grotesk/)
  assert.match(fontFamilies.arabic, /IBM Plex Sans Arabic/)
  assert.equal(await normalRun.page.locator('.event-overview-metric').first().evaluate(element => getComputedStyle(element).minHeight), '116px')
  assert.equal(await normalRun.page.locator('.event-overview-quick-actions button span:last-child').first().evaluate(element => getComputedStyle(element).color), 'rgb(16, 75, 209)')
  assert.equal(await normalRun.page.locator('.event-overview-metric strong').nth(0).innerText(), '10')
  assert.equal(await normalRun.page.locator('.event-overview-metric strong').nth(1).innerText(), '4')
  assert.equal(await normalRun.page.locator('.event-overview-metric strong').nth(2).innerText(), '6')
  assert.equal(await normalRun.page.locator('.event-overview-metric strong').nth(3).innerText(), '2')
  assert.equal(await normalRun.page.locator('.event-overview-metric strong').nth(4).innerText(), '40%')
  assert.equal(await normalRun.page.getByText('Available now', { exact: true }).count(), 1)
  assert.equal(await normalRun.page.getByText('50%', { exact: true }).count(), 1)
  assert.equal(await normalRun.page.locator('.event-overview-chart li').count(), 2)
  assert.equal(await normalRun.page.getByRole('list', { name: 'Daily attendance' }).count(), 1)
  assert.equal(normalRun.state.eventRequests, 1)
  assert.equal(normalRun.state.statsRequests, 1)
  await screenshot(normalRun, 'desktop-1440-en-light-normal')
  await normalRun.page.getByRole('button', { name: /Refresh overview/ }).click()
  await normalRun.page.waitForFunction(() => document.querySelector('.event-overview-refresh')?.disabled === false)
  assert.equal(normalRun.state.eventRequests, 2)
  assert.equal(normalRun.state.statsRequests, 2)
  const participantsAction = normalRun.page.locator('.event-overview-quick-actions').getByRole('button', { name: 'Participants', exact: true })
  await participantsAction.focus()
  await normalRun.page.keyboard.press('Enter')
  assert.equal(new URL(normalRun.page.url()).searchParams.get('view'), 'participants')
  await close(normalRun)
  const normalMobile = await setup({ width: 390 })
  await screenshot(normalMobile, 'mobile-390-en-light-normal')
  await close(normalMobile)
  const normalDark = await setup({ width: 1440, theme: 'dark' })
  await screenshot(normalDark, 'desktop-1440-en-dark-normal')
  await close(normalDark)

  // Event details become available even while statistics are still pending.
  const independent = await setup({ scenario: 'slow-stats' })
  await independent.page.getByRole('heading', { name: 'AI-PRENEUR', exact: true }).waitFor()
  assert.equal(await independent.page.getByText('Event in progress', { exact: true }).count(), 1)
  assert.equal(await independent.page.getByRole('status').filter({ hasText: /Loading overview data/ }).count(), 2)
  independent.state.releases.forEach(release => release())
  await independent.page.waitForFunction(() => document.querySelector('.event-overview')?.getAttribute('aria-busy') === 'false')
  assert.equal(await independent.page.locator('.event-overview-metric strong').nth(0).innerText(), '10')
  await close(independent)

  // Empty values are real zeroes, denominator zero is explicitly N/A, no fabricated chart rows.
  const emptyDesktop = await setup({ scenario: 'empty' })
  assert.equal(await emptyDesktop.page.locator('.event-overview-metric strong').nth(0).innerText(), '0')
  assert.equal(await emptyDesktop.page.locator('.event-overview-metric strong').nth(4).innerText(), 'N/A')
  assert.equal(await emptyDesktop.page.getByText('No attendance has been recorded yet.').count(), 1)
  await screenshot(emptyDesktop, 'desktop-1440-en-light-empty')
  await close(emptyDesktop)
  const emptyMobile = await setup({ width: 390, scenario: 'empty', language: 'fr', theme: 'dark' })
  await screenshot(emptyMobile, 'mobile-390-fr-dark-empty')
  await close(emptyMobile)

  // Loading and error states retain independent retries and do not present missing data as zero.
  const loadingRuns = []
  for (const width of [1440, 390]) {
    const pending = await setup({ width, scenario: 'loading' })
    assert.equal(await pending.page.getByRole('status').filter({ hasText: /Loading overview data/ }).count(), 2)
    await screenshot(pending, width === 1440 ? 'desktop-1440-en-light-loading' : 'mobile-390-en-light-loading')
    pending.state.releases.forEach(release => release())
    await pending.page.waitForTimeout(150)
    await close(pending)
  }
  void loadingRuns
  const errorDesktop = await setup({ scenario: 'stats-error' })
  await errorDesktop.page.getByRole('alert').getByText(/Some overview data/).waitFor()
  assert.equal(await errorDesktop.page.getByText('Participation data unavailable.', { exact: true }).count(), 1)
  assert.equal(await errorDesktop.page.locator('.event-overview-metric strong').count(), 0)
  assert.equal(await errorDesktop.page.getByText('Retry overview').count(), 1)
  assert.equal(await errorDesktop.page.getByText('No successful refresh yet', { exact: true }).count(), 1)
  await screenshot(errorDesktop, 'desktop-1440-en-light-error')
  await errorDesktop.page.getByRole('button', { name: 'Retry overview', exact: true }).click()
  await errorDesktop.page.getByText('Participation data unavailable.', { exact: true }).waitFor({ state: 'detached' })
  assert.equal(await errorDesktop.page.locator('.event-overview-metric strong').nth(0).innerText(), '10')
  assert.equal(await errorDesktop.page.getByText('No successful refresh yet', { exact: true }).count(), 0)
  await close(errorDesktop)
  const errorMobile = await setup({ width: 390, scenario: 'event-error', language: 'ar', theme: 'dark' })
  await errorMobile.page.locator('.event-overview-notice').waitFor()
  assert.equal(await errorMobile.page.locator('html').getAttribute('dir'), 'rtl')
  assert.equal(await errorMobile.page.locator('.event-overview-metric').first().evaluate(element => getComputedStyle(element).minHeight), '96px')
  assert.equal(await errorMobile.page.locator('.event-overview-quick-actions button span:last-child').first().evaluate(element => getComputedStyle(element).color), 'rgb(142, 178, 255)')
  assert.equal(await errorMobile.page.locator('.event-overview-quick-actions button span:last-child').first().evaluate(element => getComputedStyle(element).transform), 'matrix(-1, 0, 0, 1, 0, 0)')
  await screenshot(errorMobile, 'mobile-390-ar-dark-error')
  await close(errorMobile)

  const stale = await setup({ scenario: 'stale-error' })
  await stale.page.getByRole('button', { name: /Refresh overview/ }).click()
  await stale.page.getByText('Showing the last successfully loaded values for the affected data.').waitFor()
  assert.equal(await stale.page.locator('.event-overview-metric strong').nth(0).innerText(), '10')
  await stale.page.getByText('Daily attendance may be out of date.').waitFor()
  await close(stale)

  const expired = await setup({ scenario: 'session-error' })
  await expired.page.getByText('Your session expired or reception access is unavailable. Sign in again.').waitFor()
  assert.equal(await expired.page.locator('.event-overview').count(), 0)
  await close(expired)

  // Unlimited capacity stays separate from registration availability; inconsistent API values are surfaced.
  const unlimited = await setup({ scenario: 'unlimited' })
  assert.equal(await unlimited.page.getByText('Unlimited', { exact: true }).count(), 1)
  assert.equal(await unlimited.page.getByText('Available now', { exact: true }).count(), 1)
  await close(unlimited)
  const inconsistent = await setup({ scenario: 'inconsistent' })
  await inconsistent.page.getByRole('alert').getByText(/API returned inconsistent values/).waitFor()
  await close(inconsistent)

  // Responsive, theme, and locale matrix. Includes all requested sizes and all supported languages/themes.
  for (const language of ['en', 'fr', 'ar']) for (const theme of ['light', 'dark']) {
    const localized = await setup({ width: 320, language, theme })
    assert.equal(await localized.page.locator('html').getAttribute('lang'), language)
    assert.equal(await localized.page.locator('html').getAttribute('dir'), language === 'ar' ? 'rtl' : 'ltr')
    assert.equal(await localized.page.locator('html').getAttribute('data-theme'), theme)
    for (const width of [320, 390, 430, 768, 1024, 1280, 1440]) { await localized.page.setViewportSize({ width, height: 980 }); await noOverflow(localized.page) }
    await close(localized)
  }
  console.log(`PASS ${groups} overview browser scenario groups; screenshots: ${output}`)
} finally { await browser.close() }
