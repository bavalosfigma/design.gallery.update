'use client'

import { useState } from 'react'

export function LoginWall({ walls }: { walls: string[][] }) {
  const [index, setIndex] = useState(0)

  return (
    <>
      <div className="fd-wall-tools">
        <a className="fd-button" href="/">Gallery <span aria-hidden="true">↗</span></a>
        <button
          type="button"
          className="fd-button"
          aria-label="Shuffle the gallery wall"
          onClick={() => setIndex(current => (current + 1) % walls.length)}
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.75">
            <path d="M1 4h2c5 0 7 10 12 10h1m-3-3 3 3-3 3M1 14h2c2 0 3-1 4-2.5M11 6.5C12 5 13 4 15 4h1m-3-3 3 3-3 3" />
          </svg>
          Shuffle
        </button>
      </div>
      <div key={index} className="fd-art" aria-hidden="true">
        {walls[index].map((src, i) => (
          <img key={src} src={src} alt="" draggable={false} className={`fd-piece fd-piece--${i}`} />
        ))}
      </div>
    </>
  )
}
