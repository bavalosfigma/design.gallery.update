import assert from 'node:assert/strict'
import test from 'node:test'
import { getDataLoader, type PayloadRequest } from 'payload'
import { adminWrite, editorFor, GalleryAccess, identityKey, targetPerson } from './access'
import { About, Media, People, Users, Works } from './collections'

const member = 'member@example.invalid'
const admin = 'admin@example.invalid'
const mappings = [
  { identity: identityKey(member), personID: 'profile-a', administrator: false },
  { identity: identityKey(admin), personID: 'profile-b', administrator: true },
]

function request(email?: string, makePermission?: 'view' | 'edit', rows = mappings) {
  return {
    user: email ? { collection: 'users', id: 'account', email, makePermission, figmaHandle: admin } : null,
    payload: {
      async find({ collection, where, overrideAccess }: {
        collection: string, where: { identity: { equals: string } }, overrideAccess: boolean,
      }) {
        assert.equal(collection, 'gallery-access')
        assert.equal(overrideAccess, true)
        return { docs: rows.filter(row => row.identity === where.identity.equals) }
      },
    },
  } as unknown as PayloadRequest
}

test('only a unique exact sign-in email matches, ignoring case and surrounding spaces', async () => {
  const editor = await editorFor(request('  Member@EXAMPLE.invalid '))
  assert.deepEqual(editor, { admin: false, personID: 'profile-a', writable: true })
  assert.equal(targetPerson(editor), 'profile-a')
  assert.equal(targetPerson(editor, 'profile-a'), 'profile-a')
  assert.equal(targetPerson(editor, 'profile-b'), null)
  assert.equal(targetPerson(null, 'profile-b'), null)
  for (const req of [request(), request('member+alias@example.invalid'), request(admin + '.other'),
    request(admin, 'edit', [...mappings, mappings[1]])]) {
    assert.equal(await editorFor(req), null)
  }
})

test('permission checks share one lookup per identity and request, with fresh write permissions', async t => {
  const req = request(admin, 'edit')
  const find = t.mock.method(req.payload, 'find')
  req.payloadDataLoader = getDataLoader(req)
  const clone = { ...req } as PayloadRequest
  assert.deepEqual(await Promise.all([adminWrite({ req }), adminWrite({ req: clone })]), [true, true])
  clone.user = request(admin, 'view').user
  assert.equal(await adminWrite({ req: clone }), false)
  assert.equal(find.mock.callCount(), 1)
  clone.user = request(member, 'edit').user
  assert.equal(await adminWrite({ req: clone }), false)
  assert.equal(find.mock.callCount(), 2)
  req.payloadDataLoader = getDataLoader(req)
  await editorFor(req)
  assert.equal(find.mock.callCount(), 3)
})

test('only mapped admins enter Payload, and a Figma viewer cannot write even as admin', async () => {
  for (const permission of ['edit', 'view'] as const) {
    const req = request(admin, permission)
    const canWrite = permission === 'edit'
    assert.equal(await Users.access!.admin!({ req, slug: Users.slug }), true)
    assert.equal(targetPerson(await editorFor(req), 'profile-a'), 'profile-a')
    assert.equal(await adminWrite({ req }), canWrite)
    for (const { slug, access } of [People, Works, Media, About]) {
      assert.equal(await access!.read!({ req, slug }), true)
      assert.equal(await access!.update!({ req, slug }), canWrite)
    }
  }
})

test('identity mappings stay private and accounts are self-read only, including for admins', async () => {
  for (const req of [request(), request(member), request(admin)]) {
    const self = req.user ? { id: { equals: req.user.id } } : false
    assert.deepEqual(await Users.access!.read!({ req, slug: Users.slug }), self)
    assert.equal(await GalleryAccess.access!.read!({ req, slug: GalleryAccess.slug }), false)
    for (const { slug, access } of [GalleryAccess, Users]) {
      for (const action of ['create', 'update', 'delete'] as const) {
        assert.equal(await access![action]!({ req, slug, id: req.user?.id }), false)
      }
    }
  }
})

test('non-admins can read media files but cannot browse or edit gallery records directly', async () => {
  for (const req of [request(), request('unknown@example.invalid'), request(member, 'edit')]) {
    assert.equal(await Users.access!.admin!({ req, slug: Users.slug }), false)
    const file = { filename: 'cutout.png' }
    assert.deepEqual(await Media.access!.read!({ req, slug: Media.slug, isReadingStaticFile: true, data: file }),
      { filename: { equals: file.filename } })
    assert.equal(await Media.access!.read!({ req, slug: Media.slug, data: file }), false)
    for (const { slug, access } of [People, Works, Media]) {
      for (const action of ['read', 'create', 'update', 'delete'] as const) {
        assert.equal(await access![action]!({ req, slug, id: 'profile-a' }), false)
      }
    }
    assert.equal(await About.access!.read!({ req, slug: About.slug }), false)
    assert.equal(await About.access!.update!({ req, slug: About.slug }), false)
  }
})
