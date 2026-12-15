import { cache } from 'react'
import { headers } from 'next/headers'
import { getPayload } from 'payload'
import config from '@payload-config'
import { resolveEditor } from '../../../access'
import { importMap } from './importMap.js'

// The document, metadata and route must agree about the session. Only Payload
// decides whether a credential is valid. Public visits need no database lookup.
export const session = cache(async () => {
  const requestHeaders = await headers()
  const embedded = requestHeaders.get('sec-fetch-dest') === 'iframe'
  // The outer Okta gate can set unrelated cookies before the first app visit.
  const hasPayloadCookie = /(?:^|;\s*)payload-[^=;]+=/i.test(requestHeaders.get('cookie') ?? '')
  if (!hasPayloadCookie && !requestHeaders.has('authorization')) {
    return { user: null, editor: null, embedded }
  }
  const payload = await getPayload({ config, importMap })
  const { user } = await payload.auth({ headers: requestHeaders })
  return { payload, user, editor: await resolveEditor(payload, user), embedded }
})
