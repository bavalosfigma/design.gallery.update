import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

// An unlinked deploy would silently create a new project.
const link = parseEnv(readFileSync('.env', 'utf8'))
assert(link.FIGMA_PROJECT_ID && link.FIGMA_ENVIRONMENT_NAME, 'Link the gallery to Figma Cloud first.')
assert.equal(link.FIGMA_INFRA_ENV, 'staging', 'Expected Figma Cloud staging.')
for (const key of ['FIGMA_PROJECT_ID', 'FIGMA_ENVIRONMENT_NAME', 'FIGMA_INFRA_ENV']) {
  if (process.env[key]) assert.equal(process.env[key] === link[key], true, key + ' differs from the linked gallery.')
}
for (const file of ['.next/BUILD_ID', '.next/standalone/server.js', '.next/static/payload-schedules.json']) {
  assert(readFileSync(file).length > 0, 'Incomplete Next.js build.')
}
assert(readFileSync('public/index.html').equals(readFileSync('.next/server/app/index.body')),
  'The static gallery changed. Rebuild before deployment.')
