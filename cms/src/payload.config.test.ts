import assert from 'node:assert/strict'
import test from 'node:test'
import { initI18n } from '@payloadcms/translations'
import { createClientConfig, type PayloadRequest } from 'payload'

test('signed-in admin config can reach the browser while upload authorization stays on the server', async () => {
  // Build the real plugin config without a linked project or network access.
  Object.assign(process.env, {
    FIGMA_CONTENT_API_CONTENT_SYSTEM_ID: 'test-system',
    FIGMA_CONTENT_API_URL: 'https://content.example.invalid',
    FIGMA_CONTENT_API_ACCESS_KEY: 'test',
    FIGMA_EID: 'test-environment',
    FIGMA_OAUTH_CLIENT_ID: 'test',
    FIGMA_OAUTH_CLIENT_SECRET: 'test',
    PAYLOAD_SECRET: 'test',
    FIGMA_EXTRACT_SCHEDULES: 'false',
  })
  const config = await (await import('./payload.config')).default
  const i18n = await initI18n({ config: config.i18n, context: 'client', language: 'en' })
  const client = createClientConfig({ config, i18n, importMap: {}, user: true })
  // JSON.stringify silently omits functions. React rejects them on render.
  assert.doesNotThrow(() => structuredClone(client))

  const media = config.collections.find(collection => collection.slug === 'media')
  const generate = media?.upload && media.upload.uploadInstructions?.generate
  assert(generate)
  const req = {
    user: { collection: 'users', email: 'designer@example.invalid', makePermission: 'edit' },
    payload: { find: async () => ({ docs: [{ personID: 'mine', administrator: false }] }) },
  } as unknown as PayloadRequest
  await assert.rejects(async () => generate({
    req, collectionSlug: 'media', filename: 'image.png', filesize: 123, mimeType: 'image/png',
  }), { status: 403 })
})
