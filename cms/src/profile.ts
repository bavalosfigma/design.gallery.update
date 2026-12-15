import { randomUUID } from 'node:crypto'
import type { Payload, PayloadRequest, Where } from 'payload'
import originalTeam from '../../content/team.json'
import { editorFor, targetPerson, type Editor } from './access'
import { categories, type Category, type ProfileData } from './admin/profileTypes'
import { readAllPages } from './gallery'
import type { Media } from './payload-types'

const stickerPaths = new Set(originalTeam.map(item => item.image))
const privateHeaders = { 'Cache-Control': 'private, no-store' }

function picture(doc: Media | string) {
  if (typeof doc === 'string' || !doc.filename) throw new Error('Missing image')
  return { id: doc.id, src: '/api/media/file/' + encodeURIComponent(doc.filename) + '?w=800&q=85', alt: doc.alt }
}

async function cutouts(payload: Payload) {
  const rows = await readAllPages(page => payload.find({
    collection: 'media', depth: 0, overrideAccess: true, showHiddenFields: true,
    where: { sourcePath: { like: 'team_photos/' } }, limit: 100, page, sort: 'filename',
  }))
  return rows.filter(row => row.sourcePath && stickerPaths.has(row.sourcePath))
}

// Only this projection is serialized to the client. Identity records and the rest
// of the media library are never part of the designer workspace.
export async function profileData(payload: Payload, editor: Editor, requested?: string): Promise<ProfileData | null> {
  const id = targetPerson(editor, requested)
  if (!id) return null
  const p = await payload.findByID({ collection: 'people', id, depth: 1, overrideAccess: true, disableErrors: true })
  if (!p) return null
  const [stickers, works] = await Promise.all([
    cutouts(payload),
    readAllPages(page => payload.find({
      collection: 'works', where: { by: { equals: id } }, depth: 1,
      sort: ['position', 'id'], page, limit: 100, overrideAccess: true,
    })),
  ])
  return {
    admin: editor.admin, own: editor.personID === id, writable: editor.writable,
    person: {
      id: p.id, name: p.name, slug: p.slug || '', role: p.role || '', team: p.teamName || '',
      livesIn: p.livesIn || '', listening: p.listening || '', favoriteMovie: p.favoriteMovie || '',
      photoTitle: p.photoTitle, sticker: picture(p.photo),
    },
    stickers: stickers.map(picture),
    objects: works.map(w => ({
      id: w.id, title: w.title, description: w.description || '', code: w.code,
      folder: w.folder, picture: picture(w.image),
    })),
  }
}

class InvalidEdit extends Error {}
function field(form: FormData, key: string, limit = 120, required = false) {
  const value = form.get(key) ?? ''
  if (typeof value !== 'string' || value.length > limit || (required && !value.trim())) {
    throw new InvalidEdit('Check the highlighted fields and try again.')
  }
  return value.trim()
}

const allowed = {
  details: ['livesIn', 'listening', 'favoriteMovie'],
  sticker: ['stickerID', 'photoTitle'],
  object: ['objectID', 'title', 'description', 'folder', 'picture', 'alt'],
}
function problem(message: string, status = 400) {
  return Response.json({ error: message }, { status, headers: privateHeaders })
}
const denied = () => problem('You can only edit your own gallery.', 403)

const types = new Map([['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'], ['image/gif', 'gif'], ['image/avif', 'avif']])

async function saveObject(req: PayloadRequest, personID: string, form: FormData) {
  const { payload } = req
  const objectID = field(form, 'objectID')
  const title = field(form, 'title', 160, true)
  const description = field(form, 'description', 1500)
  const folder = field(form, 'folder') as Category
  if (!Object.hasOwn(categories, folder)) return problem('Choose a category.')
  const where: Where = { and: [{ id: { equals: objectID } }, { by: { equals: personID } }] }
  if (objectID) {
    const result = await payload.count({ collection: 'works', where, overrideAccess: true, req })
    if (result.totalDocs !== 1) return denied()
  }
  const file = form.get('picture')
  let image: string | undefined
  if (file && typeof file !== 'string' && file.size) {
    const ext = types.get(file.type)
    if (!ext || file.size > 4 * 1024 * 1024) return problem('Choose a JPG, PNG, WebP, GIF or AVIF up to 4 MB.')
    // Always create a new asset. Replacing an image must not alter another person's work.
    const media = await payload.create({
      collection: 'media', req, depth: 0, overrideAccess: true,
      data: { alt: field(form, 'alt', 220) || title },
      file: { data: Buffer.from(await file.arrayBuffer()), name: randomUUID() + '.' + ext, mimetype: file.type, size: file.size },
    })
    image = media.id
  }
  const details = { title, description, folder }
  if (objectID) {
    const result = await payload.update({
      collection: 'works', where, req, depth: 0, overrideAccess: true,
      data: { ...details, ...(image ? { image } : {}) },
    })
    if (result.errors.length || result.docs.length !== 1) return problem('This object changed. Reload before saving.', 409)
  } else {
    if (!image) return problem('Choose an image for your object.')
    await payload.create({
      collection: 'works', req, depth: 0, overrideAccess: true,
      data: { ...details, image, by: personID, position: 1000, workKey: 'work-' + randomUUID(), code: 'FD ' + randomUUID().slice(0, 8).toUpperCase() },
    })
  }
}

// Designer writes use an explicit field list. Native Payload CRUD stays admin-only.
export async function editProfile(req: PayloadRequest) {
  if (!req.user) return problem('Please sign in again.', 401)
  if (req.headers.get('x-gallery-edit') !== '1' ||
    (req.headers.has('sec-fetch-site') && req.headers.get('sec-fetch-site') !== 'same-origin')) return denied()
  const editor = await editorFor(req)
  if (!editor?.writable || !req.formData) return denied()
  try {
    const form = await req.formData()
    const personID = targetPerson(editor, field(form, 'personID', 120, true))
    if (!personID) return denied()
    const action = field(form, 'action') as keyof typeof allowed
    if (!Object.hasOwn(allowed, action)) return problem('Choose an edit.')
    for (const key of form.keys()) {
      if (!['action', 'personID', ...allowed[action]].includes(key) || form.getAll(key).length !== 1) return denied()
    }
    const { payload } = req
    const person = await payload.findByID({
      collection: 'people', id: personID, depth: 0, disableErrors: true, overrideAccess: true, req,
    })
    if (!person) return denied()
    if (action === 'object') {
      const failure = await saveObject(req, personID, form)
      if (failure) return failure
    } else {
      const options = { collection: 'people' as const, id: personID, depth: 0, req, overrideAccess: true }
      if (action === 'details') {
        await payload.update({ ...options, data: {
          listening: field(form, 'listening'), favoriteMovie: field(form, 'favoriteMovie'), livesIn: field(form, 'livesIn'),
        } })
      } else {
        const photo = field(form, 'stickerID', 120, true)
        if (!(await cutouts(payload)).some(sticker => sticker.id === photo)) return denied()
        await payload.update({ ...options, data: { photo, photoTitle: field(form, 'photoTitle', 120, true) } })
      }
    }
    return Response.json({ saved: true }, { headers: privateHeaders })
  } catch (err) {
    if (err instanceof InvalidEdit) return problem(err.message)
    req.payload.logger.error({ msg: 'Could not save gallery edit', err })
    return problem('Could not save your changes. Please try again.', 500)
  }
}
