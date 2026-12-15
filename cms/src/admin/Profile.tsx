'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, useEffect, useRef, useState, useTransition } from 'react'
import { InvalidEdit } from '../profileForm'
import { saveProfile } from './saveProfile'
import { categories, type ProfileData, type ProfileObject } from './profileTypes'

const icons = {
  eye: 'M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
  edit: 'm4 16 12-12 4 4L8 20H4z M13 7l4 4',
  add: 'M5 12h14M12 5v14',
  shuffle: 'M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3.5-1.5 5-4m4-4c1-2 2-4 4-4h3m-3-3 3 3-3 3',
  close: 'M5 5l14 14M5 19 19 5',
  pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  music: 'M3 16v-4a9 9 0 1 1 18 0v4M3 13h4v8H5a2 2 0 0 1-2-2zM21 13h-4v8h2a2 2 0 0 0 2-2z',
  film: 'M2 5h20v14H2zM6 5v14M18 5v14M2 10h4m-4 4h4m12-4h4m-4 4h4',
  arrow: 'M5 19 19 5M5 5h14v14',
  check: 'M4 12l5 5 11-11',
}
function Icon({ name }: { name: keyof typeof icons }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"><path d={icons[name]} /></svg>
}

function Sun() {
  return (
    <svg className="studio-sun" viewBox="-50 -50 100 100" aria-hidden="true">
      <polygon fill="#ff7237" points={Array.from({ length: 28 }, (_, i) => {
        const radians = Math.PI * i / 14
        const r = i % 2 ? 34 : 49
        return [Math.round(r * Math.cos(radians)), Math.round(r * Math.sin(radians))].join(',')
      }).join(' ')} />
      <g fill="#111"><ellipse cx="-9" cy="-8" rx="2.9" ry="6" /><ellipse cx="9" cy="-8" rx="2.9" ry="6" /></g>
      <path d="M-17 4C-14 25 14 25 17 4" stroke="#111" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  )
}

function Header({ admin, slug, previewHref, exitHref }: {
  admin?: boolean, slug?: string, previewHref?: string, exitHref?: string,
}) {
  return (
    <header className="studio-header">
      <a className="studio-brand" href="/" aria-label="Figma Design"><img src="/panel/Figma%20Icon.svg" width="20" height="29" alt="" />Figma Design</a>
      <nav aria-label="Gallery links">
        {previewHref && <a className="studio-preview-link" href={previewHref}>
          <Icon name="eye" />View as designer
        </a>}
        {admin && <a href="/admin?view=people">Admin</a>}
        {slug && <a href={'/#/team/' + slug} target="_blank" rel="noopener">View gallery <Icon name="arrow" /></a>}
        <a href={exitHref || '/admin/logout'} title={exitHref ? 'Exit preview and stay signed in as admin' : undefined}>Sign out</a>
      </nav>
    </header>
  )
}

export function ProfileHelp({ admin = false }: { admin?: boolean }) {
  return <main className="studio"><Header admin={admin} />
    <div className="studio-help"><Sun /><h1>Profile not found</h1>
      {admin ? <a className="studio-btn" href="/admin?view=people">Open People</a>
        : <p>Sign in with your Figma work account. If you’re already using it, ask a gallery admin to link your profile.</p>}
    </div>
  </main>
}

type Edit = { kind: 'details' } | { kind: 'sticker' } | { kind: 'object', item?: ProfileObject }
const facts = [['pin', 'Lives in', 'livesIn'], ['music', 'Listening to', 'listening'], ['film', 'Favorite movie', 'favoriteMovie']] as const

