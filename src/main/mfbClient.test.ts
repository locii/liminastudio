import { createServer, request as httpRequest } from 'http'
import type { IncomingMessage, RequestOptions, Server, ServerResponse } from 'http'
import type { AddressInfo } from 'net'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { mfbRequest, mfbTrack } from './mfbClient'

vi.mock('electron', () => ({ app: { getPath: () => '/nowhere' }, safeStorage: {} }))
// Send the real requests to a local server instead of the live service.
vi.mock('https', () => ({
  request: (url: string, opts: RequestOptions, cb: (res: IncomingMessage) => void) =>
    httpRequest(url.replace('https://musicforbreathwork.com', origin), opts, cb),
}))

let origin = ''
let server: Server
let seen: { method?: string; url?: string; auth?: string; body: string }[] = []
let replies: ((res: ServerResponse) => void)[] = []
const reply = (status: number, body: string, headers = {}) => (res: ServerResponse): void => { res.writeHead(status, headers).end(body) }

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = ''
    req.on('data', (c) => { body += c })
    req.on('end', () => {
      seen.push({ method: req.method, url: req.url, auth: req.headers.authorization, body })
      replies.shift()?.(res)
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => { server.close() })
beforeEach(() => { seen = []; replies = [] })

describe('mfbRequest', () => {
  it('sends the token and body, and keeps the query string', async () => {
    replies = [reply(200, '{"ok":true}'), reply(200, '')]
    expect(await mfbRequest('GET', '/tracks/search?q=a%20b&limit=8', { token: 't' })).toEqual({ ok: true })
    expect(await mfbRequest('POST', '/library/sync', { token: 't', body: { track_ids: [1] } })).toEqual({})
    expect(seen[0]).toEqual({ method: 'GET', url: '/api/tracks/search?q=a%20b&limit=8', auth: 'Bearer t', body: '' })
    expect(seen[1]).toMatchObject({ method: 'POST', body: '{"track_ids":[1]}' })
  })
  it('waits as asked after a 429 and tries once more', async () => {
    replies = [reply(429, '', { 'Retry-After': '1' }), reply(200, '{"id":1}')]
    const started = Date.now()
    expect(await mfbRequest('GET', '/tracks/1', { token: 't' })).toEqual({ id: 1 })
    expect(Date.now() - started).toBeGreaterThan(950)
    replies = [reply(429, ''), reply(429, '')]
    await expect(mfbRequest('GET', '/tracks/1', { token: 't', retryWaitMs: 5 })).rejects.toMatchObject({ status: 429 })
  })
  it('tells an expired sign-in from a failed one', async () => {
    replies = [reply(401, '{"message":"Unauthenticated."}'), reply(401, '{"message":"Wrong password."}'), reply(403, '<html>')]
    await expect(mfbRequest('GET', '/tracks', { token: 'old' })).rejects.toThrow(/^NOT_AUTHENTICATED$/)
    await expect(mfbRequest('POST', '/auth/login', { body: {} })).rejects.toThrow(/^Wrong password\.$/)
    await expect(mfbRequest('POST', '/auth/login', { body: {} })).rejects.toThrow(/^HTTP 403$/)
  })
  it('says when a track needs Pro, but not for other failures', async () => {
    replies = [reply(403, '{"message":"The full track library is part of Music for Breathwork Pro."}'), reply(404, ''), reply(200, '{"id":5}')]
    await expect(mfbTrack(5, 't')).rejects.toThrow(/^PRO_REQUIRED$/)
    await expect(mfbTrack(5, 't')).rejects.toThrow(/^HTTP 404/)
    expect(await mfbTrack(5, 't')).toEqual({ id: 5 })
  })
})
