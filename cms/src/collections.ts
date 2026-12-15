import { randomUUID } from 'node:crypto'
import { APIError, type CollectionConfig, type Field, type GlobalConfig } from 'payload'
import { slugify } from '../../js/slug.js'
import about from './about.json'
import { adminOnly, adminWrite, manageGallery } from './access'

const group = 'Gallery'
const position: Field = {
  name: 'position', type: 'number', required: true, defaultValue: 1000, min: 0,
  admin: { position: 'sidebar', description: 'Lower numbers appear first on the wall.' },
}

// The gallery uses string IDs in links and to reproduce the canvas layout.
function galleryKey(name: 'photoKey' | 'workKey'): Field {
  return {
    name, type: 'text', required: true, unique: true,
    defaultValue: () => (name === 'photoKey' ? 'team-' : 'work-') + randomUUID(),
    admin: { hidden: true },
    validate: (value: string | undefined | null) => value && /^[a-z0-9_-]+$/.test(value) ? true : 'Invalid gallery ID',
  }
}

export const Users: CollectionConfig = {
  slug: 'users',
  auth: true,
  versions: false,
  admin: { hidden: true, useAsTitle: 'email' },
  access: {
    admin: adminOnly,
    read: ({ req }) => req.user ? { id: { equals: req.user.id } } : false,
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  fields: [{ name: 'email', type: 'email', required: true, unique: true, admin: { readOnly: true } }],
}

export const Media: CollectionConfig = {
  slug: 'media', versions: false,
  admin: { group, useAsTitle: 'alt', defaultColumns: ['filename', 'alt', 'updatedAt'] },
  access: {
    ...manageGallery,
    // A filename constraint makes Payload load the authorized document for
    // Cloud storage. A blanket true triggers a second, library-level read.
    read: args => args.isReadingStaticFile && typeof args.data?.filename === 'string'
      ? { filename: { equals: args.data.filename } }
      : adminOnly(args),
  },
  upload: {
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'],
    pasteURL: false,
  },
  hooks: {
    beforeDelete: [async ({ id, req }) => {
      const [works, people] = await Promise.all([
        req.payload.count({ collection: 'works', req, overrideAccess: true, where: { image: { equals: id } } }),
        req.payload.count({ collection: 'people', req, overrideAccess: true, where: {
          or: [{ photo: { equals: id } }, { avatar: { equals: id } }],
        } }),
      ])
      if (works.totalDocs || people.totalDocs) {
        throw new APIError('Replace this image on its work or profile before deleting it.', 400)
      }
    }],
  },
  fields: [
    { name: 'alt', type: 'text', label: 'Alternative text', required: true },
    { name: 'sourcePath', type: 'text', unique: true, hidden: true },
  ],
}

export const People: CollectionConfig = {
  slug: 'people', versions: false, access: manageGallery,
  labels: { singular: 'Person', plural: 'People' },
  admin: { group, useAsTitle: 'name', defaultColumns: ['name', 'photo', 'role', 'livesIn'] },
  defaultSort: 'position',
  hooks: {
    beforeDelete: [async ({ id, req }) => {
      const { totalDocs } = await req.payload.count({ collection: 'works', req, overrideAccess: true, where: {
        or: [{ by: { equals: id } }, { team: { in: [id] } }],
      } })
      if (totalDocs) throw new APIError('Reassign this person’s credits before deleting them.', 400)
    }],
  },
  fields: [
    {
      name: 'name', type: 'text', required: true,
      admin: { description: 'This name also sets the team page address.' },
      validate: (value: string | undefined | null) => value && slugify(value) ? true : 'Include a letter from A to Z or a number.',
    },
    {
      name: 'slug', type: 'text', unique: true, admin: { hidden: true },
      hooks: { beforeChange: [({ siblingData, value }) => siblingData.name ? slugify(siblingData.name) : value] },
    },
    { type: 'row', fields: [
      { name: 'role', label: 'Job title', type: 'text' },
      { name: 'teamName', label: 'Team', type: 'text' },
      { name: 'livesIn', type: 'text', label: 'Lives in' },
    ] },
    { name: 'listening', type: 'text', label: 'Currently listening' },
    { name: 'favoriteMovie', type: 'text', label: 'Favorite movie' },
    { name: 'photo', type: 'upload', relationTo: 'media', label: 'Team cutout', required: true },
    { name: 'photoTitle', type: 'text', label: 'Photo caption', required: true },
    { name: 'avatar', type: 'upload', relationTo: 'media', admin: { position: 'sidebar' } },
    position,
    galleryKey('photoKey'),
  ],
}

export const Works: CollectionConfig = {
  slug: 'works', versions: false, access: manageGallery,
  admin: { group, useAsTitle: 'title', defaultColumns: ['title', 'image', 'by', 'folder', 'code'] },
  defaultSort: 'position',
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'image', type: 'upload', relationTo: 'media', required: true },
    { name: 'description', type: 'textarea' },
    { name: 'by', label: 'Submitted by', type: 'relationship', relationTo: 'people', required: true },
    { name: 'team', label: 'Credits', type: 'relationship', relationTo: 'people', hasMany: true },
    {
      name: 'folder', label: 'Category', type: 'select', required: true,
      options: [
        { value: 'images_archive', label: 'Inspiration' },
        { value: 'images_work', label: 'Work' },
        { value: 'images_play', label: 'Play' },
      ],
      admin: { position: 'sidebar' },
    },
    { name: 'code', type: 'text', required: true, unique: true, admin: { position: 'sidebar', placeholder: 'FD 086' } },
    position,
    galleryKey('workKey'),
  ],
}

export const About: GlobalConfig = {
  slug: 'about', versions: false, access: { read: adminOnly, update: adminWrite },
  label: 'About panel',
  admin: { group },
  fields: [
    { name: 'intro', type: 'textarea', required: true, defaultValue: about.intro },
    { name: 'philosophy', label: 'Who we are', type: 'textarea', required: true, defaultValue: about.philosophy },
    { name: 'history', type: 'textarea', required: true, defaultValue: about.history },
    { name: 'positions', label: 'Open roles', type: 'textarea', required: true, defaultValue: about.positions },
  ],
}
