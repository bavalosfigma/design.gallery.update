import { categories, type Category } from './admin/profileTypes'

// The editor and the in-memory preview validate and normalize the same inputs.
export class InvalidEdit extends Error {}

export function field(form: FormData, key: string, limit = 120, required = false) {
  const value = form.get(key) ?? ''
  if (typeof value !== 'string' || value.length > limit || (required && !value.trim())) {
    throw new InvalidEdit('Check the highlighted fields and try again.')
  }
  return value.trim()
}

export function readDetails(form: FormData) {
  return {
    listening: field(form, 'listening'), favoriteMovie: field(form, 'favoriteMovie'), livesIn: field(form, 'livesIn'),
  }
}

export function readSticker(form: FormData) {
  return { photo: field(form, 'stickerID', 120, true), photoTitle: field(form, 'photoTitle', 120, true) }
}

const types = new Map([['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'], ['image/gif', 'gif'], ['image/avif', 'avif']])

export function readObject(form: FormData) {
  const objectID = field(form, 'objectID')
  const title = field(form, 'title', 160, true)
  const description = field(form, 'description', 1500)
  const folder = field(form, 'folder') as Category
  if (!Object.hasOwn(categories, folder)) throw new InvalidEdit('Choose a category.')
  const file = form.get('picture')
  const details = { title, description, folder }
  if (file && typeof file !== 'string' && file.size) {
    const ext = types.get(file.type)
    if (!ext || file.size > 4 * 1024 * 1024) throw new InvalidEdit('Choose a JPG, PNG, WebP, GIF or AVIF up to 4 MB.')
    return { objectID, details, upload: { file, ext, alt: field(form, 'alt', 220) || title } }
  }
  if (!objectID) throw new InvalidEdit('Choose an image for your object.')
  return { objectID, details }
}
