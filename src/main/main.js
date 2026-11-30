'use strict';

const path = require('path');
const fs = require('fs');
const {
  app, BrowserWindow, Tray, Menu, ipcMain, clipboard, nativeImage,
  globalShortcut, shell, nativeTheme, dialog, screen
} = require('electron');

const { Settings } = require('./settings');
const { Store } = require('./store');
const { ClipboardWatcher } = require('./clipboard-watcher');
const { shouldStartHidden, applyAutostart, HIDDEN_FLAG } = require('./autostart');
const { drawIcon } = require('./icon');
const { checkForUpdate, repoFromPackage } = require('./updater');

const pkg = require('../../package.json');
const REPO = repoFromPackage(pkg);

const PRUNE_INTERVAL_MS = 60 * 1000;
const UPDATE_INTERVAL_MS = 24 * 60 * 60 * 1000;
const UPDATE_STARTUP_DELAY_MS = 8000;

let settings = null;
let store = null;
let watcher = null;
let mainWindow = null;
let tray = null;
let pruneTimer = null;
let updateTimer = null;
let updateStartupTimer = null;
let lastUpdateCheck = null;
let quitting = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    // A login-triggered relaunch of an already-running app must stay in the tray.
    if (!argv.includes(HIDDEN_FLAG)) showWindow();
  });
  app.whenReady().then(bootstrap);
}

function bootstrap() {
  settings = new Settings();
  store = new Store();
  store.prune(settings.retentionMs, settings.get('maxItems'));

  watcher = new ClipboardWatcher({ store, settings });
  watcher.on('entry', (item) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('history:changed', store.toSummary(item));
    }
    updateTrayTooltip();
  });
  watcher.start();

  registerIpc();
  createWindow();
  createTray();
  applyLaunchAtLogin();
  registerShortcut(settings.get('globalShortcut'));

  pruneTimer = setInterval(() => {
    const removed = store.prune(settings.retentionMs, settings.get('maxItems'));
    if (removed && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('history:pruned', removed);
    }
  }, PRUNE_INTERVAL_MS);

  scheduleUpdateChecks();

  app.on('activate', () => showWindow());
}

/** Background checks are opt-out; the manual button in settings always works. */
function scheduleUpdateChecks() {
  clearTimeout(updateStartupTimer);
  clearInterval(updateTimer);
  if (!settings.get('checkForUpdates')) return;

  updateStartupTimer = setTimeout(() => runUpdateCheck(), UPDATE_STARTUP_DELAY_MS);
  updateTimer = setInterval(() => runUpdateCheck(), UPDATE_INTERVAL_MS);
}

async function runUpdateCheck() {
  lastUpdateCheck = await checkForUpdate({
    currentVersion: app.getVersion(),
    owner: REPO.owner,
    repo: REPO.repo,
    userAgent: 'ClipVault/' + app.getVersion()
  });
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update:status', lastUpdateCheck);
  }
  return lastUpdateCheck;
}

function createWindow() {
  // Sizes are in 100% pixels; a laptop at 150-200% has fewer of them, so fit the work area.
  const area = screen.getPrimaryDisplay().workAreaSize;
  mainWindow = new BrowserWindow({
    width: Math.min(460, area.width),
    height: Math.min(640, area.height),
    minWidth: Math.min(380, area.width),
    minHeight: Math.min(420, area.height),
    show: false,
    frame: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#14161a' : '#ffffff',
    title: 'ClipVault',
    icon: nativeImage.createFromBuffer(drawIcon(256)),
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    if (!startHidden()) mainWindow.show();
  });

  mainWindow.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    mainWindow.hide();
  });

  if (process.argv.includes('--dev')) mainWindow.webContents.openDevTools({ mode: 'detach' });

  // External links open in the real browser, never inside the app window.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

function showWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
    mainWindow.once('ready-to-show', () => mainWindow.show());
    return;
  }
  mainWindow.show();
  mainWindow.focus();
}

function toggleWindow() {
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && mainWindow.isFocused()) {
    mainWindow.hide();
  } else {
    showWindow();
  }
}

