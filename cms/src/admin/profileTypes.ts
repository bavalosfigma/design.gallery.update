export const categories = {
  images_archive: 'Inspiration',
  images_work: 'Work',
  images_play: 'Play',
}
export type Category = keyof typeof categories
export type Picture = { id: string, src: string, alt: string }
export type ProfileObject = {
  id: string, title: string, description: string, folder: Category, code: string, picture: Picture,
}
export type ProfileData = {
  person: {
    id: string, name: string, role: string, team: string, slug: string,
    livesIn: string, listening: string, favoriteMovie: string, photoTitle: string, sticker: Picture,
  },
  objects: ProfileObject[],
  stickers: Picture[],
  /** Present only in an admin's non-persistent designer preview. */
  preview?: 'people' | 'profile',
  admin: boolean,
  own: boolean,
  writable: boolean,
}
