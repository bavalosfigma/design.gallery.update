import Link from 'next/link'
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
  return <h1>Gallery admin</h1>
}

// The login wall uses bundled previews so it never needs a signed-in session.
const pictures = [
  'FD 061', 'team-314', 'FD 010', 'team-319', 'FD 005',
  'FD 063', 'team-354', 'FD 084',
].map(key => site.grid.find(item => item.code === key) || team.find(item => item.id === key))

export function GalleryWall() {
  return (
    <div className="fd-wall">
      <a className="fd-button" href="/">Gallery <span aria-hidden="true">↗</span></a>
      <div className="fd-art" aria-hidden="true">
        {pictures.map((item, i) => item && (
          <img key={item.id} className={`fd-piece fd-piece--${i}`} alt="" src={'/' + thumbPath(item.image)} />
        ))}
      </div>
      <div className="fd-title">
        Figma
        <Flower />
        Design
        <span className="fd-meta">Idea<br />Collection<br />Dept.</span>
      </div>
    </div>
  )
}
