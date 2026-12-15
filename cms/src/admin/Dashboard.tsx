import type { DashboardViewServerProps } from '@payloadcms/ui/views/Dashboard'
import Link from 'next/link'
import type { Payload } from 'payload'
import { resolveEditor } from '../access'
import { readAllPages } from '../gallery'
import type { Media, User, Work } from '../payload-types'

const tabs = ['works', 'people', 'media'] as const
const collections = {
  works: { label: 'Works', action: 'Add work' },
  people: { label: 'People', action: 'Add person' },
  media: { label: 'Media', action: 'Upload image' },
} as const

function preview(image: Media | string, width = 800) {
  if (typeof image !== 'object' || !image?.filename) return
  return '/api/media/file/' + encodeURIComponent(image.filename) + '?w=' + width + '&q=80'
}

async function directory(payload: Payload, user: User) {
  const options = { user, overrideAccess: false, depth: 1, limit: 100 }
  const [people, works, media] = await Promise.all([
    readAllPages(page => payload.find({
      ...options, collection: 'people', page, sort: ['name', 'id'],
      select: { name: true, photo: true, role: true, teamName: true },
      populate: { media: { filename: true } },
    })),
    readAllPages(page => payload.find({
      ...options, collection: 'works', page, sort: ['position', 'id'],
      select: { by: true, image: true },
      populate: { media: { filename: true }, people: { name: true } },
    })),
    payload.count({ collection: 'media', user, overrideAccess: false }),
  ])

  // Match profile ownership and ordering. A credit alone doesn't make an object editable.
  const submitted = new Map<string, Pick<Work, 'id' | 'image'>[]>()
  for (const work of works) {
    const id = typeof work.by === 'string' ? work.by : work.by?.id
    if (!id) continue
    const objects = submitted.get(id) ?? []
    objects.push(work)
    submitted.set(id, objects)
  }

  return {
    totals: { people: people.length, works: works.length, media: media.totalDocs },
    content: (
      <ul className="fd-directory" aria-label="People in the gallery">
        {people.map(person => {
          const id = encodeURIComponent(person.id)
          const sticker = preview(person.photo, 192)
          const objects = submitted.get(person.id) ?? []
          const details = [person.role, person.teamName].filter(Boolean).join(' · ')
          return (
            <li key={person.id}>
              <div className="fd-person">
                <div className="fd-sticker">
                  {sticker && <img src={sticker} loading="lazy" decoding="async" alt="" />}
                </div>
                <div>
                  <h3>{person.name}</h3>
                  {details && <p>{details}</p>}
                </div>
              </div>
              <div className="fd-objects">
                <span className="fd-meta">{objects.length} {objects.length === 1 ? 'object' : 'objects'}</span>
                {objects.slice(0, 4).map(object => {
                  const src = preview(object.image, 128)
                  return src && <img key={object.id} src={src} loading="lazy" decoding="async" alt="" />
                })}
              </div>
              <div className="fd-directory-links">
                <Link href={'/admin/profile?person=' + id} prefetch={false}
                  aria-label={'Open profile for ' + person.name}>Open profile →</Link>
                <Link href={'/admin/collections/people/' + id} prefetch={false}
                  aria-label={'Title and team for ' + person.name}>Title &amp; team</Link>
                <a className="fd-directory-preview" href={'/admin/profile?preview=designer&from=people&person=' + id}
                  aria-label={'View as designer, ' + person.name}>
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M1 10s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z" />
                    <circle cx="10" cy="10" r="3" />
                  </svg>
                  View as designer
                </a>
              </div>
            </li>
          )
        })}
      </ul>
    ),
  }
}

async function recentEdits(payload: Payload, user: User, active: 'works' | 'media') {
  const options = { user, overrideAccess: false }
  const [recent, people, other] = await Promise.all([
    payload.find({ ...options, collection: active, sort: '-updatedAt', depth: 1, limit: 8 }),
    payload.count({ ...options, collection: 'people' }),
    payload.count({ ...options, collection: active === 'works' ? 'media' : 'works' }),
  ])

  return {
    totals: {
      people: people.totalDocs,
      works: active === 'works' ? recent.totalDocs : other.totalDocs,
      media: active === 'media' ? recent.totalDocs : other.totalDocs,
    },
    content: (
      <div className="fd-grid">
        {recent.docs.map(doc => {
          const [title, image, caption] = 'workKey' in doc
            ? [doc.title, doc.image, typeof doc.by === 'object' && doc.by ? doc.code + ' · ' + doc.by.name : doc.code]
            : [doc.alt, doc, doc.mimeType]
          const src = preview(image)
          return (
            <Link className="fd-entry" key={doc.id} href={'/admin/collections/' + active + '/' + doc.id} prefetch={false}>
              <div className="fd-preview">
                {src ? <img src={src} alt="" decoding="async" /> : <span className="fd-meta">No preview</span>}
              </div>
              <div className="fd-entry-title">{title}</div>
              <div className="fd-meta">{caption}</div>
            </Link>
          )
        })}
      </div>
    ),
  }
}

export async function Dashboard({ payload, initPageResult, permissions, searchParams }: DashboardViewServerProps) {
  const { user } = initPageResult.req
  if (!user || !permissions?.canAccessAdmin) return null
  const editor = await resolveEditor(payload, user)
  if (!editor?.admin) return null

  const selected = searchParams?.view
  const active = selected === 'people' || selected === 'media' ? selected : 'works'
  const { totals, content } = active === 'people'
    ? await directory(payload, user)
    : await recentEdits(payload, user, active)
  const base = '/admin/collections/' + active

  return (
    <div className="fd-dashboard">
      <header>
        <h1>Gallery</h1>
        <div className="fd-dashboard-links">
          {editor.personID && <Link className="fd-button" href="/admin/profile" prefetch={false}>My profile</Link>}
          <a className="fd-button" href="/" target="_blank" rel="noopener">
            View site <span aria-hidden="true">↗</span>
          </a>
        </div>
      </header>
      <div className="fd-toolbar">
        <nav aria-label="Gallery collections">
          {tabs.map(key => (
            <Link key={key} className="fd-button" href={'/admin?view=' + key}
              aria-current={key === active ? 'page' : undefined}>
              {collections[key].label} <sup>{totals[key]}</sup>
            </Link>
          ))}
        </nav>
        {permissions.collections?.[active]?.create && (
          <Link className="fd-button fd-add" href={base + '/create'}>
            <span aria-hidden="true">+</span> {collections[active].action}
          </Link>
        )}
      </div>
      <div className="fd-index">
        <h2 className="fd-meta">{active === 'people' ? 'All people' : 'Recently edited'}</h2>
        <Link href={base}>Manage {active} →</Link>
      </div>
      {totals[active] ? content : <p>No {active} yet.</p>}
    </div>
  )
}
