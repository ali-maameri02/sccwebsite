import { writeFileSync } from 'node:fs'

const configuredOrigin = process.env.SCC_API_ORIGIN?.trim()
let api
try {
  api = new URL(configuredOrigin)
} catch {
  throw new Error('Set SCC_API_ORIGIN to the HTTPS origin of the Render API.')
}
if (api.protocol !== 'https:' || api.username || api.password || api.pathname !== '/' || api.search || api.hash) {
  throw new Error('SCC_API_ORIGIN must be an HTTPS origin without a path, credentials, query, or fragment.')
}

writeFileSync('dist/_redirects', `/api/*  ${api.origin}/api/:splat  200!\n/*  /index.html  200\n`)
