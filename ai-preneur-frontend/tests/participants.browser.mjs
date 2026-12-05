import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const imported = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const { chromium } = imported.default ?? imported
const browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) })
const base = process.env.DASHBOARD_BASE_URL || 'http://127.0.0.1:5174/'
const output = process.env.PARTICIPANTS_SCREENSHOTS || '/tmp/phase64-participants'
const event = { name: 'AI-PRENEUR', venue: 'Université Constantine 2', starts_on: '2026-12-13', ends_on: '2026-12-16', registration_open: true, registration_available: true, registration_deadline: '2026-12-03', capacity: 0, hackathon_cover: '', partner_logos: [], guest_clubs: [], participating_clubs: [], max_clubs: 20, members_per_club: 3, hackathon_per_club: 2 }
const code = '12345678-1234-4234-8234-123456789abc'
let groups = 0
const pageErrors = []

function makeRows(count = 51) { return Array.from({ length: count }, (_, index) => ({ id: index + 1, name: index === 0 ? 'Amina Benali' : `Participant ${String(index + 1).padStart(2, '0')}`, email: `participant${index + 1}@example.test`, organization: index === 0 ? 'Université Constantine 2' : 'Example University', club: index === 0 ? 'SCC' : '', phone: '+213555000000', code: index === 0 ? code : `22345678-1234-4234-8234-${String(index + 1).padStart(12, '0')}`, status: 'confirmed', checkins: index === 0 ? ['2026-12-13'] : [], activities: ['Conference'] })) }

async function setup({ width = 1440, language = 'en', theme = 'light', scenario = '' } = {}) {
  const context = await browser.newContext({ viewport: { width, height: width < 500 ? 900 : 1000 }, reducedMotion: 'reduce' })
  await context.addInitScript(({ language, theme }) => { localStorage.setItem('ai-preneur-language', language); localStorage.setItem('ai-preneur-theme', theme) }, { language, theme })
  const state = { rows: makeRows(), listRequests: [], patches: [], statsRequests: 0, holdOld: false, releaseOld: undefined, markOldSeen: undefined, failOnce: scenario === 'list-error', patchFailure: '', statsFailure: false, accessFailure: false, posts: [] }
  await context.route('**/api/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname, method = route.request().method()
    if (path.endsWith('/csrf/')) return route.fulfill({ json: { csrfToken: 'test-csrf' } })
    if (path.endsWith('/access/')) return route.fulfill({ json: { authenticated: !state.accessFailure, can_manage: !state.accessFailure } })
    if (path.endsWith('/event/')) return route.fulfill({ json: event })
    if (path.endsWith('/statistics/')) { state.statsRequests++; if (state.statsFailure) return route.fulfill({ status: 503, json: { error: 'Stats unavailable' } }); return route.fulfill({ json: { registered: state.rows.length, attendees: 1, confirmed_attendees: 1, checkins: 1, cancelled: 0, by_day: [] } }) }
    if (path.endsWith('/participants/') && method === 'GET') {
      const q = url.searchParams.get('q') || '', requestedPage = Number(url.searchParams.get('page') || 1)
      state.listRequests.push({ q, page: requestedPage })
      if (scenario === 'expired-list') return route.fulfill({ status: 401, json: { error: 'Session expired' } })
      if (q && state.failOnce) { state.failOnce = false; return route.fulfill({ status: 503, json: { error: 'Participant service unavailable' } }) }
      if (q === 'slow old' && state.holdOld) { state.markOldSeen?.(); await new Promise(resolve => { state.releaseOld = resolve }) }
      if (q === 'refresh-error' && state.patchFailure === 'refresh') return route.fulfill({ status: 503, json: { error: 'List unavailable' } })
      let found = q ? state.rows.filter(row => [row.name, row.email, row.organization, row.club].some(value => value.toLowerCase().includes(q.toLowerCase())) || row.code.toLowerCase() === q.toLowerCase()) : state.rows
      if (scenario === 'empty') found = []
      if (scenario === 'cancelled') found = found.map(row => ({ ...row, status: 'cancelled' }))
      const total = scenario === 'empty' ? 0 : state.rows.length
      const start = (requestedPage - 1) * 50
      return route.fulfill({ json: { items: found.slice(start, start + 50), total: q ? found.length : total } })
    }
    if (/\/participants\/\d+\/$/.test(path) && method === 'PATCH') {
      const id = Number(path.split('/').at(-2)), body = route.request().postDataJSON()
      state.patches.push({ id, body })
      if (state.patchFailure === 'permission') return route.fulfill({ status: 403, json: { error: 'Permission expired' } })
      if (state.patchFailure === 'reject') return route.fulfill({ status: 409, json: { error: 'Registration limits prevent restoration.' } })
      const row = state.rows.find(item => item.id === id)
      if (row) row.status = body.status
      if (state.patchFailure === 'uncertain') return route.abort('failed')
      if (state.patchFailure === 'refresh') { state.patchFailure = ''; state.statsFailure = true }
      return route.fulfill({ json: row })
    }
    if (path.endsWith('/logout/')) return route.fulfill({ json: { ok: true } })
    return route.fulfill({ status: 404, json: { error: `Unexpected ${method} ${path}` } })
  })
  if (process.env.NETWORK_ISOLATED_SCREENSHOTS === '1') await context.route(/https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com)\/.*/, route => route.abort())
  const page = await context.newPage()
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.clock.setFixedTime(new Date('2026-12-14T08:00:00Z'))
  await page.goto(`${base}control?view=participants`)
  if (scenario === 'expired-list') await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  else {
    await page.locator('.participants-directory').waitFor()
    await page.waitForFunction(() => document.querySelector('.participants-directory')?.getAttribute('aria-busy') === 'false')
  }
  return { context, page, state, width, language, theme }
}
async function close(run) { assert.deepEqual(pageErrors.splice(0), []); await run.context.close(); groups++ }
async function noOverflow(page) { assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `overflow at ${await page.evaluate(() => innerWidth)}px`) }
async function search(page, value) { await page.getByLabel('Search participants').fill(value); await page.getByRole('button', { name: 'Search', exact: true }).click(); await page.waitForFunction(() => document.querySelector('.participants-directory')?.getAttribute('aria-busy') === 'false') }

