import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getFileByPath, getPayload } from 'payload'
import site from '../../content/site.json' with { type: 'json' }
import team from '../../content/team.json' with { type: 'json' }
import { readAllPages } from './gallery'
import type { Media, Person } from './payload-types'

// The staging infrastructure can itself have an environment named "production".
assert.equal(process.env.FIGMA_INFRA_ENV, 'staging', 'The gallery seed only runs on Figma staging.')
assert(process.env.FIGMA_PROJECT_ID && process.env.FIGMA_ENVIRONMENT_NAME, 'Link this gallery project with the Figma CLI first.')
assert(!process.env.FIGMA_CONTENT_API_CONTENT_SYSTEM_ID, 'Seed using the linked project, without overriding its content system.')
assert.notEqual(process.env.PAYLOAD_DROP_DATABASE, 'true', 'The gallery seed never resets a database.')

const publicDir = fileURLToPath(new URL('../../public/', import.meta.url))
const profiles = Object.values(site.contributors)
const profileByName = new Map(profiles.map(profile => [profile.name, profile]))
const names = new Set(team.map(photo => photo.by))

// Validate the source relationships before writing any records.
assert.equal(names.size, team.length, 'Duplicate team member name')
assert.equal(profileByName.size, profiles.length, 'Duplicate contributor name')
assert.equal(new Set(team.map(photo => photo.id)).size, team.length, 'Duplicate photo ID')
assert.equal(new Set(site.grid.map(work => work.id)).size, site.grid.length, 'Duplicate work ID')
for (const name of profileByName.keys()) assert(names.has(name), `Missing team photo for ${name}`)
for (const work of site.grid) {
  for (const name of [work.by, ...work.team]) {
    assert(names.has(name), `Unknown contributor "${name}" on ${work.id}`)
  }
}

// Keep memory and concurrent storage requests bounded. Let in-flight writes
// settle before closing Payload if any write fails. Reruns skip saved keys.
async function importRows<T>(label: string, rows: T[], write: (row: T) => Promise<void>) {
  console.log(`${label}: ${rows.length} to import`)
  const batchSize = 6
  for (let i = 0; i < rows.length; i += batchSize) {
    const results = await Promise.allSettled(rows.slice(i, i + batchSize).map(write))
    for (const result of results) if (result.status === 'rejected') throw result.reason
    console.log(`${label}: ${i + results.length}/${rows.length}`)
  }
}

const { default: config } = await import('./payload.config')
assert.equal((await config).db.name, 'content-api', 'Expected the Figma Cloud database.')
const payload = await getPayload({ config })
try {
  const options = { depth: 0, limit: 100, sort: 'id', overrideAccess: true, showHiddenFields: true }
  const [media, people, works] = await Promise.all([
    readAllPages(page => payload.find({ ...options, page, collection: 'media', select: { sourcePath: true } })),
    readAllPages(page => payload.find({ ...options, page, collection: 'people', select: { photoKey: true } })),
    readAllPages(page => payload.find({ ...options, page, collection: 'works', select: { workKey: true } })),
  ])
  const mediaIDs = new Map(media.map(doc => [doc.sourcePath, doc.id]))
  const photoIDs = new Map(people.map(doc => [doc.photoKey, doc.id]))
  const workKeys = new Set(works.map(doc => doc.workKey))
  const newPeople = [...team.entries()].filter(([, photo]) => !photoIDs.has(photo.id))
  const newWorks = [...site.grid.entries()].filter(([, work]) => !workKeys.has(work.id))

  const images = new Map<string, string>()
  for (const [, photo] of newPeople) {
    images.set(photo.image, photo.title)
    const avatar = profileByName.get(photo.by)?.avatar
    if (avatar) images.set(avatar, photo.by)
  }
  for (const [, work] of newWorks) images.set(work.image, work.title)
  const newImages = [...images].filter(([sourcePath]) => !mediaIDs.has(sourcePath))
  await importRows('Media', newImages, async ([sourcePath, alt]) => {
    const filePath = path.resolve(publicDir, sourcePath)
    assert(filePath.startsWith(publicDir), `Invalid gallery image path: ${sourcePath}`)
    // Several numbered photo series share a basename. Avoid collisions when
    // Payload chooses a numeric suffix for concurrent uploads.
    const file = await getFileByPath(filePath)
    assert(file)
    const key = createHash('sha256').update(sourcePath).digest('hex').slice(0, 12)
    file.name = key + '-' + file.name
    const doc = await payload.create({
      collection: 'media', file, data: { sourcePath, alt }, depth: 0, overrideAccess: true,
    })
    mediaIDs.set(sourcePath, doc.id)
  })

  function imageID(sourcePath: string): Media['id'] {
    const id = mediaIDs.get(sourcePath)
    assert(id, `Missing image ID for ${sourcePath}`)
    return id
  }

  await importRows('People', newPeople, async ([position, photo]) => {
    const profile = profileByName.get(photo.by)
    const person = await payload.create({
      collection: 'people',
      depth: 0,
      overrideAccess: true,
      data: {
        name: photo.by,
        position,
        photoKey: photo.id,
        photoTitle: photo.title,
        photo: imageID(photo.image),
        role: profile?.role,
        livesIn: profile?.livesIn,
        listening: profile?.listening,
        favoriteMovie: profile?.favoriteMovie,
        avatar: profile?.avatar ? imageID(profile.avatar) : undefined,
      },
    })
    photoIDs.set(photo.id, person.id)
  })

  const peopleByName = new Map(team.map(photo => [photo.by, photoIDs.get(photo.id)]))
  function personID(name: string): Person['id'] {
    const id = peopleByName.get(name)
    assert(id, `Missing person ID for ${name}`)
    return id
  }

  await importRows('Works', newWorks, async ([position, work]) => {
    const { folder, title, code, description } = work
    assert(folder === 'images_archive' || folder === 'images_play' || folder === 'images_work',
      `Unknown category on ${work.id}: ${folder}`)
    await payload.create({
      collection: 'works',
      depth: 0,
      overrideAccess: true,
      data: {
        workKey: work.id,
        position,
        title,
        code,
        folder,
        description,
        image: imageID(work.image),
        by: personID(work.by),
        team: work.team.map(personID),
      },
    })
  })
  console.log(`Imported ${newPeople.length} people, ${newWorks.length} works and ${newImages.length} images.`)
} finally {
  await payload.destroy()
}
