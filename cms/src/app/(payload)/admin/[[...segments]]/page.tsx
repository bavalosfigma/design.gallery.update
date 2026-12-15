import { redirect } from 'next/navigation'
import config from '@payload-config'
import { generatePageMetadata, RootPage } from '@payloadcms/next/views'
import { Login } from '../../../../admin/Login'
import { session } from '../session'
import { GalleryWall } from '../../../../admin/Brand'
import { Profile, ProfileHelp } from '../../../../admin/Profile'
import { profileData } from '../../../../profile'
import { importMap } from '../importMap.js'

type Props = Pick<Parameters<typeof RootPage>[0], 'params' | 'searchParams'>

export async function generateMetadata(props: Props) {
  const { segments = [] } = await props.params
  if (segments[0] === 'profile' || !(await session()).editor?.admin) {
    return { title: 'Your gallery · Figma Design', robots: { index: false, follow: false } }
  }
  return generatePageMetadata({ ...props, config })
}

export default async function Page(props: Props) {
  const { segments = [] } = await props.params
  const [page] = segments
  if (['create-first-user', 'forgot', 'reset'].includes(page)) redirect('/admin/login')
  const nativePage = () => RootPage({ ...props, config, importMap })
  const { payload, user, editor, embedded } = await session()
  const query = await props.searchParams
  if (!user && !embedded) return <Login page={page} query={query ?? {}} />
  if (segments.length === 1 && ['logout', 'logout-inactivity', 'unauthorized'].includes(page)) return nativePage()
  if (!user) {
    if (page !== 'login' || segments.length !== 1) redirect('/admin/login')
    return <div className="fd-auth"><GalleryWall />{await nativePage()}</div>
  }
  if (page === 'login') redirect('/admin')
  if (!editor || !payload) return <ProfileHelp />
  // Render the post-login landing page directly. A streamed redirect can leave
  // an empty document until the client router starts.
  const landing = !page && (!editor.admin || (!query?.view && editor.personID))
  if (landing || (page === 'profile' && segments.length === 1)) {
    const person = !landing && typeof query?.person === 'string' ? query.person : undefined
    if (!editor.admin && (person || query?.preview)) redirect('/admin/profile')
    const preview = !landing && query?.preview === 'designer' ? (query.from === 'people' ? 'people' : 'profile') : undefined
    if (preview && !person && !editor.personID) redirect('/admin?view=people')
    const data = await profileData(payload, editor, person, preview)
    if (!data) return <ProfileHelp admin={editor.admin} />
    return <Profile key={JSON.stringify([data.person.id, preview])} data={data} />
  }
  if (!editor.admin) redirect('/admin/profile')
  return nativePage()
}
