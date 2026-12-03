import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
async function source(name) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(`../src/components/reception/${name}.ts`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)
}
const data = await source('receptionData'), { ReceptionCameraController } = await source('cameraController')
const uuid = '12345678-1234-4234-8234-123456789abc'
const participant = { id: 1, code: uuid, name: 'Test Participant', organization: 'University', club: '', status: 'confirmed', checkins: [], email: 'private@example.test', phone: 'private' }
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }
const tick = () => new Promise(r => setTimeout(r, 5))
function camera(overrides = {}) {
  const state = { stopped: 0, disposed: 0, codes: [], statuses: [], constraints: [] }
  const stream = { getTracks: () => [{ stop: () => state.stopped++ }] }
  const video = { readyState: 2, videoWidth: 640, srcObject: null, play: async () => {} }
  const ports = { secure: () => true, getMedia: async c => { state.constraints.push(c); return stream }, list: async () => [], decoder: async () => ({ decode: async () => { throw 'No QR code found' }, dispose: () => state.disposed++ }), ...overrides }
  return { state, stream, controller: new ReceptionCameraController(video, code => state.codes.push(code), (...args) => state.statuses.push(args), ports) }
}
test('Africa/Algiers day and inclusive event boundaries', () => {
  assert.equal(data.algiersDate(new Date('2026-12-12T23:30:00Z')), '2026-12-13')
  const event = { starts_on: '2026-12-13', ends_on: '2026-12-16' }
  for (const day of ['', '2026-12-12', '2026-12-17']) assert.equal(data.isEventDay(day, event), false)
  for (const day of ['2026-12-13', '2026-12-16']) assert.equal(data.isEventDay(day, event), true)
})
test('strict QR payload validation rejects links and surrounding whitespace', () => {
  assert.ok(data.isRegistrationUUID(uuid)); assert.ok(data.isRegistrationUUID(uuid.toUpperCase()))
  for (const value of ['https://example.test/' + uuid, ` ${uuid}`, uuid + '\n', 'invalid']) assert.equal(data.isRegistrationUUID(value), false)
})
test('exact UUID pagination discards unrelated substring hits and private fields', async () => {
  const pages = []
  const result = await data.findReceptionParticipant(uuid, async page => { pages.push(page); return page === 1 ? { items: [{ ...participant, code: '00000000-0000-4000-8000-000000000000' }], total: 2 } : { items: [participant], total: 2 } })
  assert.deepEqual(pages, [1, 2]); assert.equal(result.code, uuid); assert.equal(result.email, undefined); assert.equal(result.phone, undefined)
})
test('unknown and cancelled registrations remain distinguishable', async () => {
  assert.equal(await data.findReceptionParticipant(uuid, async () => ({ items: [], total: 0 })), undefined)
  assert.equal((await data.findReceptionParticipant(uuid, async () => ({ items: [{ ...participant, status: 'cancelled' }], total: 1 }))).status, 'cancelled')
})
test('stale reads and incomplete pagination cannot produce a preview', async () => {
  let valid = true
  await assert.rejects(data.findReceptionParticipant(uuid, async () => { valid = false; return { items: [participant], total: 1 } }, () => valid), data.LookupInterrupted)
  await assert.rejects(data.findReceptionParticipant(uuid, async () => ({ items: [], total: 1 })), /incomplete/)
  const fence = new data.ReceptionFence(), first = fence.next(); fence.next(); assert.equal(fence.current(first), false)
})
test('synchronous mutation lock rejects duplicates', () => { const lock = new data.ReceptionLock(); assert.equal(lock.acquire(), true); assert.equal(lock.acquire(), false); lock.release(); assert.equal(lock.acquire(), true) })
test('late camera permission response releases tracks after stop', async () => {
  const pending = deferred(), c = camera({ getMedia: () => pending.promise }); const start = c.controller.start(); c.controller.stop(); pending.resolve(c.stream); await start; assert.equal(c.state.stopped, 1); assert.deepEqual(c.state.codes, [])
})
test('late decoder is disposed after cancellation', async () => {
  const pending = deferred(), c = camera({ decoder: () => pending.promise }); const start = c.controller.start(); await tick(); c.controller.stop(); pending.resolve({ decode: async () => uuid, dispose: () => c.state.disposed++ }); await start; assert.equal(c.state.disposed, 1); assert.equal(c.state.stopped, 1); assert.deepEqual(c.state.codes, [])
})
test('a decoded frame stops scanning and emits exactly once', async () => {
  const c = camera({ decoder: async () => ({ decode: async () => uuid, dispose: () => c.state.disposed++ }) }); await c.controller.start(); await tick(); assert.deepEqual(c.state.codes, [uuid]); assert.equal(c.state.stopped, 1); assert.equal(c.state.disposed, 1)
  assert.equal(c.state.constraints[0].video.facingMode.ideal, 'environment')
})
test('decode resolving after stop never emits a stale QR', async () => {
  const pending = deferred(), c = camera({ decoder: async () => ({ decode: () => pending.promise, dispose: () => {} }) }); await c.controller.start(); c.controller.stop(); pending.resolve(uuid); await tick(); assert.deepEqual(c.state.codes, [])
})
test('permission timeout also releases a late stream', async () => {
  const pending = deferred(), c = camera({ getMedia: () => pending.promise, permissionTimeout: 1 }); const start = c.controller.start(); await tick(); pending.resolve(c.stream); await start; assert.equal(c.state.stopped, 1); assert.equal(c.state.statuses.at(-1)[0], 'error')
})
test('insecure context and denied permission preserve manual fallback', async () => {
  const insecure = camera({ secure: () => false }); await insecure.controller.start(); assert.equal(insecure.state.constraints.length, 0); assert.match(insecure.state.statuses.at(-1)[1], /HTTPS/)
  const denied = camera({ getMedia: async () => { throw new DOMException('Denied', 'NotAllowedError') } }); await denied.controller.start(); assert.match(denied.state.statuses.at(-1)[1], /permission denied/)
})
test('camera switching and unmount cleanup release every owned resource', async () => {
  const c = camera(); await c.controller.start(); await c.controller.start('rear-2'); assert.equal(c.state.constraints[1].video.deviceId.exact, 'rear-2'); c.controller.stop(false); assert.equal(c.state.stopped, 2); assert.equal(c.state.disposed, 2)
})