function createTray() {
  const image = nativeImage.createFromBuffer(drawIcon(process.platform === 'darwin' ? 32 : 64, {
    monochrome: process.platform === 'darwin'
  }));
  if (process.platform === 'darwin') image.setTemplateImage(true);
  tray = new Tray(image);
  rebuildTrayMenu();
  updateTrayTooltip();
  tray.on('click', () => toggleWindow());
  tray.on('double-click', () => showWindow());
}

function rebuildTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    { label: 'Open ClipVault', click: () => showWindow() },
    { type: 'separator' },
    {
      label: 'Pause capture',
      type: 'checkbox',
      checked: watcher.paused,
      click: (item) => {
        watcher.setPaused(item.checked);
        broadcastSettings();
        rebuildTrayMenu();
      }
    },
    {
      label: 'Clear history...',
      click: async () => {
        const { response } = await dialog.showMessageBox({
          type: 'warning',
          buttons: ['Cancel', 'Clear'],
          defaultId: 0,
          cancelId: 0,
          message: 'Clear clipboard history?',
          detail: 'Pinned items are kept. This cannot be undone.'
        });
        if (response === 1) {
          store.clear({ keepPinned: true });
          if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('history:changed', null);
          updateTrayTooltip();
        }
      }
    },
    { type: 'separator' },
    { label: 'Quit', click: () => quitApp() }
  ]);
  tray.setContextMenu(menu);
}

function updateTrayTooltip() {
  if (!tray) return;
  const { count } = store.stats();
  tray.setToolTip('ClipVault - ' + count + (count === 1 ? ' item' : ' items'));
}

function registerShortcut(accelerator) {
  globalShortcut.unregisterAll();
  if (!accelerator) return true;
  try {
    return globalShortcut.register(accelerator, () => toggleWindow());
  } catch {
    return false;
  }
}

/** Only a packaged build has a stable executable path worth registering. */
function applyLaunchAtLogin() {
  if (!app.isPackaged) return null;
  return applyAutostart({
    enabled: settings.get('launchAtLogin'),
    startMinimized: settings.get('startMinimized'),
    execPath: process.execPath,
    setLoginItem: (value) => app.setLoginItemSettings(value)
  });
}

/** Decided once per launch, before the window is created. */
function startHidden() {
  let wasOpenedAtLogin = false;
  try {
    wasOpenedAtLogin = app.getLoginItemSettings().wasOpenedAtLogin;
  } catch {
    // Not supported on this platform; the --hidden flag still applies.
  }
  return shouldStartHidden({
    argv: process.argv,
    wasOpenedAtLogin,
    startMinimized: settings.get('startMinimized')
  });
}

function broadcastSettings() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('settings:changed', { ...settings.all, paused: watcher.paused });
  }
}

function quitApp() {
  quitting = true;
  store.flush();
  app.quit();
}

/** Puts a stored item back on the system clipboard in its original format. */
function copyItemToClipboard(item) {
  if (item.type === 'image' && item.blob) {
    const buffer = fs.readFileSync(store.blobPath(item.blob));
    clipboard.writeImage(nativeImage.createFromBuffer(buffer));
    watcher.suppressNext(item.hash);
    return true;
  }

  if (item.type === 'files') {
    writeFilePaths((item.meta.files || []).map((f) => f.path));
    watcher.suppressNext(item.hash);
    return true;
  }

  clipboard.writeText(item.text);
  watcher.suppressNext(item.hash);
  return true;
}

/**
 * Writes real file references so a paste lands as files in the OS file
 * manager. Every platform also gets the plain paths as text, which is what
 * editors and terminals expect.
 */
function writeFilePaths(paths) {
  if (!paths.length) return;
  const text = paths.join('\n');

  if (process.platform === 'win32') {
    clipboard.writeBuffer('FileNameW', Buffer.from(paths.join('\0') + '\0\0', 'ucs2'));
    return;
  }

  const uriList = paths
    .map((p) => 'file://' + encodeURI(p.split(path.sep).join('/')))
    .join('\n');

  clipboard.writeText(text);
  try {
    if (process.platform === 'darwin') {
      clipboard.writeBuffer('public.file-url', Buffer.from(uriList.split('\n')[0], 'utf8'));
    } else {
      clipboard.writeBuffer('text/uri-list', Buffer.from(uriList, 'utf8'));
      clipboard.writeBuffer('x-special/gnome-copied-files', Buffer.from('copy\n' + uriList, 'utf8'));
    }
  } catch {
    // Format not supported by this desktop; the plain-text paths still work.
  }
}

