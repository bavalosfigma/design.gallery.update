# Figma.Design gallery

The gallery opens on the original scattered canvas. Each work can be picked up, moved, stacked or turned over to read its contributor’s note.

## Handle the pieces

- Drag a piece onto another to stack them. Drag an exposed corner to pull one out. Shift-drag moves a whole pile.
- Press and hold a piece, click its flip icon or press **F** over it to turn it over. Click the note to turn it back or the name to see that person’s work.
- Click the front to open the existing detail view. Escape closes it.
- Drag a gap to pan, or hold Space to pan from a piece. A wheel, trackpad and arrow keys also pan. Pause near the edge while carrying a piece to move across the canvas.
- From the keyboard, focus a work with Tab. Press **M** to pick it up, move with the arrows, and press **M** to drop. Escape cancels the move.
- Use **⌘/Ctrl Z** to undo, **Shift ⌘/Ctrl Z** to redo, or **R** to reset the current arrangement. The **?** menu includes touch controls for undo and reset.
- **Shift A** switches between scattered and organized views. Switching back restores the pile positions and sides. Each collection keeps its own temporary arrangement while its canvas is open. Reloading starts fresh.

The Team portraits and organized grid retain their original browsing gestures.

## Run locally

The gallery images and fonts are included in this checkout.

```bash
npm install
npm run dev
```

The dev server runs at http://localhost:5174/.

## Edit content

Copy and entries live in `content/site.json`, same shape as the archive: `panel`, `categories`, `grid`, and `contributors`.

## Canvas cursors

Run `npm run dev` or `npm run build && npm run preview`. Open the same collection in two side-by-side windows and move over the wall. Guests see one another’s cursors. Try panning or switching one window to Auto layout with **Shift+A**. Points on a work follow the image across layouts.

- Up to two designer bots visit visible pieces when you’re alone. One other active cursor leaves room for one bot. With two or more other active cursors, the bots leave. The **Bot** label distinguishes simulated visits from guests. Reduced motion disables bots.
- Designers come from the work’s `by` and `team` credits and the gallery’s team roster. Bots run locally and never count as visitors.
- The relay shares a temporary guest ID, collection, tool and coordinates, plus a work ID or grid width for positioning. A cursor disappears on leave or after 12 seconds without activity. The relay stores nothing on disk.

Run `npm run test:cursors` to check the relay.

### Hosting

The dev and preview servers include the WebSocket relay at `/api/cursors`. For a production build, proxy that path to a single instance of `npm run cursors` with WebSocket upgrades enabled. Set `CURSOR_ORIGIN` to the exact public gallery origin, including the scheme and any nonstandard port, without a path or trailing slash. The relay uses `PORT` (default 8787) and keeps up to 64 connections in memory per process.

GitHub Pages serves static files. To share cursors across devices, host the relay separately over TLS, set the repository Actions variable `VITE_CURSOR_URL` to its public WebSocket URL (for example, `wss://cursors.example.org/api/cursors`), then rebuild Pages. Without this setting, the Pages build shares cursors only between same-origin windows in the same browser using `BroadcastChannel`. Designer bots still work independently.
