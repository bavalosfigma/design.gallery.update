import assert from 'node:assert/strict'
import test from 'node:test'
import { isDeepStrictEqual } from 'node:util'
import type { PayloadRequest } from 'payload'
import team from '../../content/team.json'
import { editProfile, profileData } from './profile'
import { saveProfile } from './admin/saveProfile'

const owner = { personID: 'mine', admin: false, writable: true }
const sticker = { id: 'cutout', filename: 'cutout.png', alt: 'Portrait', sourcePath: team[0].image }
const work = { id: 'object-a', title: 'Original', folder: 'images_work', image: sticker }
const ownWork = { and: [{ id: { equals: work.id } }, { by: { equals: owner.personID } }] }

function fixture() {
  const updates: unknown[] = []
  const creates: unknown[] = []
  const payload = {
    async find({ collection, where }: { collection: string, where: unknown }) {
      if (collection === 'gallery-access') return { docs: [{ personID: owner.personID }] }
      if (collection === 'media') return { docs: [sticker, { id: 'private', sourcePath: 'team_photos/unlisted.png' }] }
      assert.equal(collection, 'works')
      assert.deepEqual(where, { by: { equals: owner.personID } })
      return { docs: [work] }
    },
    async findByID({ id }: { id: string }) {
      return { id, name: 'Test Designer', photo: sticker, role: 'Designer', teamName: 'Studio' }
    },
    async count({ where }: { where: unknown }) {
      return { totalDocs: isDeepStrictEqual(where, ownWork) ? 1 : 0 }
    },
    async create({ collection, data, file }: { collection: string, data: unknown, file?: unknown }) {
      creates.push({ collection, data, file })
      return { id: collection === 'media' ? 'new-image' : 'new-object' }
    },
    async update({ collection, id, where, data }: { collection: string, id?: string, where?: unknown, data: unknown }) {
      updates.push({ collection, target: id ?? where, data })
      return { docs: [work], errors: [] }
    },
    logger: { error({ err }: { err: unknown }) { throw err } },
  }
  function request(fields: Record<string, string | File>, session: 'edit' | 'view' | null = 'edit') {
    const form = new FormData()
    for (const [key, value] of Object.entries({ personID: owner.personID, ...fields })) form.set(key, value)
    return {
      payload, headers: new Headers({ 'x-gallery-edit': '1', 'sec-fetch-site': 'same-origin' }),
      user: session && { collection: 'users', email: 'test@example.invalid', makePermission: session },
      formData: async () => form,
    } as unknown as PayloadRequest
  }
  return { updates, creates, request }
}

test('the designer sees their own objects and approved cutouts, and saves profile details', async () => {
  const { request, updates } = fixture()
  const details = { livesIn: 'Town', listening: 'Disco', favoriteMovie: 'Film' }
  const req = request({ action: 'details', ...details })
  const data = await profileData(req.payload, owner)
  assert.equal(data?.own, true)
  assert.deepEqual(data?.objects.map(item => item.id), [work.id])
  assert.deepEqual(data?.stickers.map(item => item.id), [sticker.id])
  assert.equal(await profileData(req.payload, owner, 'someone-else'), null)
  const res = await editProfile(req)
  assert.equal(res.status, 200)
  assert.deepEqual(updates, [{ collection: 'people', target: owner.personID, data: details }])
})

test('admin previews match the designer view without changing the admin session', async () => {
  const { payload } = fixture().request({})
  const designer = await profileData(payload, owner)
  assert(designer)
  for (const personID of ['another-profile', null]) {
    for (const writable of [true, false]) {
      const admin = { admin: true, personID, writable }
      for (const preview of ['people', 'profile'] as const) {
        const data = await profileData(payload, admin, owner.personID, preview)
        assert.deepEqual(data, { ...designer, admin: false, own: true, writable, preview })
        assert.deepEqual(admin, { admin: true, personID, writable })
      }
      const normal = await profileData(payload, admin, owner.personID)
      assert.partialDeepStrictEqual(normal, { admin: true, own: false, writable })
      assert.equal(normal?.preview, undefined)
    }
  }
})

test('designers cannot request preview data or submit a preview flag', async () => {
  const { request, updates } = fixture()
  const unreadable = new Proxy(request({}).payload, { get: () => assert.fail('Unexpected Payload read') })
  for (const preview of ['people', 'profile'] as const) {
    assert.equal(await profileData(unreadable, owner, owner.personID, preview), null)
    const res = await editProfile(request({ action: 'details', listening: 'Disco', preview }))
    assert.equal(res.status, 403)
  }
  assert.deepEqual(updates, [])
})

