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

## Canvas cursors

Run `npm run dev` or `npm run build && npm run preview`. Open the same collection in two side-by-side windows and move over the wall. Guests see one another’s cursors. Try panning or switching one window to Auto layout with **Shift+A**. Points on a work follow the image across layouts.

- Up to two designer bots visit visible pieces when you’re alone. One other active cursor leaves room for one bot. With two or more other active cursors, the bots leave. The **Bot** label distinguishes simulated visits from guests. Reduced motion disables bots.
- Designers come from the work’s `by` and `team` credits and the gallery’s team roster. Bots run locally and never count as visitors.
- The relay shares a temporary guest ID, collection, tool and coordinates, plus a work ID or grid width for positioning. A cursor disappears on leave or after 12 seconds without activity. The relay stores nothing on disk.

Run `npm run test:cursors` to check the relay.

### Hosting

The dev and preview servers include the WebSocket relay at `/api/cursors`. For a production build, proxy that path to a single instance of `npm run cursors` with WebSocket upgrades enabled. Set `CURSOR_ORIGIN` to the exact public gallery origin, including the scheme and any nonstandard port, without a path or trailing slash. The relay uses `PORT` (default 8787) and keeps up to 64 connections in memory per process.

GitHub Pages serves static files. To share cursors across devices, host the relay separately over TLS, set the repository Actions variable `VITE_CURSOR_URL` to its public WebSocket URL (for example, `wss://cursors.example.org/api/cursors`), then rebuild Pages. Without this setting, the Pages build shares cursors only between same-origin windows in the same browser using `BroadcastChannel`. Designer bots still work independently.
