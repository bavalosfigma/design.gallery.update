import type { Payload } from 'payload'
import type { Media, Person } from './payload-types'

// The Content API may cap a response. Use a stable sort and follow every page.
export async function readAllPages<T>(fetchPage: (page: number) => Promise<{ docs: T[], hasNextPage: boolean }>) {
  const rows: T[] = []
  for (let page = 1; ; page++) {
    const { docs, hasNextPage } = await fetchPage(page)
    rows.push(...docs)
    if (!hasNextPage) return rows
  }
}

// Publish only the fields the public gallery renders. Payload IDs, users, and
// internal metadata don't belong in the browser's catalog.
export async function galleryData(payload: Payload) {
  const options = { depth: 1, limit: 100, sort: ['position', 'id'], overrideAccess: true }
  const [works, people, about] = await Promise.all([
    readAllPages(page => payload.find({ ...options, page, collection: 'works' })),
    readAllPages(page => payload.find({ ...options, page, collection: 'people' })),
    payload.findGlobal({ slug: 'about', overrideAccess: true }),
  ])

  const previews: Record<string, string> = {}
  function asset(media: Media | Media['id']) {
    if (typeof media !== 'object' || !media?.filename) throw new Error('Missing gallery image')
    const url = '/api/media/file/' + encodeURIComponent(media.filename)
    // Use the same image resizing parameters as Figma Cloud’s Next image loader.
    previews[url] = url + '?w=800&q=80'
    return { image: url, alt: media.alt }
  }

  function credit(person: Person | Person['id']) {
    if (typeof person !== 'object' || !person?.name) throw new Error('Missing gallery credit')
    return person.name
  }

  const grid = works.map(work => ({
    id: work.workKey,
    code: work.code,
    title: work.title,
    folder: work.folder,
    description: work.description || '',
    ...asset(work.image),
    by: credit(work.by),
    team: work.team?.map(credit) || [],
  }))
  const team = people.map(({ name, photo, photoKey, photoTitle }) => ({
    id: photoKey,
    folder: 'team_photos',
    title: photoTitle,
    by: name,
    ...asset(photo),
    width: typeof photo === 'object' ? photo.width : undefined,
    height: typeof photo === 'object' ? photo.height : undefined,
  }))
  const contributors = Object.fromEntries(people.map(person => [person.slug, {
    name: person.name,
    role: person.role,
    livesIn: person.livesIn || '—',
    listening: person.listening || '—',
    favoriteMovie: person.favoriteMovie || '—',
    avatar: person.avatar ? asset(person.avatar).image : undefined,
  }]))
  const { intro, philosophy, history, positions } = about
  return { grid, team, contributors, previews, about: { intro, philosophy, history, positions } }
}
