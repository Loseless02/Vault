'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

/**
 * Start-at-login handling.
 *
 * Electron's `app.setLoginItemSettings` covers Windows and macOS only, and its
 * `openAsHidden` option is macOS-specific and does nothing from macOS 13 on. So
 * each platform gets what actually works:
 *
 *   Windows  login item registered with an explicit `--hidden` argument
 *   macOS    login item plus `wasOpenedAtLogin` at startup to decide visibility
 *   Linux    a freedesktop autostart .desktop file we write ourselves
 */

const HIDDEN_FLAG = '--hidden';

/** True when this launch should go straight to the tray without showing a window. */
function shouldStartHidden({ argv = [], wasOpenedAtLogin = false, startMinimized = false } = {}) {
  if (argv.includes(HIDDEN_FLAG)) return true;
  return Boolean(wasOpenedAtLogin && startMinimized);
}

/**
 * The executable an autostart entry should point at.
 *
 * A Windows portable build unpacks itself into a fresh `%TEMP%` folder on every
 * run, so `process.execPath` is a path that will not exist at the next login.
 * electron-builder exports the real .exe as PORTABLE_EXECUTABLE_FILE; the same
 * problem and the same style of fix apply to AppImage on Linux.
 */
function launchTarget(execPath) {
  return process.env.PORTABLE_EXECUTABLE_FILE || process.env.APPIMAGE || execPath;
}

function linuxAutostartFile(home = os.homedir()) {
  const base = process.env.XDG_CONFIG_HOME || path.join(home, '.config');
  return path.join(base, 'autostart', 'clipvault.desktop');
}

function linuxDesktopEntry(execPath, startMinimized) {
  const exec = `"${launchTarget(execPath)}"${startMinimized ? ' ' + HIDDEN_FLAG : ''}`;
  return [
    '[Desktop Entry]',
    'Type=Application',
    'Name=ClipVault',
    'Comment=Clipboard history',
    `Exec=${exec}`,
    'Icon=clipvault',
    'Terminal=false',
    'X-GNOME-Autostart-enabled=true',
    ''
  ].join('\n');
}

/**
 * Applies the current preference. `setLoginItem` is injected so this module can
 * be exercised without a live Electron app object.
 */
function applyAutostart({
  enabled,
  startMinimized,
  platform = process.platform,
  execPath = process.execPath,
  setLoginItem = null,
  home = os.homedir()
}) {
  if (platform === 'linux') {
    const file = linuxAutostartFile(home);
    try {
      if (!enabled) {
        fs.rmSync(file, { force: true });
        return { ok: true, method: 'desktop-file', enabled: false, file };
      }
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, linuxDesktopEntry(execPath, startMinimized), 'utf8');
      return { ok: true, method: 'desktop-file', enabled: true, file };
    } catch (err) {
      return { ok: false, method: 'desktop-file', enabled, file, error: err.message };
    }
  }

  if (!setLoginItem) return { ok: false, method: 'login-item', enabled, error: 'no setter' };

  const settings = { openAtLogin: Boolean(enabled) };
  if (platform === 'win32') {
    settings.path = launchTarget(execPath);
    settings.args = enabled && startMinimized ? [HIDDEN_FLAG] : [];
  }

  try {
    setLoginItem(settings);
    return { ok: true, method: 'login-item', enabled: Boolean(enabled), args: settings.args };
  } catch (err) {
    return { ok: false, method: 'login-item', enabled, error: err.message };
  }
}

module.exports = {
  HIDDEN_FLAG,
  launchTarget,
  shouldStartHidden,
  applyAutostart,
  linuxAutostartFile,
  linuxDesktopEntry
};
