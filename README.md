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
- **Local only** — no account, no sync, no telemetry. Data sits in your OS app-data folder. The single network call it can make is the update check, which you can turn off.
- **Update check** — asks the GitHub Releases API whether a newer version exists and offers a one-click jump to the download page.
- **No native dependencies** — pure Electron plus Node's standard library, so it builds on all three platforms without a toolchain.

## Screenshottable bits

| Area | What you get |
| --- | --- |
| History list | Type icon, two-line preview, image thumbnails, relative time, size, copy count |
| Row actions | Copy, pin, open link, show in folder, delete |
| Settings sheet | Retention, capture toggles, global shortcut, poll interval, max items, size cap, theme, launch at login |

## Install

### Installer (recommended)

Grab the latest build for your platform from [Releases](https://github.com/Loseless02/Vault/releases/latest).

### From npm

```bash
npx clip-vault
```

Or install it for good:

```bash
npm install -g clip-vault
clip-vault
```

Electron is a peer dependency, so npm fetches it alongside the package on first install. Pass `--hidden` to start straight into the tray.

### From source

```bash
git clone https://github.com/Loseless02/Vault.git
cd Vault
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

## Updates

**Settings → Updates → Check for updates** asks `api.github.com` for this repository's latest release tag and compares it with the running version. If something newer exists, a **Download** button opens the release page in your browser — ClipVault never downloads or installs anything itself.

The automatic daily check is on by default and can be turned off in the same panel. The request is an anonymous `GET`, carries only a `User-Agent`, and sends nothing about you or your clipboard.

## Running hidden

Pass `--hidden` to start straight into the tray with no window:

```bash
ClipVault.exe --hidden
```

That is exactly what the **Start in the background** setting registers with the OS on Windows and Linux. On macOS the app is already Dock-less, and the hidden decision is taken from `wasOpenedAtLogin`.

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
| Check for updates | on | One anonymous request a day to the GitHub Releases API. Turn it off for a fully offline app. |
| Start at login | off | Registers the installed app with the OS. Packaged builds only. |
| Start in the background | on | Only applies with start-at-login. Launches straight to the tray with no window. |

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
│   ├── autostart.js          per-platform start-at-login and hidden launch
│   ├── updater.js            GitHub release check and version comparison
│   └── icon.js               draws the app/tray icon as a PNG at runtime
├── preload/preload.js        the only bridge to the renderer (contextIsolation on)
└── renderer/                 the UI: index.html, styles.css, renderer.js

bin/clip-vault.js             npm entry point; spawns Electron against src/
```

Electron exposes no cross-platform clipboard-change event, so the watcher polls. Each read is hashed, and an unchanged hash costs nothing. Re-copying something already in history moves it back to the top instead of duplicating it.

The renderer runs with `contextIsolation: true`, `nodeIntegration: false` and a strict CSP; it can only call the handful of functions listed in `preload.js`.

## Privacy

ClipVault records what you copy, which will at some point include passwords, tokens and other secrets. It writes to your local disk only, and the only thing it ever sends anywhere is an anonymous version query to the GitHub Releases API — which you can disable. Your clipboard contents never leave the machine. The history file is not encrypted, though. Use **Pause capture** (tray menu or the pause button) before copying credentials, or keep retention at 24 hours.

## Known platform notes

- **Autostart:** enable it in Settings, in an **installed** build — a dev run (`npm start`) deliberately registers nothing, since its executable path is Electron's, not yours. Windows and macOS get a real login item; on Linux ClipVault writes `~/.config/autostart/clipvault.desktop` itself, because Electron's login-item API does not cover Linux. Turning the setting off removes the entry.
- **Linux:** file capture depends on your desktop publishing `text/uri-list` or `x-special/gnome-copied-files`. GNOME, KDE and XFCE do; some minimal window managers do not. Text and images always work.
- **macOS:** the app is a tray app (`LSUIElement`), so it does not appear in the Dock. Unsigned builds need a right-click → Open on first launch.
- **Wayland:** global shortcuts may be intercepted by the compositor; set your own binding in settings if the default does nothing.

## Publishing

Tagging a `v*` commit runs the release workflow: it builds installers on all three platforms and, if an `NPM_TOKEN` secret is present, publishes the package to npm.

Manually:

```bash
npm version minor
npm publish
git push --follow-tags
```

`npm pack --dry-run` shows exactly what ships — `src/`, `bin/`, the icon, README and LICENSE, about 30 kB.

## Code signing

Release builds here are unsigned. To sign your own:

- **Windows:** set `CSC_LINK` and `CSC_KEY_PASSWORD` to your `.pfx` and its password.
- **macOS:** set `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID`, then add `"notarize": true` under `build.mac`.

## License

MIT — see [LICENSE](LICENSE).
