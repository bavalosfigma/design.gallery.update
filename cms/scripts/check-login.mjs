import assert from 'node:assert/strict'

// Don't execute client scripts or follow redirects. A signed-out request should
// already have usable content before Payload's browser session check runs.
const port = Number(process.env.PORT || 3100)
for (const route of ['/admin', '/admin/login', '/admin/profile?preview=designer']) {
  const response = await fetch(`http://127.0.0.1:${port}${route}`, {
    headers: { cookie: 'unrelated=test' }, redirect: 'manual', signal: AbortSignal.timeout(15000),
  })
  assert.equal(response.status, 200, route)
  const html = (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
  assert.match(html, /<main class="fd-auth/, route)
  assert.match(html, /<button[^>]*class="oauth-login__btn"[^>]*>[^]*?Log in with Figma/, route)
  assert.doesNotMatch(html, /studio-(welcome|preview)|fd-directory-links/, route)
  console.log(route, 'rendered sign-in on the server')
}
