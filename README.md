# Figma.Design gallery

The gallery opens on the original scattered canvas. Each work can be picked up, moved, stacked or turned over to read its contributor’s note.

## Handle the pieces

- Press **G** or tap the magnet to enable magnetic stacking. Drag near another piece and watch for the yellow outline. Press **G** again for free placement, even mid-drag. Start a drag with **Option/Alt** held to bypass magnetism once.
- Drag an exposed corner to pull one piece out. **Shift-drag** carries a whole pile. Hover a pile and press **S** to fan it out.
- Press and hold a piece, click its flip icon or press **F** over it to turn it over. Click the note to turn it back or the name to see that person’s work.
- Click the front to open the existing detail view. Escape closes it.
- Drag a gap to pan, or hold Space to pan from a piece. Arrow keys and horizontal scrolling also pan. Pause near the edge while carrying a piece to move across the canvas.
- From the keyboard, focus a work with Tab. Press **M** to pick it up, move with the arrows, and press **M** to drop. Escape cancels the move.
- Zoom with a mouse wheel, a trackpad pinch or two fingers on the canvas. Zoom all the way out in the unfiltered Gallery and linger for a few seconds. Tap the canvas, zoom in or press Escape to return.
- Use **⌘/Ctrl Z** to undo, **Shift ⌘/Ctrl Z** to redo, or **R** to reset works you last changed. Another guest's edit retires any undo steps that would overwrite it. The **?** menu includes controls for undo and reset.
- **Shift A** switches between scattered and organized views. Switching back restores the camera and shows any changes to the piles while you were away.

The Team portraits and organized grid retain their original browsing gestures.

## Run locally

The gallery images and fonts are included in this checkout.

```bash
npm install
npm run dev
```

The dev server defaults to [the gallery](http://localhost:5174/). Try [two canvases in one window](http://localhost:5174/together.html) to open two live sessions in the same room. Hover a pane to direct **G** to that canvas.

## Edit content

Copy and entries live in `content/site.json`, same shape as the archive: `panel`, `categories`, `grid`, and `contributors`.

## Shared canvas

Run `npm run dev` or `npm run build && npm run preview`. Each Gallery collection has a separate room. Visitors in the same room see live cursors, lifts, flips, drops and stack order. You can pan, zoom and switch layouts independently.

- The location shown to others defaults to the city in your browser's time zone. This may differ from your city. Open **?** and select the underlined location to change it for this session. Clear the field to restore the suggestion. Both panes can have different labels. The browser never requests precise coordinates.
- Hover a changed piece or press **H** to see the last action, location and previous position. The trail retains the location at the time of the move. Only the latest change per piece is retained.
- While someone carries a pile, its pieces are reserved together. Cancelling or disconnecting restores the last drop. A hold expires after six seconds without updates. Idle cursors disappear after 12 seconds.
- The relay keeps temporary IDs, location labels, pointer positions and each room’s arrangement in memory. Reloading joins with a new identity and receives the current arrangement. Empty rooms expire after 30 minutes. Restarting the relay clears all rooms.
- For a simulated cursor demo, add `?bots=1` before the URL hash. Labeled bots only move local cursors and never handle objects. Reduced motion disables them.

Run `npm run test:cursors` to check the relay and stacking behavior.

### Hosting

The dev and preview servers include the WebSocket relay at `/api/cursors`. For a production build, proxy that path to a single instance of `npm run cursors` with WebSocket upgrades enabled. Set `CURSOR_ORIGIN` to the exact public gallery origin, including the scheme and any nonstandard port, without a path or trailing slash. The relay uses `PORT` (default 8787) and keeps up to 64 connections in memory per process.

GitHub Pages serves static files. To share stacks and cursors, host the relay separately over TLS, set the repository Actions variable `VITE_CURSOR_URL` to its public WebSocket URL (for example, `wss://cursors.example.org/api/cursors`), then rebuild Pages. Without this setting, pieces stay local and the Pages build shares only cursors between same-origin windows using `BroadcastChannel`.
