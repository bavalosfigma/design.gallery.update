import { cache } from 'react'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@payload-config'
import { generatePageMetadata, RootPage } from '@payloadcms/next/views'
import { resolveEditor } from '../../../../access'
import { GalleryWall } from '../../../../admin/Brand'
import { Profile, ProfileHelp } from '../../../../admin/Profile'
import { profileData } from '../../../../profile'
import { importMap } from '../importMap.js'

type Props = Pick<Parameters<typeof RootPage>[0], 'params' | 'searchParams'>

const session = cache(async () => {
  const payload = await getPayload({ config, importMap })
  const { user } = await payload.auth({ headers: await headers() })
  return { payload, user, editor: await resolveEditor(payload, user) }
})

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
  if (segments.length === 1 && ['logout', 'logout-inactivity', 'unauthorized'].includes(page)) return nativePage()
  const { payload, user, editor } = await session()
  if (!user) {
    if (page !== 'login' || segments.length !== 1) redirect('/admin/login')
    return <div className="fd-auth"><GalleryWall />{await nativePage()}</div>
  }
  if (page === 'login') redirect('/admin')
  const query = await props.searchParams
  if (!editor) return <ProfileHelp />
  if (page === 'profile' && segments.length === 1) {
    const person = typeof query?.person === 'string' ? query.person : undefined
    if (!editor.admin && (person || query?.preview)) redirect('/admin/profile')
    const preview = query?.preview === 'designer' ? (query.from === 'people' ? 'people' : 'profile') : undefined
    if (preview && !person && !editor.personID) redirect('/admin?view=people')
    const data = await profileData(payload, editor, person, preview)
    if (!data) return <ProfileHelp admin={editor.admin} />
    return <Profile key={JSON.stringify([data.person.id, preview])} data={data} />
  }
  if (!editor.admin || (!page && !query?.view && editor.personID)) redirect('/admin/profile')
  return nativePage()
}
