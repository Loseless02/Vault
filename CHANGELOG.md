# Changelog

All notable changes to ClipVault are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Section headings used: **Added**, **Changed**, **Fixed**, **Removed**, **Security**.

## v2.0.0 - 2026-09-09

### Other

- Autostart fix 2 - now with new release ([`36908ff`](https://github.com/Loseless02/Vault/commit/36908ff61dce9d8209c0c3177a8fca741c53d819))

_13 files changed, 756 insertions(+), 31 deletions(-)_

## v1.3.0 - 2026-09-08

### Other

- Vault - İnitial commit 1.0 ([`5744546`](https://github.com/Loseless02/Vault/commit/57445466f93b593cbb821122e102869931d82578))

_10 files changed, 466 insertions(+), 31 deletions(-)_

## [Unreleased]

## [1.2.0] - 2026-09-07

### Added

- Update check in Settings. Asks the GitHub Releases API whether a newer version exists, shows a Download button that opens the release page, and marks the settings gear with a dot.
- Daily automatic update check, on by default and switchable off for a fully offline app.
- npm packaging: `bin/clip-vault.js` launcher, `files` whitelist, and a publish job that runs only when an `NPM_TOKEN` secret is present.

### Changed

- README no longer claims the app makes no network calls; the update check and its opt-out are documented instead.

## [1.1.0] - 2026-09-07

### Added

- **Start in the background** setting: with start-at-login enabled, ClipVault launches straight to the tray with no window.
- `--hidden` command-line flag for the same behaviour on demand.
- Linux autostart support via a `~/.config/autostart/clipvault.desktop` entry written by the app.

### Fixed

- Start-at-login passed `openAsHidden`, which is macOS-only and inert from macOS 13 on, so the window appeared anyway on Windows.
- Linux had no autostart at all, because Electron's login-item API covers only Windows and macOS.
- A second instance launched at login no longer pops the window open over your work.

## [1.0.0] - 2026-09-07

### Added

- Clipboard capture for text, links, colours, rich text, images and file/folder selections on Windows, macOS and Linux.
- Retention of 24 hours, 1 week or 1 month, pruned once a minute; pinned items never expire.
- Copying a file entry restores real file references, so pasting into a file manager copies the files themselves.
- Search, type filters, pinning, per-row copy/open/reveal/delete, and keyboard navigation.
- Tray icon, global shortcut, pause capture, light/dark/system themes.
- Settings for capture categories, poll interval, item cap, size cap and data folder access.

### Fixed

- The settings sheet's `display: flex` overrode the `hidden` attribute, leaving it permanently covering the app.
- Pinned items beyond the list limit were dropped from search results.

[Unreleased]: https://github.com/Loseless02/Vault/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/Loseless02/Vault/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/Loseless02/Vault/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/Loseless02/Vault/releases/tag/v1.0.0
