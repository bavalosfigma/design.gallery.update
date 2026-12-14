import { redirect } from 'next/navigation'
import { GalleryWall } from '../../../../admin/Brand'
import config from '@payload-config'
import { generatePageMetadata, RootPage } from '@payloadcms/next/views'
import { importMap } from '../importMap.js'

type Props = Pick<Parameters<typeof RootPage>[0], 'params' | 'searchParams'>

export const generateMetadata = (props: Props) => generatePageMetadata({ ...props, config })

export default async function Page(props: Props) {
  const { segments } = await props.params
  if (['create-first-user', 'forgot', 'reset'].includes(segments?.[0])) redirect('/admin/login')
  const view = await RootPage({ ...props, config, importMap })
  if (segments?.[0] !== 'login') return view
  return <div className="fd-auth"><GalleryWall />{view}</div>
}