export function Profile({ data: original }: { data: ProfileData }) {
  const [draft, setDraft] = useState<ProfileData | null>(null)
  const data = original.preview && draft ? draft : original
  const { person, objects, admin, own, writable, preview } = data
  const profileQuery = 'person=' + encodeURIComponent(person.id)
  const previewHref = admin ? '/admin/profile?preview=designer' + (own ? '' : '&' + profileQuery) : undefined
  const exitHref = preview === 'people' ? '/admin?view=people' : preview ? '/admin/profile?' + profileQuery : undefined
  const stickerNumber = data.stickers.findIndex(s => s.id === person.sticker.id) + 1
  const [edit, setEdit] = useState<Edit | null>(null)
  const [notice, setNotice] = useState('')
  const [pending, startTransition] = useTransition()
  const router = useRouter()
  useEffect(() => {
    if (!notice || pending) return
    const timer = setTimeout(() => setNotice(''), 3800)
    return () => clearTimeout(timer)
  }, [notice, pending])

  return (
    <main className="studio">
      {preview && <aside className="studio-preview" aria-label="Designer preview">
        <div>
          <strong><Icon name="eye" />Designer preview</strong>
          <span>Changes stay in this tab</span>
        </div>
        <div>
          {draft && <button type="button" onClick={() => {
            setDraft(null)
            setNotice('Preview reset')
          }}>Reset</button>}
          <a href={exitHref}>Exit preview <Icon name="close" /></a>
        </div>
      </aside>}
      <Header admin={admin} slug={person.slug} previewHref={previewHref} exitHref={exitHref} />
      <div className="studio-sheet">
        <section className="studio-wall" aria-label="Full-body sticker">
          <div className="studio-stamp"><span className="studio-label">{person.team || 'Team sticker'}</span>
            {stickerNumber > 0 && <span className="studio-label">Sticker Nº {String(stickerNumber).padStart(2, '0')}</span>}
          </div>
          <div className="studio-cutout">
            <svg className="studio-orbit" aria-hidden="true" viewBox="0 0 400 400">
              <ellipse cx="200" cy="200" rx="195" ry="150" fill="none" stroke="black" strokeDasharray=".01 8" strokeLinecap="round" strokeWidth="2" transform="rotate(-32 200 200)" />
            </svg>
            <img key={person.sticker.id} src={person.sticker.src} alt={person.sticker.alt} />
          </div>
          <div className="studio-caption">
            <p>{person.photoTitle}</p>
            {writable && <button className="studio-btn" disabled={pending} onClick={() => setEdit({ kind: 'sticker' })}>
              <Icon name="shuffle" />Change sticker
            </button>}
          </div>
        </section>

        <section className="studio-desk">
          <div className="studio-welcome">
            <div>
              <h1>{own ? 'Hi, ' + person.name.split(' ')[0] + '!' : person.name}</h1>
              <p>{[own ? person.name : '', person.role].filter(Boolean).join(' · ')}</p>
            </div>
            <Sun />
          </div>
          {writable
            ? <p className="studio-guide">{own ? 'Pick your sticker, fill in your details and share objects you love.' : 'Changes appear in the gallery when you save.'}</p>
            : <p className="studio-guide">You have view-only access. Ask a gallery admin for editing access.</p>}
          <div className="studio-info">
            <dl>
              {facts.map(([icon, label, key]) => <div key={key}>
                <dt><Icon name={icon} />{label}</dt><dd>{person[key] || '—'}</dd>
              </div>)}
            </dl>
            {writable && <button className="studio-btn" disabled={pending} onClick={() => setEdit({ kind: 'details' })}>
              <Icon name="edit" />Edit details
            </button>}
          </div>
          <div className="studio-section">
            <h2>{own ? 'Your objects' : 'Objects'}<sup>{objects.length}</sup></h2>
            {writable && <button className="studio-btn studio-black" disabled={pending} onClick={() => setEdit({ kind: 'object' })}>
              <Icon name="add" />Add object
            </button>}
          </div>
          {!objects.length && <p className="studio-empty">No objects yet. Start with a photo of something that inspires you.</p>}
          <div className="studio-grid">
            {objects.map(item => <button type="button" className="studio-object" key={item.id}
              aria-label={(writable ? 'Edit ' : '') + item.title} disabled={!writable || pending} onClick={() => setEdit({ kind: 'object', item })}>
              <span className="studio-image">
                <img alt={item.picture.alt} src={item.picture.src} />
                {writable && <span className="studio-pencil"><Icon name="edit" /></span>}
              </span>
              <span className="studio-object-name">{item.title}</span>
              <span className="studio-label">{item.code} · {categories[item.folder]}</span>
            </button>)}
          </div>
          {admin && <a className="studio-manage" href={'/admin/collections/people/' + encodeURIComponent(person.id)}>
            Manage title and team <Icon name="arrow" />
          </a>}
        </section>
      </div>
      <div role="status">{notice && <div className="studio-toast"><Icon name="check" />{pending ? 'Updating gallery…' : notice}</div>}</div>
      {edit && <EditDialog data={data} edit={edit} close={() => setEdit(null)} saved={next => {
        setEdit(null)
        if (next) {
          setDraft(next)
          setNotice('Updated in preview only')
          return
        }
        startTransition(() => router.refresh())
        setNotice('Saved to the gallery')
      }} />}
    </main>
  )
}