function registerIpc() {
  ipcMain.handle('history:list', (_e, query) => store.list(query || {}));
  ipcMain.handle('history:stats', () => store.stats());

  ipcMain.handle('history:item', (_e, id) => {
    const item = store.get(id);
    return item ? { ...store.toSummary(item), text: item.text } : null;
  });

  ipcMain.handle('history:copy', (_e, id) => {
    const item = store.get(id);
    if (!item) return false;
    copyItemToClipboard(item);
    item.copyCount = (item.copyCount || 1) + 1;
    store.scheduleFlush();
    return true;
  });

  ipcMain.handle('history:pin', (_e, id) => store.togglePin(id));
  ipcMain.handle('history:delete', (_e, id) => store.remove(id));

  ipcMain.handle('history:clear', (_e, keepPinned) => {
    store.clear({ keepPinned: keepPinned !== false });
    updateTrayTooltip();
    return store.stats();
  });

  ipcMain.handle('history:reveal', (_e, id) => {
    const item = store.get(id);
    if (!item) return false;
    if (item.type === 'files' && item.meta.files && item.meta.files[0]) {
      shell.showItemInFolder(item.meta.files[0].path);
      return true;
    }
    if (item.type === 'image' && item.blob) {
      shell.showItemInFolder(store.blobPath(item.blob));
      return true;
    }
    return false;
  });

  ipcMain.handle('history:open', (_e, id) => {
    const item = store.get(id);
    if (!item) return false;
    if (item.type === 'link') {
      shell.openExternal(item.text.trim());
      return true;
    }
    if (item.type === 'files' && item.meta.files && item.meta.files[0]) {
      shell.openPath(item.meta.files[0].path);
      return true;
    }
    return false;
  });

  ipcMain.handle('settings:get', () => ({
    ...settings.all,
    paused: watcher.paused,
    dataDir: app.getPath('userData'),
    version: app.getVersion(),
    platform: process.platform
  }));

  ipcMain.handle('settings:update', (_e, patch) => {
    const before = settings.all;
    const next = settings.update(patch);

    if (next.pollInterval !== before.pollInterval) watcher.restart();
    if (next.launchAtLogin !== before.launchAtLogin || next.startMinimized !== before.startMinimized) {
      applyLaunchAtLogin();
    }
    if (next.globalShortcut !== before.globalShortcut) registerShortcut(next.globalShortcut);
    if (next.retention !== before.retention || next.maxItems !== before.maxItems) {
      store.prune(settings.retentionMs, next.maxItems);
    }
    if (next.checkForUpdates !== before.checkForUpdates) scheduleUpdateChecks();
    return { ...next, paused: watcher.paused };
  });

  ipcMain.handle('capture:pause', (_e, paused) => {
    const value = watcher.setPaused(paused);
    rebuildTrayMenu();
    return value;
  });

  ipcMain.handle('data:open', () => shell.openPath(app.getPath('userData')));

  ipcMain.handle('update:check', () => runUpdateCheck());
  ipcMain.handle('update:last', () => lastUpdateCheck);

  ipcMain.handle('update:download', () => {
    // Only ever opens the release page of the configured repository.
    const target = lastUpdateCheck && lastUpdateCheck.url
      ? lastUpdateCheck.url
      : `https://github.com/${REPO.owner}/${REPO.repo}/releases/latest`;
    if (!/^https:\/\/github\.com\//.test(target)) return false;
    shell.openExternal(target);
    return true;
  });

  ipcMain.on('window:minimize', () => mainWindow && mainWindow.minimize());
  ipcMain.on('window:hide', () => mainWindow && mainWindow.hide());
  ipcMain.on('window:quit', () => quitApp());
}

// The app lives in the tray, so closing the window must not end the process.
app.on('window-all-closed', (event) => {
  if (!quitting && event && typeof event.preventDefault === 'function') event.preventDefault();
});

app.on('before-quit', () => {
  quitting = true;
  if (pruneTimer) clearInterval(pruneTimer);
  if (updateTimer) clearInterval(updateTimer);
  if (updateStartupTimer) clearTimeout(updateStartupTimer);
  if (watcher) watcher.stop();
  if (store) store.flush();
});

app.on('will-quit', () => globalShortcut.unregisterAll());
