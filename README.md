# Stillpoint

A client-side Markdown reader with a rapid serial visual presentation (RSVP) player, plus an Obsidian plugin that uses the same engine. Open a document, click any word to set your place, and press Play. The pop-up shows one word at a time, anchored on the letter closest to its middle so that letter stays fixed on the center reticle.

Formatting comes with the word: bold stays bold, italics stay italic, inline code stays monospaced, strikethrough stays struck, and headings wear a badge inside an accent border. Files never leave the browser.

## Layout

- `packages/core` — shared tokenizer, pivot math, timing, heading colors, and Obsidian preprocessing
- `src` — Next.js reader
- `standalone` — single-file web build
- `plugin` — Obsidian plugin (desktop and mobile)

## Run the web app

```bash
npm install
npm run dev
```

The app is served at [http://127.0.0.1:47281](http://127.0.0.1:47281).

```bash
npm test
npm run lint
npm run typecheck
```

## One HTML file

`npm run build:standalone` writes `dist-standalone/stillpoint.html`. That file contains the script, styles, and fonts. Open it directly from a file manager, or with `file://`, on a laptop or phone. No local server and no network fonts are required.

```bash
npm run build:standalone
npm run verify:standalone
```

## Reading

- Open a `.md`, `.markdown`, `.txt`, or `.epub` file, drop one on the page, or paste Markdown.
- An EPUB plays as soon as the first chapter is ready. Chapter list, rewind, and forward cross chapter boundaries. The place in each book is remembered in this browser.
- The built-in sample loads on a first visit so you can try the player immediately.
- Click a word in the page to move the reading position. The current word is highlighted when playback is paused.
- Play opens the speed-reading pop-up. Speed runs from 150 to 1000 words per minute and starts at 300.
- Smart pauses hold a little longer on commas, sentence endings, paragraph breaks, headings, and long words.
- Click or tap the word box to play or pause. That click does not double-fire with Space.

### Keyboard shortcuts in the pop-up

| Key | Action |
| --- | --- |
| Space | Play / pause |
| ← / → | Previous / next word |
| Shift + ← / → | Previous / next sentence |
| Alt + ← / → | Back / forward 10 words |
| ↑ / ↓ | Speed ± 25 WPM |
| Esc | Close the pop-up |

## Obsidian plugin

`npm run build:plugin` writes `plugin/main.js` and refreshes `plugin/styles.css` next to `plugin/manifest.json`. The bundle talks to the Obsidian API only. It does not use Node.

Install steps, including phone vaults and GitHub releases, are in [plugin/README.md](plugin/README.md).
