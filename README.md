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
