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

Copy and entries live in `content/site.json`, same shape as the archive: `panel`, `categories`, `grid`, and `contributors`.

## Canvas cursors

Run `npm run dev` or `npm run build && npm run preview`. Open the same collection in two side-by-side windows. Move across the wall, pan or switch one window to Auto layout with **Shift+A**. A cursor over an artwork follows the same spot across layouts.

- Linger by a work for 450 ms or focus it with the keyboard. Its designer glides in and types a note. Open the work for a second note, a reply and a gesture around a detail. The original lines and focal points live in `content/cursor-notes.json`, keyed by work ID.
- Hold **H** or wiggle your pointer to offer a high-five to a designer. Try it with another visitor by raising both hands near each other on the wall or inside the same artwork.
- Up to two extra designers visit visible pieces when you’re alone. One other active visitor leaves room for one bot. With two or more other visitors the bots leave. These visits use the work’s credits and team roster, carry a **Bot** label and run locally. Reduced motion disables these visits.
- The relay shares a temporary guest ID, collection or artwork, cursor tool, position and raised-hand state. The **?** menu lets visitors opt into sharing their city for this page. The browser resolves the city locally using the bundled [GeoNames](https://download.geonames.org/export/dump/) place list. Only the city label leaves the browser. A cursor disappears on leave or after 12 seconds of inactivity. The relay stores nothing on disk.

Run `npm run test:cursors` to check the relay.

### Hosting

The dev and preview servers include the WebSocket relay at `/api/cursors`. For a production build, proxy that path to a single instance of `npm run cursors` with WebSocket upgrades enabled. Set `CURSOR_ORIGIN` to the exact public gallery origin, including the scheme and any nonstandard port, without a path or trailing slash. The relay uses `PORT` (default 8787) and keeps up to 64 connections in memory per process.

GitHub Pages serves static files. To share cursors across devices, host the relay separately over TLS, set the repository Actions variable `VITE_CURSOR_URL` to its public WebSocket URL (for example, `wss://cursors.example.org/api/cursors`), then rebuild Pages. Without this setting, the Pages build shares cursors only between same-origin windows in the same browser using `BroadcastChannel`. Designer bots still work independently.
