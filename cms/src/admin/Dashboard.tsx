import type { DashboardViewServerProps } from '@payloadcms/ui/views/Dashboard'
import Link from 'next/link'
import type { Media } from '../payload-types'

const collections = {
  works: { label: 'Works', action: 'Add work' },
  people: { label: 'People', action: 'Add person' },
  media: { label: 'Media', action: 'Upload image' },
} as const

function preview(image: Media | string) {
  if (typeof image !== 'object' || !image?.filename) return
  return '/api/media/file/' + encodeURIComponent(image.filename) + '?w=800&q=80'
}

export async function Dashboard({ payload, user, permissions, searchParams }: DashboardViewServerProps) {
  const selected = searchParams?.view
  const active = selected === 'people' || selected === 'media' ? selected : 'works'
  const tabs = ['works', 'people', 'media'] as const
  const options = { user, overrideAccess: false }
  // Only the open tab needs populated image and contributor relationships.
  const [recent, counts] = await Promise.all([
    payload.find({ ...options, collection: active, sort: '-updatedAt', depth: 1, limit: 8 }),
    Promise.all(tabs.map(key => key === active ? null : payload.count({ ...options, collection: key }))),
  ])
  const base = '/admin/collections/' + active

  return (
    <div className="fd-dashboard">
      <header>
        <h1>Gallery</h1>
        <a className="fd-button" href="/" target="_blank" rel="noopener">
          View site <span aria-hidden="true">↗</span>
        </a>
      </header>
      <div className="fd-toolbar">
        <nav aria-label="Recent edits">
          {tabs.map((key, index) => (
            <Link key={key} className="fd-button" href={'/admin?view=' + key}
              aria-current={key === active ? 'page' : undefined}>
              {collections[key].label} <sup>{counts[index]?.totalDocs ?? recent.totalDocs}</sup>
            </Link>
          ))}
        </nav>
        {permissions?.collections?.[active]?.create && (
          <Link className="fd-button fd-add" href={base + '/create'}>
            <span aria-hidden="true">+</span> {collections[active].action}
          </Link>
        )}
      </div>
      <div className="fd-index">
        <h2 className="fd-meta">Recently edited</h2>
        <Link href={base}>All {active} →</Link>
      </div>
      <div className="fd-grid">
        {recent.docs.map(doc => {
          const [title, image, caption] = 'workKey' in doc
            ? [doc.title, doc.image, typeof doc.by === 'object' && doc.by ? doc.code + ' · ' + doc.by.name : doc.code]
            : 'photoKey' in doc
              ? [doc.name, doc.photo, doc.role || doc.photoTitle]
              : [doc.alt, doc, doc.mimeType]
          const src = preview(image)
          return (
            <Link className="fd-entry" key={doc.id} href={base + '/' + doc.id} prefetch={false}>
              <div className="fd-preview">
                {src ? <img src={src} alt="" decoding="async" /> : <span className="fd-meta">No preview</span>}
              </div>
              <div className="fd-entry-title">{title}</div>
              <div className="fd-meta">{caption}</div>
            </Link>
          )
        })}
      </div>
      {!recent.totalDocs && <p>No {active} yet.</p>}
    </div>
  )
}