test('preview changes are local drafts, while a live edit posts only as the signed-in user', async t => {
  const { payload } = fixture().request({})
  const live = await profileData(payload, owner)
  assert(live)
  const initial = { ...live, preview: 'people' as const }
  const original = structuredClone(initial)
  const submit = t.mock.method(globalThis, 'fetch', async () => Response.json({ saved: true }))
  function form(action: string, fields: Record<string, string>) {
    const result = new FormData()
    for (const [key, value] of Object.entries({ action, ...fields })) result.set(key, value)
    return result
  }
  const details = form('details', { livesIn: '  Taipei ', role: 'Changed', teamName: 'Changed' })
  const first = await saveProfile(initial, details)
  assert(first)
  assert.equal(first.person.livesIn, 'Taipei')
  assert.equal(first.person.role, live.person.role)
  assert.equal(first.person.team, live.person.team)
  const second = await saveProfile(first, form('sticker', { stickerID: sticker.id, photoTitle: 'A pose' }))
  assert(second)
  assert.equal(second.person.photoTitle, 'A pose')
  const third = await saveProfile(second, form('object', { objectID: work.id, folder: 'images_play', title: 'A toy' }))
  assert(third)
  assert.equal(third.objects[0].title, 'A toy')
  assert.equal(third.person.livesIn, 'Taipei')
  assert.equal(third.preview, 'people')
  assert.deepEqual(initial, original)
  await assert.rejects(saveProfile(initial, form('object', { folder: 'images_work', title: 'No file' })), /image/)
  await assert.rejects(saveProfile({ ...initial, writable: false }, details), /view-only/)
  assert.equal(submit.mock.callCount(), 0)

  const realForm = form('details', { livesIn: 'Taipei' })
  assert.equal(await saveProfile(live, realForm), null)
  assert.equal(submit.mock.callCount(), 1)
  assert.equal(submit.mock.calls[0].arguments[0], '/api/profile-editor')
  assert.equal(realForm.get('personID'), owner.personID)
})

test('edits require a writable session, ownership and allowed fields', async () => {
  const { request, updates } = fixture()
  const fields = { action: 'details', listening: 'Disco' }
  assert.equal((await editProfile(request(fields, null))).status, 401)
  assert.equal((await editProfile(request(fields, 'view'))).status, 403)
  for (const key of ['title', 'role', 'teamName', 'team', 'personID']) {
    assert.equal((await editProfile(request({ ...fields, [key]: 'someone-else' }))).status, 403)
  }
  assert.deepEqual(updates, [])
})

test('only a catalog cutout may be chosen as a sticker', async () => {
  const { request, updates } = fixture()
  const fields = { action: 'sticker', photoTitle: 'New portrait' }
  assert.equal((await editProfile(request({ ...fields, stickerID: 'private' }))).status, 403)
  assert.equal((await editProfile(request({ ...fields, stickerID: sticker.id }))).status, 200)
  assert.deepEqual(updates, [{ collection: 'people', target: owner.personID, data: { photo: sticker.id, photoTitle: fields.photoTitle } }])
})

test('object edits check ownership and repeat the constraint on the write', async () => {
  const { request, updates } = fixture()
  const data = { title: 'Updated', description: 'A study', folder: 'images_play' }
  const fields = { action: 'object', ...data }
  assert.equal((await editProfile(request({ ...fields, objectID: 'foreign' }))).status, 403)
  assert.equal((await editProfile(request({ ...fields, objectID: work.id }))).status, 200)
  assert.deepEqual(updates, [{ collection: 'works', target: ownWork, data }])
})

test('a new object links a fresh image to the signed-in designer only', async () => {
  const { request, creates, updates } = fixture()
  const bytes = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64')
  const picture = new File([bytes], 'pixel.gif', { type: 'image/gif' })
  const details = { title: 'Pixel', folder: 'images_work', description: 'Tiny GIF' }
  const fields = { action: 'object', picture, alt: 'One pixel', ...details }
  for (const key of ['personID', 'by']) {
    assert.equal((await editProfile(request({ ...fields, [key]: 'someone-else' }))).status, 403)
  }
  assert.equal(creates.length, 0)
  assert.equal((await editProfile(request(fields))).status, 200)
  assert.equal(creates.length, 2)
  assert.partialDeepStrictEqual(creates[0], {
    collection: 'media', data: { alt: fields.alt },
    file: { data: bytes, mimetype: picture.type, size: picture.size },
  })
  assert.partialDeepStrictEqual(creates[1], {
    collection: 'works', data: { ...details, by: owner.personID, image: 'new-image' },
  })
  assert.deepEqual(updates, [])
})