try {
  await mkdir(output, { recursive: true })

  // Desktop directory, mobile cards, theme and locale matrix, and focusable details dialog.
  let run = await setup()
  assert.equal(await run.page.locator('.participants-table tbody tr').count(), 50)
  assert.equal(await run.page.locator('.participants-pagination').count(), 2, 'pagination should be available above and below the list')
  assert.equal(await run.page.getByRole('navigation', { name: 'Pagination before participant list' }).count(), 1)
  assert.equal(await run.page.getByRole('navigation', { name: 'Pagination after participant list' }).count(), 1)
  await run.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  const positions = await run.page.evaluate(() => {
    const header = document.querySelector('.control-header').getBoundingClientRect()
    const sidebar = document.querySelector('.dashboard-sidebar').getBoundingClientRect()
    return { scrollY, headerTop: header.top, sidebarTop: sidebar.top, sidebarHeight: sidebar.height, viewportHeight: innerHeight, headerPosition: getComputedStyle(document.querySelector('.control-header')).position, sidebarPosition: getComputedStyle(document.querySelector('.dashboard-sidebar')).position }
  })
  assert.ok(positions.scrollY > 0)
  assert.equal(positions.headerTop, 0)
  assert.equal(positions.sidebarTop, 0)
  assert.equal(positions.sidebarHeight, positions.viewportHeight)
  assert.equal(positions.headerPosition, 'sticky')
  assert.equal(positions.sidebarPosition, 'fixed')
  await run.page.evaluate(() => window.scrollTo(0, 0))
  await run.page.screenshot({ path: `${output}/participants-desktop-viewport.png` })
  await run.page.getByRole('button', { name: 'View details' }).first().click()
  const detail = run.page.getByRole('dialog', { name: 'Amina Benali' })
  await detail.waitFor()
  assert.equal(await detail.getByRole('button', { name: 'Open in Reception' }).getAttribute('class'), 'participants-primary')
  await run.page.screenshot({ path: `${output}/participant-details-viewport.png` })
  assert.equal(await detail.getByText(code).count(), 1)
  assert.equal(await detail.getByText('participant1@example.test').count(), 1)
  assert.equal(await detail.locator('input').count(), 0)
  await run.page.keyboard.press('Escape')
  await detail.waitFor({ state: 'detached' })
  assert.equal(await run.page.evaluate(() => document.activeElement?.textContent?.includes('View details')), true)
  await run.page.locator('.participants-pagination').last().getByRole('button', { name: 'Next', exact: true }).click()
  await run.page.locator('.participants-table').getByText('Participant 51', { exact: true }).waitFor()
  assert.equal(await run.page.locator('.participants-table tbody tr').count(), 1)
  assert.equal(await run.page.locator('.participants-pagination').first().getByText('Page 2 of 2').count(), 1)
  await close(run)

  run = await setup({ width: 390, language: 'ar', theme: 'dark' })
  assert.equal(await run.page.locator('html').getAttribute('dir'), 'rtl')
  assert.equal(await run.page.locator('html').getAttribute('data-theme'), 'dark')
  assert.equal(await run.page.locator('.participants-mobile-list').isVisible(), true)
  assert.equal(await run.page.locator('.participants-pagination').count(), 2)
  await run.page.screenshot({ path: `${output}/participants-mobile-viewport.png` })
  for (const width of [320, 430, 768, 1024, 1280, 1440]) { await run.page.setViewportSize({ width, height: 900 }); await noOverflow(run.page) }
  await close(run)

  for (const language of ['en', 'fr', 'ar']) for (const theme of ['light', 'dark']) {
    run = await setup({ width: 390, language, theme })
    assert.equal(await run.page.locator('html').getAttribute('lang'), language)
    assert.equal(await run.page.locator('html').getAttribute('dir'), language === 'ar' ? 'rtl' : 'ltr')
    assert.equal(await run.page.locator('html').getAttribute('data-theme'), theme)
    await noOverflow(run.page); await close(run)
  }

  // Search by every supported searchable field and exact UUID; personal contacts stay out of the directory.
  run = await setup()
  for (const term of ['Amina Benali', 'participant1@example.test', 'Université Constantine 2', 'SCC', code]) {
    await search(run.page, term)
    assert.equal(await run.page.locator('.participants-table tbody tr').count(), 1, `expected one search result for ${term}`)
  }
  assert.equal(await run.page.locator('.participants-table').getByText('participant1@example.test').count(), 0)
  assert.equal(await run.page.locator('.participants-table').getByText('+213555000000').count(), 0)
  await close(run)

  run = await setup({ scenario: 'empty' })
  await run.page.getByRole('heading', { name: 'No registrations yet' }).waitFor()
  assert.equal(await run.page.locator('.participants-table tbody tr').count(), 0)
  await close(run)

  run = await setup({ scenario: 'list-error' })
  const requestsBeforeRetryCase = run.state.listRequests.length
  await search(run.page, 'Amina')
  await run.page.getByRole('alert').getByText('Participant service unavailable').waitFor()
  await run.page.getByRole('alert').getByRole('button', { name: 'Retry', exact: true }).click()
  await run.page.locator('.participants-table').getByText('Amina Benali', { exact: true }).waitFor()
  assert.equal(run.state.listRequests.length, requestsBeforeRetryCase + 2)
  await close(run)

  // Late older search cannot replace the latest query result.
  run = await setup()
  run.state.holdOld = true
  const oldSeen = new Promise(resolve => { run.state.markOldSeen = resolve })
  const oldRequest = run.page.getByLabel('Search participants').fill('slow old').then(() => run.page.getByRole('button', { name: 'Search', exact: true }).click())
  await oldSeen
  await run.page.getByLabel('Search participants').fill('SCC')
  const latestResponse = run.page.waitForResponse(response => response.url().includes('q=SCC'))
  await run.page.getByRole('button', { name: 'Search', exact: true }).click()
  await latestResponse
  await run.page.locator('.participants-table').getByText('Amina Benali', { exact: true }).waitFor()
  run.state.releaseOld?.()
  await oldRequest.catch(() => {})
  await run.page.waitForTimeout(30)
  assert.equal(await run.page.getByRole('row', { name: /Amina Benali/ }).count(), 1)
  await close(run)

  // When totals shrink beneath current page, directory clamps and reloads the last valid page.
  run = await setup()
  await run.page.locator('.participants-pagination').last().getByRole('button', { name: 'Next', exact: true }).click()
  await run.page.waitForFunction(() => document.querySelector('.participants-directory')?.getAttribute('aria-busy') === 'false')
  run.state.rows = run.state.rows.slice(0, 3)
  await run.page.getByRole('button', { name: 'Search', exact: true }).click()
  await run.page.waitForFunction(() => document.querySelector('.participants-directory')?.getAttribute('aria-busy') === 'false' && document.querySelector('.participants-pagination')?.textContent.includes('Page 1 of 1'))
  assert.equal(await run.page.locator('.participants-table tbody tr').count(), 3)
  await close(run)

  // Cancellation and restoration require native modal confirmation, preserve historical attendance, and serialize duplicate actions.
  run = await setup()
  await run.page.getByRole('button', { name: 'View details' }).first().click()
  let details = run.page.getByRole('dialog', { name: 'Amina Benali' })
  await details.getByRole('button', { name: 'Cancel registration', exact: true }).click()
  const confirmation = run.page.getByRole('dialog', { name: 'Cancel this registration?' })
  await confirmation.waitFor()
  assert.equal(await confirmation.getByRole('button', { name: 'Confirm cancellation' }).getAttribute('class'), 'participants-danger')
  await run.page.screenshot({ path: `${output}/cancellation-confirmation-viewport.png` })
  await confirmation.getByRole('button', { name: 'Confirm cancellation', exact: true }).dblclick()
  await run.page.getByRole('status').filter({ hasText: 'Historical attendance is preserved' }).waitFor()
  assert.equal(run.state.patches.length, 1)
  assert.equal(run.state.rows[0].checkins[0], '2026-12-13')
  assert.equal(await run.page.locator('.participants-table .participant-status-cancelled').count(), 1)
  await run.page.getByRole('button', { name: 'View details' }).first().click()
  details = run.page.getByRole('dialog', { name: 'Amina Benali' })
  await details.getByRole('button', { name: 'Restore registration', exact: true }).click()
  await run.page.getByRole('dialog', { name: 'Restore this registration?' }).getByRole('button', { name: 'Confirm restoration', exact: true }).click()
  await run.page.getByRole('status').filter({ hasText: 'Registration restored' }).waitFor()
  assert.equal(run.state.patches.length, 2)
  await close(run)

  // Server rejection does not retry; successful mutation with a later stats error remains successful.
  run = await setup({ scenario: 'cancelled' })
  run.state.patchFailure = 'reject'
  await run.page.getByRole('button', { name: 'View details' }).first().click()
  await run.page.getByRole('dialog', { name: 'Amina Benali' }).getByRole('button', { name: 'Restore registration' }).click()
  await run.page.getByRole('dialog', { name: 'Restore this registration?' }).getByRole('button', { name: 'Confirm restoration' }).click()
  await run.page.getByRole('alert').getByText('Registration limits prevent restoration.').waitFor()
  assert.equal(run.state.patches.length, 1)
  await close(run)

  run = await setup()
  run.state.patchFailure = 'permission'
  await run.page.getByRole('button', { name: 'View details' }).first().click()
  await run.page.getByRole('dialog', { name: 'Amina Benali' }).getByRole('button', { name: 'Cancel registration' }).click()
  await run.page.getByRole('dialog', { name: 'Cancel this registration?' }).getByRole('button', { name: 'Confirm cancellation' }).click()
  await run.page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  assert.equal(run.state.patches.length, 1)
  await close(run)

  run = await setup()
  run.state.patchFailure = 'refresh'
  await run.page.getByRole('button', { name: 'View details' }).first().click()
  await run.page.getByRole('dialog', { name: 'Amina Benali' }).getByRole('button', { name: 'Cancel registration' }).click()
  await run.page.getByRole('dialog', { name: 'Cancel this registration?' }).getByRole('button', { name: 'Confirm cancellation' }).click()
  await run.page.getByText('The registration change was saved, but dashboard data could not be refreshed. Retry refresh.').waitFor()
  assert.equal(await run.page.locator('.participants-table .participant-status-cancelled').count(), 1)
  assert.equal(run.state.patches.length, 1)
  await close(run)

  // An uncertain write is never replayed; an exact code lookup reconciles the server state.
  run = await setup()
  run.state.patchFailure = 'uncertain'
  await run.page.getByRole('button', { name: 'View details' }).first().click()
  await run.page.getByRole('dialog', { name: 'Amina Benali' }).getByRole('button', { name: 'Cancel registration' }).click()
  await run.page.getByRole('dialog', { name: 'Cancel this registration?' }).getByRole('button', { name: 'Confirm cancellation' }).click()
  await run.page.getByRole('alert').getByRole('button', { name: 'Check participant status' }).waitFor()
  await run.page.locator('.dashboard-sidebar').getByRole('button', { name: 'Overview', exact: true }).click()
  assert.equal(new URL(run.page.url()).searchParams.get('view'), 'participants', 'unresolved mutations must block dashboard navigation')
  await run.page.getByRole('alert').getByRole('button', { name: 'Check participant status' }).click()
  await run.page.getByText('The latest participant status has been checked.').waitFor()
  assert.equal(run.state.patches.length, 1)
  assert.equal(run.state.listRequests.at(-1).q, code)
  await close(run)

  // Cancelled status presentation, clean session recovery, and reception handoff without a check-in write.
  run = await setup({ scenario: 'cancelled' })
  assert.equal(await run.page.locator('.participants-table .participant-status-cancelled').count(), 50)
  await run.page.getByRole('button', { name: 'View details' }).first().click()
  await run.page.getByRole('dialog', { name: 'Amina Benali' }).getByRole('button', { name: 'Open in Reception' }).click()
  await run.page.locator('#reception-code').waitFor()
  assert.equal(await run.page.locator('#reception-code').inputValue(), code)
  const handoffLayout = await run.page.evaluate(() => {
    const input = document.querySelector('#reception-code'), rect = input.getBoundingClientRect(), header = document.querySelector('.control-header').getBoundingClientRect()
    return { top: rect.top, bottom: rect.bottom, headerBottom: header.bottom, height: innerHeight, focused: document.activeElement === input }
  })
  assert.ok(handoffLayout.top >= handoffLayout.headerBottom, `manual UUID input should clear the sticky header: ${JSON.stringify(handoffLayout)}`)
  assert.ok(handoffLayout.bottom <= handoffLayout.height, `manual UUID input should be in view: ${JSON.stringify(handoffLayout)}`)
  assert.equal(handoffLayout.focused, true)
  assert.equal(await run.page.getByRole('button', { name: 'Confirm attendance', exact: true }).count(), 0)
  assert.equal(run.state.posts.length, 0)
  await run.page.screenshot({ path: `${output}/reception-handoff-viewport.png` })
  await close(run)

  run = await setup({ scenario: 'expired-list' })
  await run.page.getByRole('button', { name: 'Sign in', exact: true }).waitFor()
  await run.page.getByRole('alert').getByRole('button', { name: 'Retry session' }).waitFor()
  await close(run)

  console.log(`Participants browser groups passed: ${groups}`)
} catch (error) {
  console.error(error)
  process.exitCode = 1
} finally { await browser.close() }
