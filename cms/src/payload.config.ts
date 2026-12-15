import path from 'node:path'
import { buildFigmaConfig } from '@payloadcms/figma'
import { adminWrite, GalleryAccess } from './access'
import { editProfile } from './profile'
import { galleryData } from './gallery'
import { About, Media, People, Users, Works } from './collections'

const src = path.resolve(process.cwd(), 'src')
export default buildFigmaConfig({
  figma: { storage: { uploadInstructionsAccess: adminWrite } },
  graphQL: { disable: true },
  collections: [Works, People, Media, Users, GalleryAccess],
  globals: [About],
  endpoints: [{ path: '/profile-editor', method: 'post', handler: editProfile }, {
    path: '/gallery',
    method: 'get',
    handler: async ({ payload }) => Response.json(await galleryData(payload), {
      headers: { 'Cache-Control': 'no-store' },
    }),
  }],
  admin: {
    user: 'users',
    theme: 'light',
    meta: { titleSuffix: ' · Figma Design', icons: [{ url: '/panel/Figma%20Icon.svg' }] },
    importMap: { baseDir: src },
    components: {
      graphics: { Icon: '/admin/Brand#Icon', Logo: '/admin/Brand#Logo' },
      beforeNavLinks: ['/admin/Brand#NavBrand'],
      views: { dashboard: { Component: '/admin/Dashboard#Dashboard' } },
    },
  },
  typescript: { outputFile: path.join(src, 'payload-types.ts') },
})