function StickerFields({ data }: { data: ProfileData }) {
  const { person, stickers } = data
  const [selected, setSelected] = useState(person.sticker)
  const [caption, setCaption] = useState(person.photoTitle)
  function choose(sticker: typeof selected) {
    setSelected(sticker)
    setCaption(sticker.id === person.sticker.id ? person.photoTitle : sticker.alt)
  }
  return <>
    <div className="studio-choice">
      <img src={selected.src} alt={selected.alt} />
      <button type="button" className="studio-btn" disabled={stickers.length < 2} onClick={() => {
        const others = stickers.filter(s => s.id !== selected.id)
        choose(others[Math.floor(Math.random() * others.length)])
      }}><Icon name="shuffle" />Surprise me</button>
    </div>
    <label>Sticker caption<input required maxLength={120} name="photoTitle" value={caption} onChange={e => setCaption(e.target.value)} /></label>
    <input type="hidden" name="stickerID" value={selected.id} />
    <div className="studio-choices" role="group" aria-label="Choose a sticker">
      {stickers.map(s => <button key={s.id} type="button" aria-label={s.alt} aria-pressed={s.id === selected.id}
        onClick={() => choose(s)}><img src={s.src.replace('?w=800', '?w=180')} alt="" loading="lazy" /></button>)}
    </div>
  </>
}

function ObjectFields({ item }: { item?: ProfileObject }) {
  const [file, setFile] = useState<File>()
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  return <>
    {item && <input type="hidden" name="objectID" value={item.id} />}
    <label className="studio-file">
      {(file || item) && <img alt="" src={file ? preview || undefined : item?.picture.src} />}
      <span>{item ? 'Replace image' : 'Choose an image'}<small>JPG, PNG, WebP, GIF or AVIF · Up to 4 MB</small></span>
      <input type="file" name="picture" required={!item} accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
        onChange={e => {
          const picked = e.target.files?.[0]
          e.target.setCustomValidity(picked && picked.size > 4 * 1024 * 1024 ? 'Choose a file up to 4 MB.' : '')
          setFile(picked)
        }} />
    </label>
    {file && <label>Image description<input name="alt" maxLength={220} placeholder="Describe the image for screen readers" /></label>}
    <label>Object title<input name="title" required maxLength={160} defaultValue={item?.title} /></label>
    <label>Category<select name="folder" defaultValue={item?.folder || 'images_archive'}>
      {Object.entries(categories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select></label>
    <label>What’s the story?<textarea name="description" maxLength={1500} rows={3} defaultValue={item?.description} /></label>
  </>
}

function EditDialog({ data, edit, close, saved }: { data: ProfileData, edit: Edit, close: () => void, saved: (draft: ProfileData | null) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const title = edit.kind === 'details' ? 'Edit details' : edit.kind === 'sticker' ? 'Choose a sticker' : edit.item ? 'Edit object' : 'Add an object'
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    setError('')
    const body = new FormData(e.currentTarget)
    body.set('action', edit.kind)
    setBusy(true)
    try {
      saved(await saveProfile(data, body))
    } catch (err) {
      setError(err instanceof InvalidEdit ? err.message : 'Could not save. Check your connection or sign in again.')
    } finally {
      setBusy(false)
    }
  }

  return <dialog ref={dialog} className="studio-dialog" aria-labelledby="edit-heading"
    onCancel={e => { e.preventDefault(); if (!busy) close() }}>
    <form onSubmit={submit}>
      <header><h2 id="edit-heading">{title}</h2>
        <button type="button" className="studio-x" aria-label="Close" onClick={close} disabled={busy}><Icon name="close" /></button>
      </header>
      <div className="studio-scroll"><fieldset disabled={busy}>
        {edit.kind === 'sticker' ? <StickerFields data={data} /> :
          edit.kind === 'object' ? <ObjectFields item={edit.item} /> :
          facts.map(([, label, key]) => <label key={key}>{label}<input name={key} maxLength={120} defaultValue={data.person[key]} /></label>)}
      </fieldset></div>
      <footer>
        {error && <p role="alert">{error}</p>}
        <button className="studio-btn" type="button" disabled={busy} onClick={close}>Cancel</button>
        <button className="studio-btn studio-black" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </footer>
    </form>
  </dialog>
}
