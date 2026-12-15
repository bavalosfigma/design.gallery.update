# Figma.Design gallery

The same archive — intro, history, alumni, and every work — hung as a wall you move around, instead of a grid.

The about column sits on the **right** and is **2 of 8** columns. The wall uses the other six. Item pages and personal pages open in that same right-hand column, in place of the about text.

## Move around

- Click and drag anywhere on the wall, including the works, to pan.
- On Gallery, scroll vertically or pinch to zoom around the pointer or gesture midpoint. Horizontal scrolling pans. Zoom stops at the configured limits.
- On Team, scroll or drag to pan; zoom is disabled.
- In Gallery, press **Shift+T** or choose **Timeline** under **? → Prototype**. Drag or scroll sideways to browse the current collection by date. Toggle again to return to your previous layout and zoom.
- Timeline labels distinguish creation, publication, release and capture dates. “Sample date” marks fictional dates used for this prototype. Replace each sample with its date, kind and source in `content/chronology.json` when known.
- Hold **H** or wiggle your mouse from side to side to raise a hand on Gallery or Team. Bring two raised hands together for a high-five. When you're alone, a simulated visitor can meet you.
- **Shift+A** opens Auto layout, where the wheel scrolls the grid. Press it again to restore the previous view.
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

Open the same Gallery or Team canvas in two windows to try live cursors. Pan independently (Gallery also supports zoom). A pointer on a work follows that work across layouts. Profiles, detail pages and the side panel keep the normal system pointer.

- Your mouse arrow says **you**. Other visitors see a city derived from your browser’s time zone. This can differ from your current location. The app never requests device coordinates.
- When the canvas is quiet, up to two simulated visitors appear locally. Most show a city. Every fourth visit, starting with the third, shows a designer drawn from both the gallery credits and the team roster. Reduced motion disables these visits.
- The relay sends a temporary ID, collection, time-zone city and cursor position. A pointer disappears on leave or after 12 seconds of inactivity.

Run `npm run test:cursors` for the relay and `node --test tests/canvas-zoom.test.js` for gestures.

### Hosting

The dev and preview servers include the WebSocket relay at `/api/cursors`. For a production build, proxy that path to a single instance of `npm run cursors` with WebSocket upgrades enabled. Set `CURSOR_ORIGIN` to the exact public gallery origin, including the scheme and any nonstandard port, without a path or trailing slash. The relay uses `PORT` (default 8787) and keeps up to 64 connections in memory per process.

GitHub Pages serves static files. To share cursors across devices, host the relay separately over TLS, set the repository Actions variable `VITE_CURSOR_URL` to its public WebSocket URL (for example, `wss://cursors.example.org/api/cursors`), then rebuild Pages. Without this setting, the Pages build shares cursors only between same-origin windows in the same browser using `BroadcastChannel`. Designer bots still work independently.
