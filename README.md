# Figma.Design gallery

The same archive — intro, history, alumni, and every work — hung as a wall you move around, instead of a grid.

The about column sits on the **right** and is **2 of 8** columns. The wall uses the other six. Item pages and personal pages open in that same right-hand column, in place of the about text.

## Move around

- Click and drag anywhere on the wall, including the works, to pan.
- A trackpad or mouse wheel pans as well.
- Click a work to open it on the right. Click a name to open that person’s page.
- Click the empty wall, or **← About**, to come back.
- Arrow keys nudge the wall.

## Run locally

Image and font files are shared with the sibling `design.archive` repo (symlinked `public/` and `fonts/`).

```bash
npm install
npm run dev
```

The dev server runs at http://localhost:5174/.

## Edit content

The standalone preview and GitHub Pages use `content/site.json` and `content/team.json`.

To manage works, people, images and the About panel in Payload, follow the [CMS setup guide](cms/README.md). The optional CMS build serves the gallery at `/` and the admin at `/admin`.
