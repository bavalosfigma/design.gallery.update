import config from '@payload-config'
import '@payloadcms/next/css'
import { generatePayloadViewport, handleServerFunctions, RootLayout } from '@payloadcms/next/layouts'
import type { ServerFunctionClient } from 'payload'
import type { ReactNode } from 'react'
import { importMap } from './admin/importMap.js'
import { session } from './admin/session'
import './gallery.css'
import './login.css'
import './directory.css'
import './profile.css'

export const generateViewport = generatePayloadViewport

const serverFunction: ServerFunctionClient = async (args) => {
  'use server'
  return handleServerFunctions({ ...args, config, importMap })
}

export default async function Layout({ children }: { children: ReactNode }) {
  const { user, embedded } = await session()
  // Payload's browser auth provider renders null on the server when signed out.
  // Normal visits get an immediately visible document. Keep Figma's embedded
  // provider flow for the Make iframe and the full admin shell after login.
  if (!user && !embedded) {
    return <html lang="en" data-theme="light"><body>{children}</body></html>
  }
  return (
    <RootLayout config={config} importMap={importMap} serverFunction={serverFunction}>
      {children}
    </RootLayout>
  )
}
