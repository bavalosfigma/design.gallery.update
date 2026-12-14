import assert from 'node:assert/strict'
import test from 'node:test'
import type { Payload } from 'payload'
import { galleryData } from './gallery'

// Never connect automated tests to the linked Figma Cloud environment.
function mockCatalog() {
  const image = {
    id: 'private-media-id', alt: 'Early office', filename: 'Office #1.png',
    width: 120, height: 80, sourcePath: 'private-source', _objectKey: 'private-key',
  }
  const person = {
    id: 'private-person-id', name: 'Test Person', slug: 'test-person',
    photoKey: 'test-photo', photoTitle: 'Portrait', photo: image, avatar: image,
  }
  const work = {
    id: 'private-work-id', title: 'Study', image, folder: 'images_work',
    code: 'Test', by: person, team: [person],
  }
  const about = { intro: 'Welcome', history: 'History', createdBy: 'private-account' }
  const payload = {
    async find({ collection, page, overrideAccess, depth, sort }: {
      collection: string, page: number, overrideAccess: boolean, depth: number, sort: string[],
    }) {
      assert.equal(overrideAccess, true)
      assert.equal(depth, 1)
      assert.deepEqual(sort, ['position', 'id'])
      if (collection === 'people') return { docs: [person], hasNextPage: false }
      assert.equal(collection, 'works')
      assert([1, 2].includes(page))
      return { docs: [{ ...work, workKey: `work-${page}` }], hasNextPage: page === 1 }
    },
    async findGlobal({ slug, overrideAccess }: { slug: string, overrideAccess: boolean }) {
      assert.equal(slug, 'about')
      assert.equal(overrideAccess, true)
      return about
    },
  } as unknown as Payload
  return { payload, image, person, work, about }
}

test('the catalog includes all pages, public gallery keys and Cloud thumbnail URLs', async () => {
  const { payload } = mockCatalog()
  const data = await galleryData(payload)
  assert.deepEqual(data.grid.map(item => item.id), ['work-1', 'work-2'])
  assert.equal(data.grid[0].alt, 'Early office')
  assert.equal(data.team[0].id, 'test-photo')
  assert.equal(data.team[0].width, 120)
  const url = '/api/media/file/Office%20%231.png'
  assert.equal(data.grid[0].image, url)
  assert.equal(data.contributors['test-person'].avatar, url)
  assert.equal(data.previews[url], url + '?w=800&q=80')
  assert.doesNotMatch(JSON.stringify(data), /private-/)
})

test('editing a profile or a work is reflected on the next read, including credits', async () => {
  const { payload, person, work, about } = mockCatalog()
  const before = await galleryData(payload)
  person.name = 'New Name'
  person.slug = 'new-name'
  work.title = 'New title'
  about.intro = 'New intro'
  const data = await galleryData(payload)
  assert.equal(before.grid[0].by, 'Test Person')
  assert.equal(data.about.intro, 'New intro')
  assert.equal(data.contributors['new-name'].name, 'New Name')
  assert.equal(data.grid[0].title, 'New title')
  assert.equal(data.grid[0].by, data.team[0].by)
  assert.deepEqual(data.grid[0].team, ['New Name'])
})

test('a missing file fails the snapshot so the frontend can use its bundled catalog', async () => {
  const { payload, image } = mockCatalog()
  image.filename = ''
  await assert.rejects(galleryData(payload), /Missing gallery image/)
})
