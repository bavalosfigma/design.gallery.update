import assert from 'node:assert/strict'
import test from 'node:test'
import { isDeepStrictEqual } from 'node:util'
import type { PayloadRequest } from 'payload'
import team from '../../content/team.json'
import { editProfile, profileData } from './profile'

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
