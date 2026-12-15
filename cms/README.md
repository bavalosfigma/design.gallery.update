# Figma Design Gallery Admin

The optional CMS build serves the gallery and Payload together. On Figma Cloud staging, open `/admin` on the linked project’s domain.

Figma Cloud checks Okta before serving the site. In Payload, use **Log in with Figma** with a Figma account that has access to the project. The Figma plugin manages authentication, sessions, database connections and uploads. No separate Okta client or local password is needed.

## Profile access

After signing in, linked designers land on `/admin/profile`. They can choose a full-body sticker, edit its caption and personal details, and add or edit objects they submitted. The profile endpoint checks ownership and accepts only these fields. Job title and team are read-only here. A project viewer cannot save edits.

Gallery administrators can open **Admin → People** to visit any profile or change its job title and team. Administrators without a personal profile land on the dashboard. Unlinked accounts see instructions to request a link.

To test a designer’s experience, choose **View as designer** on your own profile or next to anyone in **People**. The preview uses the same post-login editor with that person’s sticker, details and objects. Changes and selected files stay in memory in the preview tab. **Reset** restores the original profile. **Exit preview** returns to the profile or directory. In preview, **Sign out** exits the preview and keeps your admin session active. The preview doesn't sign in as another account or test their access to Figma Cloud.

Provision access separately from the public catalog. In a trusted server script, use `identityKey` from `src/access.ts` with the account’s verified work email and the existing People document ID. The hidden `gallery-access` collection denies direct API and admin edits.

```ts
await payload.create({
  collection: 'gallery-access',
  overrideAccess: true,
  data: { identity: identityKey(email), personID: person.id, administrator: false },
})
```

Set `administrator` only for approved administrators. Remove the mapping to revoke gallery access. Keep rosters, work emails and mappings out of source control. The gallery seed does not assign permissions.

## Edit the gallery

- **Works** controls the image, title, category, description, code, submitter and credits. Lower position numbers come first.
- **People** combines a full-body sticker, job title, team and personal details. Renaming someone updates their page address and credits.
- **Media** stores original images and alternative text. Replace references before deleting an image or a credited person.
- **About panel** edits the introduction, studio description, history and hiring text.

Save a change in Payload and refresh the gallery. The CMS build reads a snapshot from `/api/gallery`. The bundled catalog is a fallback if the API cannot load. The standalone Vite preview and GitHub Pages use the bundled catalog.

## Develop against staging

Use Node 24.22.3 or another version supported by [the CMS package](package.json). From the repository root, install both packages on a fresh checkout.

```sh
npm ci
npm run setup:cms
```

The Figma CLI keeps the project link in the ignored `cms/.env`. If this checkout is already linked, skip initialization. On another machine, sign in to Figma staging and link the target project using its resource ID from Figma Cloud. Replace `<project-id>` with that ID.

```sh
cd cms
npx payloadcms-figma login --infra-env staging
npx payloadcms-figma init --infra-env staging --no-agent --id <project-id>
cd ..
```

Run `npm run dev:cms` from the repository root. The [local admin](http://127.0.0.1:3100/admin) and [local gallery](http://127.0.0.1:3100/) use the same Cloud data as staging. Edits persist on staging. For live frontend changes, run `npm run dev -- --mode cms` in a second terminal.

## Verify

```sh
npm --prefix cms test
npm --prefix cms run typecheck
npm run build:cms
```

With the production server running locally on port 3100, run `node cms/scripts/check-login.mjs` from the root to check the first HTML response. This catches an empty login page even when a browser could eventually fill it in.

The tests use an isolated catalog and simulated profile requests. The build prepares the Vite gallery, generates Payload types and the admin import map, then builds Next.js standalone with webpack so it can import the shared gallery files above this package. Run `npm run start:cms` to preview the build.

## Deploy to staging

Confirm the project linked in `cms/.env` before running `npm run deploy:staging` from the root. This rebuilds the app and uploads the server and static assets to that project. It replaces the gallery and admin on that staging domain.

For an empty staging project, run `npm --prefix cms run seed` to import the bundled gallery. The import skips existing IDs, including edited records. Rerunning it can restore intentionally deleted entries. The seed requires a linked staging environment. Never commit credentials or the CLI link file.
