import { GalleryWall, Logo } from './Brand'
import { SignIn } from './SignIn'

// Only retain known destinations through sign-in, never a user-provided URL.
export function Login({ page, query }: { page?: string, query: Record<string, unknown> }) {
  const params = new URLSearchParams()
  if (page === 'profile') {
    if (query.preview === 'designer') params.set('preview', 'designer')
    if (query.from === 'people') params.set('from', 'people')
    if (typeof query.person === 'string' && /^[\w-]{1,120}$/.test(query.person)) params.set('person', query.person)
  } else if (!page && ['people', 'works', 'media'].includes(String(query.view))) {
    params.set('view', String(query.view))
  }
  const destination = (page === 'profile' ? '/admin/profile' : '/admin') + (params.size ? '?' + params : '')

  return (
    <main className="fd-auth fd-standalone">
      <GalleryWall />
      <section className="template-minimal" aria-label="Team sign-in">
        <div className="template-minimal__wrap">
          <Logo />
          {page === 'unauthorized' && <p role="alert">That account can’t access this gallery. Use your Figma work account.</p>}
          {Boolean(query.error) && <p role="alert">We couldn’t sign you in. Please try again.</p>}
          <SignIn destination={destination} />
        </div>
      </section>
    </main>
  )
}
