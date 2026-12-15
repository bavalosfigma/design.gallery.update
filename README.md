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

The gallery includes the artwork and fonts under `public/` and `fonts/`.

```bash
npm install
npm run dev
```

The dev server defaults to [the gallery](http://localhost:5174/). Try [two canvases in one window](http://localhost:5174/together.html) to open two live sessions in the same room. Hover a pane to direct **G** to that canvas.

## Canvas cursors

Run `npm run dev` or `npm run build && npm run preview`. Open the same collection in two side-by-side windows. Move across the wall, pan or switch one window to Auto layout with **Shift+A**. A cursor over an artwork follows the same spot across layouts.

- Press **backslash** (`\`) over the wall or an open artwork to start a live cursor chat. Other people in that view see the current bubble as you type. Each bubble fits 52 characters. **Enter** leaves it visible for four seconds. **Escape** clears it immediately. An idle editor closes after ten seconds.
- Linger near a work for 450 ms, focus it with the keyboard, or open it to occasionally hear from its designer. Each eligible interaction has a one-in-eight chance of starting a scripted chat, with at least 45 seconds between chats in that tab. Live chat takes priority. Original notes and focal points live in `content/cursor-notes.json`.
- Hold **H** or wiggle your pointer to offer a high-five. Try it with another visitor by raising both hands near each other on the wall or inside the same artwork.
- When you're alone, up to two simulated cursors visit visible works. They usually show a city. Roughly one in five eligible visits features a credited team member, with at most one at a time. One active visitor leaves room for one simulated cursor. Two or more visitors clear both. These visits run locally and respect reduced motion.
- Live visitors have temporary IDs. The **?** menu lets them opt into sharing a city for this page. The browser resolves it locally with the bundled [GeoNames](https://download.geonames.org/export/dump/) place list. Geographic coordinates stay on the device.

Run `npm run test:cursors` to check the relay and stacking behavior.

### Figma Cloud

The gallery's Payload build (`vite build --mode cms`) exchanges current cursor snapshots through its own `POST /api/cursors` Next.js route. The route uses Payload's existing private key-value store so separate function instances see the same visitors. Each tab replaces its current cursor, including its optional city and current message. No conversation history is appended. Normal exits delete the key. Disconnected visitors expire from results after 12 seconds, and subsequent requests clean up abandoned keys.

Build and deploy from the checkout that also has the Payload admin and its existing Figma Cloud project link. Run `npm run deploy:staging` there. A merge to the standalone gallery repository does not redeploy the CMS. No external relay URL is needed for the CMS build. In this build, people share cursors, chats and high-fives. Moving and stacking pieces stays local to each viewer.

### WebSockets and static previews

The WebSocket relay also shares lifts, flips, drops and stack order within each gallery collection. Pan, zoom and layout are independent for each visitor.

- Hover a changed piece or press **Shift+H** to see the last action, location and previous position. The location for moves defaults to the city in your browser’s time zone. Select the underlined label in **?** to change it for this session. Each move retains its label until the next change to that piece.
- While someone carries a pile, its pieces are reserved together. Cancelling or disconnecting restores the last drop. A hold expires after six seconds without updates. Idle cursors disappear after 12 seconds.
- The relay keeps the arrangement in memory. Reloading joins with a new identity and receives the current arrangement. Empty rooms expire after 30 minutes. Restarting the relay clears all rooms.

The dev and preview servers include the WebSocket relay at `/api/cursors`. For a production build, proxy that path to a single instance of `npm run cursors` with WebSocket upgrades enabled. Set `CURSOR_ORIGIN` to the exact public gallery origin, including the scheme and any nonstandard port, without a path or trailing slash. The relay uses `PORT` (default 8787) and keeps up to 64 connections in memory per process.

GitHub Pages serves static files. To share cursors across devices, host the relay separately over TLS, set the repository Actions variable `VITE_CURSOR_URL` to its public WebSocket URL (for example, `wss://cursors.example.org/api/cursors`), then rebuild Pages. Without this setting, pieces stay local and the Pages build shares cursors only between same-origin windows in the same browser using `BroadcastChannel`. Designer bots still work independently.

## Edit content

The standalone preview and GitHub Pages use `content/site.json` and `content/team.json`.

To manage works, people, images and the About panel in Payload, follow the [CMS setup guide](cms/README.md). The optional CMS build serves the gallery at `/` and the admin at `/admin`.
