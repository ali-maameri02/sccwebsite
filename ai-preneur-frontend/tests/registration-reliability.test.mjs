import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

// Exercise the actual TypeScript modules with Node's test runner; no test dependency required.
async function sourceModule(name) {
  const source = readFileSync(new URL(`../src/${name}.ts`, import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
  return import(`data:text/javascript;base64,${Buffer.from(outputText + `\n// ${Math.random()}`).toString('base64')}`)
}
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const path = 'ai-preneur/registrations/'

async function mockedFetch(t, handler) {
  const original = globalThis.fetch
  t.after(() => { globalThis.fetch = original })
  globalThis.fetch = handler
  return sourceModule('api')
}

test('400 responses preserve field and non-field validation errors', async t => {
  const { api, ApiError } = await mockedFetch(t, async url => url === '/api/csrf/' ? json({ csrfToken: 'token' }) : json({ email: ['Enter a valid email address.'], activities: { 0: ['Invalid choice.'] }, non_field_errors: ['Review your choices.'] }, 400))
  await assert.rejects(api(path, 'POST', {}), error => {
    assert.ok(error instanceof ApiError)
    assert.equal(error.outcome, 'rejected')
    assert.equal(error.status, 400)
    assert.deepEqual(error.fieldErrors, { email: ['Enter a valid email address.'], activities: ['Invalid choice.'], non_field_errors: ['Review your choices.'] })
    return true
  })
})

test('registration POST never replays after CSRF rejection; manual retry refreshes token', async t => {
  let posts = 0, tokens = 0
  const { api } = await mockedFetch(t, async url => {
    if (url === '/api/csrf/') { tokens++; return json({ csrfToken: `token-${tokens}` }) }
    posts++
    return posts === 1 ? json({ error: 'CSRF verification failed.', code: 'csrf_failed' }, 403) : json({ code: 'pass', name: 'Test', status: 'confirmed' }, 201)
  })
  await assert.rejects(api(path, 'POST', {}), { outcome: 'rejected', status: 403 })
  assert.equal(posts, 1)
  assert.equal(tokens, 1)
  await api(path, 'POST', {})
  assert.equal(posts, 2)
  assert.equal(tokens, 2)
})

test('existing non-registration CSRF retry remains bounded to one replay', async t => {
  let posts = 0
  const { api } = await mockedFetch(t, async url => url === '/api/csrf/' ? json({ csrfToken: 'token' }) : (posts++, json({ code: 'csrf_failed' }, 403)))
  await assert.rejects(api('auth/login/', 'POST', {}), { status: 403 })
  assert.equal(posts, 2)
})

test('CSRF initialization failure is not-sent and sends no registration POST', async t => {
  const calls = []
  const { api } = await mockedFetch(t, async url => { calls.push(url); throw new TypeError('Offline') })
  await assert.rejects(api(path, 'POST', {}), { outcome: 'not-sent' })
  assert.deepEqual(calls, ['/api/csrf/'])
})

test('lost response is uncertain and is never retried', async t => {
  let posts = 0
  const { api } = await mockedFetch(t, async url => {
    if (url === '/api/csrf/') return json({ csrfToken: 'token' })
    posts++; throw new TypeError('Connection lost after send')
  })
  await assert.rejects(api(path, 'POST', {}), { outcome: 'uncertain' })
  assert.equal(posts, 1)
})

test('request timeout aborts the registration and clears its timer', async t => {
  let posts = 0, aborted = false
  const { api } = await mockedFetch(t, async (url, init) => {
    if (url === '/api/csrf/') return json({ csrfToken: 'token' })
    posts++
    return new Promise((_, reject) => init.signal.addEventListener('abort', () => { aborted = true; reject(new DOMException('Timed out', 'AbortError')) }, { once: true }))
  })
  await assert.rejects(api(path, 'POST', {}, { timeoutMs: 15 }), { outcome: 'uncertain' })
  assert.equal(posts, 1)
  assert.equal(aborted, true)
})

test('timeout covers response body, not just headers', async t => {
  const { api } = await mockedFetch(t, async (url, init) => {
    if (url === '/api/csrf/') return json({ csrfToken: 'token' })
    return { ok: true, status: 201, json: () => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('body timed out')), { once: true })) }
  })
  await assert.rejects(api(path, 'POST', {}, { timeoutMs: 15 }), { outcome: 'uncertain' })
})

test('malformed success and server failures are uncertain; capacity rejection is definite', async t => {
  let response
  const { api } = await mockedFetch(t, async url => url === '/api/csrf/' ? json({ csrfToken: 'token' }) : response)
  for (const status of [500, 502, 503, 408]) {
    response = json({ error: 'Unavailable' }, status)
    await assert.rejects(api(path, 'POST', {}), { outcome: 'uncertain', status })
  }
  response = new Response('<html>Proxy error</html>', { status: 201 })
  await assert.rejects(api(path, 'POST', {}), { outcome: 'uncertain', status: 201 })
  response = json({ error: 'The event has reached capacity.' }, 409)
  await assert.rejects(api(path, 'POST', {}), { outcome: 'rejected', status: 409 })
})

