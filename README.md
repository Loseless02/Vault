# ClipVault

A minimal clipboard history app for **Windows, macOS and Linux**. It captures everything you copy — text, links, rich text, images, files and folders — and keeps it for **24 hours, 1 week or 1 month**, whichever you pick in settings. Everything stays on your machine.

<p align="center">
  <img src="assets/icon.png" width="96" alt="ClipVault icon" />
</p>

## Features

- **Captures everything copyable** — plain text, URLs, colours, rich text/HTML, screenshots and images, and file/folder selections from Explorer, Finder or your Linux file manager.
- **Retention you choose** — 24 hours, 1 week or 1 month. Expired items are deleted automatically once a minute.
- **Paste it back as the real thing** — copying a file entry puts actual file references on the clipboard, so pasting into a file manager copies the files, not their paths.
- **Pin what matters** — pinned items ignore the retention window and never expire.
- **Instant search and filters** — search across everything, or narrow to text, links, images or files.
- **Lives in the tray** — closing the window hides it; a global shortcut (`Ctrl/Cmd+Shift+V`) brings it back.
- **Local only** — no account, no sync, no telemetry, no network calls. Data sits in your OS app-data folder.
- **No native dependencies** — pure Electron plus Node's standard library, so it builds on all three platforms without a toolchain.

## Screenshottable bits

| Area | What you get |
| --- | --- |
| History list | Type icon, two-line preview, image thumbnails, relative time, size, copy count |
| Row actions | Copy, pin, open link, show in folder, delete |
| Settings sheet | Retention, capture toggles, global shortcut, poll interval, max items, size cap, theme, launch at login |

## Install & run from source

```bash
git clone https://github.com/<you>/clipvault.git
cd clipvault
npm install
npm start
```

`npm run dev` starts it with DevTools open.

## Build installers

```bash
npm run dist:win     # NSIS installer + portable .exe
npm run dist:mac     # dmg + zip (x64 and arm64)
npm run dist:linux   # AppImage + deb
```

Output lands in `dist/`. Builds are unsigned; see [Code signing](#code-signing).

## Smoke test

```bash
npx electron scripts/smoke.js
```

Runs against a throwaway data folder: captures text, a link, a colour, an image and a file/folder selection, checks de-duplication, retention pruning and settings persistence, renders the real UI, and writes screenshots to `scratch/`. It writes to your real system clipboard while it runs, so expect your current clipboard contents to be replaced.

## Keyboard

| Key | Action |
| --- | --- |
| `Ctrl/Cmd+Shift+V` | Show or hide the window (configurable) |
| `/` | Focus search |
| `↑` / `↓` | Move through history |
| `Enter` | Copy the selected item |
| `Delete` | Delete the selected item |
| `Esc` | Clear search, then close settings, then hide the window |

## Settings

| Setting | Default | Notes |
| --- | --- | --- |
| Keep history for | `24 hours` | `24h`, `1w` or `1m`. Pinned items are exempt. |
| Capture text / images / files | all on | Turn off any category you do not want recorded. |
| Global shortcut | `Ctrl+Shift+V` (`Cmd+Shift+V` on macOS) | Any Electron accelerator; empty disables it. |
| Poll interval | `600 ms` | How often the clipboard is checked. 200–5000 ms. |
| Max items | `5000` | Oldest unpinned entries are dropped past this. |
| Skip items over | `25 MB` | Guards against huge images or pastes. |
| Appearance | `System` | System, light or dark. |
| Start at login | off | Applies to packaged builds only. |

## Where the data lives

| Platform | Path |
| --- | --- |
| Windows | `%APPDATA%\ClipVault` |
| macOS | `~/Library/Application Support/ClipVault` |
| Linux | `~/.config/ClipVault` |

`history.json` holds the metadata, `blobs/` holds captured images as PNG, `settings.json` holds your preferences. **Settings → Open data folder** takes you straight there. Deleting that folder resets the app.

## How it works

```
src/
├── main/
│   ├── main.js               window, tray, global shortcut, IPC, retention timer
│   ├── clipboard-watcher.js  polls the clipboard, classifies and de-duplicates
│   ├── store.js              JSON history + PNG blob storage, pruning
│   ├── settings.js           defaults, validation, persistence
│   └── icon.js               draws the app/tray icon as a PNG at runtime
├── preload/preload.js        the only bridge to the renderer (contextIsolation on)
└── renderer/                 the UI: index.html, styles.css, renderer.js
```

Electron exposes no cross-platform clipboard-change event, so the watcher polls. Each read is hashed, and an unchanged hash costs nothing. Re-copying something already in history moves it back to the top instead of duplicating it.

The renderer runs with `contextIsolation: true`, `nodeIntegration: false` and a strict CSP; it can only call the handful of functions listed in `preload.js`.

## Privacy

ClipVault records what you copy, which will at some point include passwords, tokens and other secrets. It writes to your local disk only and never sends anything anywhere — but the history file is not encrypted. Use **Pause capture** (tray menu or the pause button) before copying credentials, or keep retention at 24 hours.

## Known platform notes

- **Linux:** file capture depends on your desktop publishing `text/uri-list` or `x-special/gnome-copied-files`. GNOME, KDE and XFCE do; some minimal window managers do not. Text and images always work.
- **macOS:** the app is a tray app (`LSUIElement`), so it does not appear in the Dock. Unsigned builds need a right-click → Open on first launch.
- **Wayland:** global shortcuts may be intercepted by the compositor; set your own binding in settings if the default does nothing.

## Code signing

Release builds here are unsigned. To sign your own:

- **Windows:** set `CSC_LINK` and `CSC_KEY_PASSWORD` to your `.pfx` and its password.
- **macOS:** set `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID`, then add `"notarize": true` under `build.mac`.

## License

MIT — see [LICENSE](LICENSE).
