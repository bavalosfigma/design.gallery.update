import { InvalidEdit, readDetails, readObject, readSticker } from '../profileForm'
import type { ProfileData, ProfileObject } from './profileTypes'

function imagePreview(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(new InvalidEdit('Could not preview this image.'))
    reader.readAsDataURL(file)
  })
}

// The preview holds an immutable draft in the component. No cookies, storage,
// uploads or Payload calls are needed, even when the form includes a new image.
async function editDraft(data: ProfileData, form: FormData): Promise<ProfileData> {
  const { person, objects } = data
  switch (form.get('action')) {
    case 'details':
      return { ...data, person: { ...person, ...readDetails(form) } }
    case 'sticker': {
      const { photo, photoTitle } = readSticker(form)
      const sticker = data.stickers.find(item => item.id === photo)
      if (!sticker) throw new InvalidEdit('Choose a sticker from the gallery.')
      return { ...data, person: { ...person, sticker, photoTitle } }
    }
    case 'object': {
      const { objectID, details, upload } = readObject(form)
      const current = objects.find(item => item.id === objectID)
      if (objectID && !current) throw new InvalidEdit('Choose an object on this profile.')
      const picture = upload
        ? { id: crypto.randomUUID(), alt: upload.alt, src: await imagePreview(upload.file) }
        : current?.picture
      if (!picture) throw new InvalidEdit('Choose an image for your object.')
      const item: ProfileObject = {
        id: current?.id ?? crypto.randomUUID(),
        code: current?.code ?? 'FD ' + crypto.randomUUID().slice(0, 8).toUpperCase(),
        ...details, picture,
      }
      return { ...data, objects: current ? objects.map(o => o === current ? item : o) : [...objects, item] }
    }
    default:
      throw new InvalidEdit('Choose an edit.')
  }
}

export async function saveProfile(data: ProfileData, form: FormData): Promise<ProfileData | null> {
  if (!data.writable) throw new InvalidEdit('You have view-only access.')
  if (data.preview) return editDraft(data, form)

  form.set('personID', data.person.id)
  const res = await fetch('/api/profile-editor', { method: 'POST', headers: { 'x-gallery-edit': '1' }, body: form })
  if (!res.headers.get('content-type')?.includes('application/json')) throw new Error()
  const result = await res.json()
  if (!res.ok || !result.saved) throw new InvalidEdit(result.error || 'Could not save. Please try again.')
  return null
}