test('validator matches phone, field lengths, consent and conditional club requirements', async () => {
  const { validateRegistration, activities, profiles } = await sourceModule('registration')
  const values = { name: 'Test Participant', email: 'test@example.com', phone: '+213 555 000 000', organization: 'University', profile: profiles[0], consent: 'on' }
  assert.deepEqual(validateRegistration(values, [activities[0]]), {})
  assert.ok(validateRegistration({ ...values, phone: 'wrong' }, [activities[0]]).phone)
  assert.ok(validateRegistration({ ...values, phone: '123456' }, [activities[0]]).phone)
  assert.ok(validateRegistration({ ...values, phone: '1234567890123456' }, [activities[0]]).phone)
  assert.ok(validateRegistration({ ...values, email: 'x'.repeat(255) }, [activities[0]]).email)
  assert.ok(validateRegistration({ ...values, name: '  ' }, [activities[0]]).name)
  assert.ok(validateRegistration({ ...values, consent: '' }, [activities[0]]).consent)
  assert.ok(validateRegistration(values, []).activities)
  assert.ok(validateRegistration(values, [activities[3]]).club)
  assert.ok(validateRegistration({ ...values, profile: profiles[1] }, [activities[0]]).club)
  assert.ok(validateRegistration({ ...values, profile: profiles[2], club: 'Club' }, [activities[0]]).activities)
  assert.deepEqual(validateRegistration({ ...values, profile: profiles[2], club: 'Club' }, [activities[3]]), {})
})

test('synchronous submission lock blocks rapid duplicates and remains locked after uncertainty', async () => {
  const { RegistrationAttempt } = await sourceModule('registration')
  const attempt = new RegistrationAttempt()
  assert.equal(attempt.begin(), true)
  assert.equal(attempt.begin(), false)
  attempt.finish()
  assert.equal(attempt.begin(), true)
  attempt.finish(true)
  assert.equal(attempt.begin(), false)
  assert.equal(attempt.state, 'uncertain')
})

test('step validation keeps participation, personal details and consent separate', async () => {
  const { validateRegistration, registrationErrorsForStep, registrationStepForField, firstRegistrationErrorStep, activities, profiles } = await sourceModule('registration')
  const errors = validateRegistration({ profile: profiles[0] }, [])
  assert.deepEqual(Object.keys(registrationErrorsForStep(errors, 0)), ['activities'])
  assert.deepEqual(Object.keys(registrationErrorsForStep(errors, 1)), ['name', 'email', 'phone', 'organization'])
  assert.deepEqual(Object.keys(registrationErrorsForStep(errors, 2)), ['consent'])
  assert.equal(registrationStepForField('club'), 1)
  assert.equal(registrationStepForField('student_id'), 1)
  assert.equal(registrationStepForField('non_field_errors'), 2)
  assert.equal(firstRegistrationErrorStep({ email: ['Invalid'], profile: ['Invalid'] }), 0)
  assert.equal(firstRegistrationErrorStep({ email: ['Invalid'], consent: ['Required'] }), 1)
  assert.equal(firstRegistrationErrorStep({ non_field_errors: ['Review'] }), 2)
  assert.deepEqual(registrationErrorsForStep(validateRegistration({ profile: profiles[0] }, [activities[0]]), 0), {})
})

test('participant pass authorization fails closed for cancelled, unknown and malformed data', async () => {
  const { pathToFileURL } = await import('node:url')
  const { createRequire } = await import('node:module')
  const require = createRequire(import.meta.url)
  const source = readFileSync(new URL('../src/components/registration/passQRCode.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
  const module = await import(`data:text/javascript;base64,${Buffer.from(outputText.replace("from 'qrcode'", `from '${pathToFileURL(require.resolve('qrcode')).href}'`)).toString('base64')}`)
  const pass = { code: '12345678-ABCD-4234-8234-123456789ABC', name: 'Test Participant', status: 'confirmed' }
  assert.equal(module.canDisplayParticipantPass(pass), true)
  for (const candidate of [{ ...pass, status: 'cancelled' }, { ...pass, status: 'pending' }, { ...pass, code: '' }, { ...pass, code: 'not-a-uuid' }, { ...pass, name: ' ' }]) assert.equal(module.canDisplayParticipantPass(candidate), false)
  assert.deepEqual(module.passQROptions, { width: 672, margin: 4, errorCorrectionLevel: 'M', color: { dark: '#000000FF', light: '#FFFFFFFF' } })
  const image = await module.generatePassQR(pass.code)
  assert.ok(image.startsWith('data:image/png;base64,'))
  const png = Buffer.from(image.split(',')[1], 'base64')
  assert.equal(png.readUInt32BE(16), 672)
  assert.equal(png.readUInt32BE(20), 672)
})
