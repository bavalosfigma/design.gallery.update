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

The gallery includes the artwork and fonts under `public/` and `fonts/`.

```bash
npm install
npm run dev
```

The dev server runs at http://localhost:5174/.

## Edit content

Copy and entries live in `content/site.json`, same shape as the archive: `panel`, `categories`, `grid`, and `contributors`.

## Canvas cursors

Run `npm run dev` or `npm run build && npm run preview`. Open the same collection in two side-by-side windows. Move across the wall, pan or switch one window to Auto layout with **Shift+A**. A cursor over an artwork follows the same spot across layouts.

- Press **backslash** (`\`) over the wall or an open artwork to start a live cursor chat. Other people in that view see the current bubble as you type. Each bubble fits 52 characters. **Enter** leaves it visible for four seconds. **Escape** clears it immediately. An idle editor closes after ten seconds.
- Linger near a work for 450 ms, focus it with the keyboard, or open it to occasionally hear from its designer. Each eligible interaction has a one-in-eight chance of starting a scripted chat, with at least 45 seconds between chats in that tab. Live chat takes priority. Original notes and focal points live in `content/cursor-notes.json`.
- Hold **H** or wiggle your pointer to offer a high-five. Try it with another visitor by raising both hands near each other on the wall or inside the same artwork.
- When you're alone, up to two simulated cursors visit visible works. They usually show a city. Roughly one in five eligible visits features a credited team member, with at most one at a time. One active visitor leaves room for one simulated cursor. Two or more visitors clear both. These visits run locally and respect reduced motion.
- Live visitors have temporary IDs. The **?** menu lets them opt into sharing a city for this page. The browser resolves it locally with the bundled [GeoNames](https://download.geonames.org/export/dump/) place list. Geographic coordinates stay on the device.

Run `npm run test:cursors` to check both relay implementations.

### Figma Cloud

The gallery's Payload build (`vite build --mode cms`) exchanges current cursor snapshots through its own `POST /api/cursors` Next.js route. The route uses Payload's existing private key-value store so separate function instances see the same visitors. Each tab replaces its current cursor, including its optional city and current message. No conversation history is appended. Normal exits delete the key. Disconnected visitors expire from results after 12 seconds, and subsequent requests clean up abandoned keys.

Build and deploy from the checkout that also has the Payload admin and its existing Figma Cloud project link. Run `npm run deploy:staging` there. A merge to the standalone gallery repository does not redeploy the CMS. No external relay URL is needed for the CMS build.

### WebSockets and static previews

The dev and preview servers include the WebSocket relay at `/api/cursors`. For a production build, proxy that path to a single instance of `npm run cursors` with WebSocket upgrades enabled. Set `CURSOR_ORIGIN` to the exact public gallery origin, including the scheme and any nonstandard port, without a path or trailing slash. The relay uses `PORT` (default 8787) and keeps up to 64 connections in memory per process.

GitHub Pages serves static files. To share cursors across devices, host the relay separately over TLS, set the repository Actions variable `VITE_CURSOR_URL` to its public WebSocket URL (for example, `wss://cursors.example.org/api/cursors`), then rebuild Pages. Without this setting, the Pages build shares cursors only between same-origin windows in the same browser using `BroadcastChannel`. Designer bots still work independently.
