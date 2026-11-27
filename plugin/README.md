# Stillpoint for Obsidian

Speed-read the note you already have open. Stillpoint shows one word at a time, locked to the letter closest to its middle. Bold, italic, inline code, strikethrough, and headings stay visible. The plugin runs on Obsidian desktop and mobile (`"isDesktopOnly": false`).

It uses the same tokenizer, pivot math, and timing engine as the standalone web app.

## Install from a release

1. Download `stillpoint-obsidian-plugin.zip` from the GitHub release, or download `manifest.json`, `main.js`, and `styles.css` separately.
2. Unzip those three files into your vault at `.obsidian/plugins/stillpoint/`.
3. Restart Obsidian if it was open.
4. Open **Settings → Community plugins**, turn community plugins on if needed, and enable **Stillpoint**.

The folder must be named `stillpoint`, matching the `id` in `manifest.json`.

### Desktop

The vault is a normal folder. Copy the three files into `<vault>/.obsidian/plugins/stillpoint/`. Reload Obsidian with `Ctrl/Cmd+R`, then enable the plugin.

### Mobile

Obsidian Mobile reads the same vault folder.

- **iPhone or iPad:** in the Files app, open the vault (iCloud, Obsidian Sync folder, or the folder you copied onto the device) and put the three files in `.obsidian/plugins/stillpoint/`.
- **Android:** use the system file manager or a sync app and put the three files in the vault's `.obsidian/plugins/stillpoint/` directory.

Force-close Obsidian, open it again, and enable **Stillpoint** under Community plugins. The plugin does not require a desktop-only API.

### From a GitHub release

On the repository's Releases page, attach:

- `stillpoint-obsidian-plugin.zip` (the three runtime files at the root of the archive)
- `manifest.json`, `main.js`, and `styles.css` if you also want them as separate assets

`versions.json` stays in the repository so a community-plugin listing can map plugin version `1.0.0` to Obsidian `1.4.0`. It does not need to be copied into the vault.

## Use it

- Ribbon icon **Speed-read current note** opens the active Markdown note.
- Command palette:
  - `Speed-read current note`
  - `Speed-read from cursor`
  - `Speed-read selection`
- Right-click or long-press selected text and choose **Speed-read selection**.

The player keeps a fixed-height word box, a red pivot locked to the center ticks, a 3 px heading border, and a reserved heading badge. Click or tap the word to play or pause. The speed slider runs from 150 to 1000 words per minute in steps of 25 and updates during playback without jumping to another word.

| Key | Action |
| --- | --- |
| Space | Play / pause |
| ← / → | Previous / next word |
| Shift + ← / → | Previous / next sentence |
| Alt + ← / → | Back / forward 10 words |
| ↑ / ↓ | Speed ± 25 WPM |
| R | Restart from the first word |
| Esc | Close |

## Settings

Open **Settings → Stillpoint**.

- Default speed (150–1000, default 300)
- Heading highlight, 16 swatches, default electric blue `#007BFF`
- Smart punctuation pauses
- Long-word pauses
- Skip YAML frontmatter
- Clean Obsidian links and embeds

With cleanup on (the default), a leading `---` frontmatter block is removed, `[[Page|Alias]]` is read as `Alias`, `[[Page]]` is read as `Page`, image and media embeds such as `![[diagram.png]]` are dropped, and `%% comments %%` are removed. Text inside code spans and fenced code blocks is left alone.

## Build

From the repository root:

```bash
npm install
npm run build:plugin
```

That produces `plugin/main.js` and copies `plugin/src/styles.css` to `plugin/styles.css`. Package the vault files with:

```bash
cd plugin && zip -j stillpoint-obsidian-plugin.zip manifest.json main.js styles.css
```

`-j` keeps the three files at the root of the zip so they unzip directly into `.obsidian/plugins/stillpoint/`.
