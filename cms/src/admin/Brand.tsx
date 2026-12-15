import Link from 'next/link'
import { LoginWall } from './LoginWall'
import site from '../../../content/site.json'
import team from '../../../content/team.json'
import { thumbPath } from '../../../js/thumb-path.js'

export function Icon() {
  return <img className="fd-icon" src="/panel/Figma%20Icon.svg" width="16" height="23" alt="Figma Design" />
}

// Seven dotted loops from the gallery's About panel.
function Flower() {
  return (
    <svg className="fd-flower" aria-hidden="true" viewBox="0 0 720 720" fill="none" stroke="currentColor"
      strokeWidth="23" strokeLinecap="round" strokeDasharray="0.01 32.81">
      {Array.from({ length: 7 }, (_, i) => (
        <circle key={i} cx="580" cy="360" r="94" transform={`rotate(${i * 360 / 7} 360 360)`} />
      ))}
    </svg>
  )
}

export function NavBrand() {
  return (
    <Link href="/admin" className="fd-nav-brand" aria-label="Figma Design dashboard">
      <Flower />
      <span>Figma<br />Design</span>
    </Link>
  )
}

export function Logo() {
  return (
    <div className="fd-login-copy">
      <div className="fd-meta"><Icon />Team gallery</div>
      <h1>Your spot<br />on the wall.</h1>
      <p>Sign in with your Figma work account to update your sticker and add objects to the gallery.</p>
    </div>
  )
}

// Use public previews only. Names and credits stay out of the login component.
const walls = [
  ['FD 061', 'team-314', 'FD 005', 'team-354', 'team-319', 'FD 063', 'team-348', 'team-316'],
  ['FD 016', 'team-325', 'FD 025', 'team-350', 'team-334', 'FD 062', 'team-328', 'team-311'],
  ['FD 085', 'team-366', 'FD 005', 'team-353', 'team-345', 'FD 081', 'team-342', 'team-327'],
].map(keys => keys.map(key => {
  const item = site.grid.find(work => work.code === key) || team.find(photo => photo.id === key)
  if (!item) throw new Error(`Missing gallery preview for ${key}`)
  return '/' + thumbPath(item.image)
}))

export function GalleryWall() {
  return (
    <div className="fd-wall">
      <LoginWall walls={walls} />
      <div className="fd-title">
        Figma
        <Flower />
        Design
        <span className="fd-meta">Idea<br />Collection<br />Dept.</span>
      </div>
    </div>
  )
}
