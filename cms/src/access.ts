import { createHash } from 'node:crypto'
import type { CollectionConfig, Payload, PayloadRequest } from 'payload'
import type { User } from './payload-types'

// Profiles are public gallery data. Bind the authenticated work email to the
// immutable Payload ID separately, never by a name, handle or client cookie.
export const GalleryAccess: CollectionConfig = {
  slug: 'gallery-access',
  versions: false,
  admin: { hidden: true },
  access: { read: () => false, update: () => false, delete: () => false, create: () => false },
  fields: [
    { name: 'identity', type: 'text', required: true, unique: true },
    { name: 'personID', type: 'text' },
    { name: 'administrator', type: 'checkbox', defaultValue: false },
  ],
}

export function identityKey(email: string) {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex')
}

export type Editor = { admin: boolean, personID: string | null, writable: boolean }

export async function resolveEditor(payload: Payload, user: User | null | undefined): Promise<Editor | null> {
  if (user?.collection !== 'users' || !user.email?.trim()) return null
  const result = await payload.find({
    collection: 'gallery-access',
    where: { identity: { equals: identityKey(user.email) } },
    depth: 0, limit: 2, overrideAccess: true,
  })
  if (result.docs.length !== 1) return null
  const { administrator, personID } = result.docs[0]
  // Preserve Figma's viewer restriction even for the scoped Local API writes.
  const writable = user.makePermission == null || user.makePermission === 'edit'
  return { admin: administrator === true, personID: personID || null, writable }
}

// Payload evaluates permissions for all collections in one request.
const requestRoles = new WeakMap<PayloadRequest, Promise<Editor | null>>()
export function editorFor(req: PayloadRequest) {
  if (!req.user) return Promise.resolve(null)
  let role = requestRoles.get(req)
  if (!role) {
    role = resolveEditor(req.payload, req.user)
    requestRoles.set(req, role)
  }
  return role
}
export async function adminOnly({ req }: { req: PayloadRequest }) {
  return (await editorFor(req))?.admin === true
}
export async function adminWrite({ req }: { req: PayloadRequest }) {
  const editor = await editorFor(req)
  return Boolean(editor?.admin && editor.writable)
}
export const manageGallery = {
  read: adminOnly, create: adminWrite, update: adminWrite, delete: adminWrite,
}

export function targetPerson(editor: Editor | null, requested?: string | null) {
  if (!editor || (requested && !editor.admin && requested !== editor.personID)) return null
  return requested || editor.personID
}
