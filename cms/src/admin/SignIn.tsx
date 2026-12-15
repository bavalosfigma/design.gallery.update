'use client'

import { useState } from 'react'

// Start the same top-level OAuth flow as the Figma plugin. The plugin creates
// the state and browser cookie and remains the only handler for the callback.
export function SignIn({ destination }: { destination: string }) {
  const [status, setStatus] = useState<'idle' | 'busy' | 'error'>('idle')
  async function start() {
    if (status === 'busy') return
    setStatus('busy')
    try {
      const origin = window.location.origin
      const params = new URLSearchParams({ serverURL: origin, redirect: origin + destination })
      const response = await fetch('/api/users/sso/meta?' + params, {
        cache: 'no-store', signal: AbortSignal.timeout(15000),
      })
      if (!response.ok) throw new Error()
      const { authorizeURL } = await response.json()
      if (new URL(authorizeURL).protocol !== 'https:') throw new Error()
      window.location.assign(authorizeURL)
    } catch {
      setStatus('error')
    }
  }
  return <>
    <button type="button" className="oauth-login__btn" disabled={status === 'busy'} onClick={start}>
      <img src="/panel/Figma%20Icon.svg" width="18" height="26" alt="" />
      {status === 'busy' ? 'Opening Figma…' : 'Log in with Figma'}
    </button>
    {status === 'error' && <p role="alert">Figma sign-in didn’t load. Try again or reload this page.</p>}
    <noscript>Enable JavaScript to sign in and edit your profile.</noscript>
  </>
}
