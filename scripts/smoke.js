'use strict';

// Manual smoke test: npx electron scripts/smoke.js
// Uses a throwaway userData folder, exercises capture of text/link/image/files,
// renders the real UI and writes a screenshot to scratch/smoke.png.

const path = require('path');
const fs = require('fs');
const os = require('os');
const { app, BrowserWindow, clipboard, nativeImage, ipcMain } = require('electron');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'clipvault-smoke-'));
app.setPath('userData', tmp);

const { Settings } = require('../src/main/settings');
const { Store } = require('../src/main/store');
const { ClipboardWatcher } = require('../src/main/clipboard-watcher');

const results = [];
function check(name, ok, detail) {
  results.push((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : ''));
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

app.whenReady().then(async () => {
  const settings = new Settings();
  const store = new Store();
  const watcher = new ClipboardWatcher({ store, settings });
  watcher.start();

  clipboard.writeText('hello from the smoke test');
  await wait(1200);
  check('captures plain text', store.items.some((i) => i.type === 'text' && i.text.includes('smoke test')));

  clipboard.writeText('https://example.com/some/page');
  await wait(1200);
  const link = store.items.find((i) => i.type === 'link');
  check('classifies links', Boolean(link), link && link.meta.host);

  clipboard.writeText('#ff8800');
  await wait(1200);
  check('classifies colours', store.items.some((i) => i.type === 'color'));

  const png = nativeImage.createFromBuffer(fs.readFileSync(path.join(__dirname, '..', 'assets', 'icon.png')));
  clipboard.writeImage(png);
  await wait(1400);
  const image = store.items.find((i) => i.type === 'image');
  check('captures images', Boolean(image && image.blob && fs.existsSync(store.blobPath(image.blob))),
    image && image.preview);

  // File/folder capture, using the same native format the OS file manager writes.
  const sampleFile = path.join(tmp, 'sample.txt');
  fs.writeFileSync(sampleFile, 'sample');
  const sampleDir = path.join(tmp, 'blobs');
  if (process.platform === 'win32') {
    clipboard.writeBuffer('FileNameW', Buffer.from([sampleFile, sampleDir].join('\0') + '\0\0', 'ucs2'));
  } else if (process.platform === 'darwin') {
    clipboard.writeBuffer('public.file-url', Buffer.from('file://' + encodeURI(sampleFile), 'utf8'));
  } else {
    clipboard.writeBuffer('text/uri-list', Buffer.from(
      ['file://' + encodeURI(sampleFile), 'file://' + encodeURI(sampleDir)].join('\n'), 'utf8'));
  }
  await wait(1400);
  const files = store.items.find((i) => i.type === 'files');
  check('captures files and folders', Boolean(files), files && files.preview);
  check('flags folders as folders',
    Boolean(files && files.meta.files.some((f) => f.isDirectory === (f.path === sampleDir))));
  clipboard.clear();
  await wait(400);

  const before = store.items.length;
  clipboard.writeText('hello from the smoke test');
  await wait(1200);
  check('re-copy promotes instead of duplicating',
    store.items.length === before && store.items[0].text.includes('smoke test'));

  store.items.push({
    id: 'old', type: 'text', text: 'ancient', preview: 'ancient', meta: {}, blob: null,
    sizeBytes: 7, source: '', hash: 'old', pinned: false, copyCount: 1,
    createdAt: Date.now() - 40 * 24 * 60 * 60 * 1000
  });
  const removed = store.prune(settings.retentionMs, settings.get('maxItems'));
  check('prunes expired items', removed === 1 && !store.get('old'));

  settings.update({ retention: '1m', pollInterval: 250 });
  check('settings persist', JSON.parse(fs.readFileSync(path.join(tmp, 'settings.json'), 'utf8')).retention === '1m');

  // Autostart logic is platform-branchy, so exercise every branch here.
  const autostart = require('../src/main/autostart');
  check('hidden when launched with --hidden',
    autostart.shouldStartHidden({ argv: ['electron', '--hidden'], startMinimized: false }));
  check('hidden at login when start-minimized is on',
    autostart.shouldStartHidden({ argv: [], wasOpenedAtLogin: true, startMinimized: true }));
  check('visible at login when start-minimized is off',
    !autostart.shouldStartHidden({ argv: [], wasOpenedAtLogin: true, startMinimized: false }));
  check('visible on a normal manual launch',
    !autostart.shouldStartHidden({ argv: ['electron'], startMinimized: true }));

  let captured = null;
  autostart.applyAutostart({
    enabled: true, startMinimized: true, platform: 'win32',
    execPath: 'C:\\ClipVault.exe', setLoginItem: (v) => { captured = v; }
  });
  check('windows login item carries --hidden',
    captured && captured.openAtLogin === true && captured.args.join(' ') === '--hidden');

  autostart.applyAutostart({
    enabled: true, startMinimized: false, platform: 'win32',
    execPath: 'C:\\ClipVault.exe', setLoginItem: (v) => { captured = v; }
  });
  check('windows login item drops --hidden when not minimized', captured.args.length === 0);

  // A portable build must register the .exe the user keeps, not its temp copy.
  const keptExe = 'D:\\Apps\\ClipVault 1.2.0.exe';
  const tempExe = 'C:\\Users\\me\\AppData\\Local\\Temp\\abc123\\ClipVault.exe';
  process.env.PORTABLE_EXECUTABLE_FILE = keptExe;
  autostart.applyAutostart({
    enabled: true, startMinimized: true, platform: 'win32',
    execPath: tempExe, setLoginItem: (v) => { captured = v; }
  });
  check('portable build registers its real .exe, not the temp copy',
    captured.path === keptExe && captured.path !== tempExe, captured.path);
  delete process.env.PORTABLE_EXECUTABLE_FILE;

  const installedExe = 'C:\\Program Files\\ClipVault\\ClipVault.exe';
  autostart.applyAutostart({
    enabled: true, startMinimized: true, platform: 'win32',
    execPath: installedExe, setLoginItem: (v) => { captured = v; }
  });
  check('installed build registers its install path', captured.path === installedExe, captured.path);

  const fakeHome = path.join(tmp, 'home');
  const linuxOn = autostart.applyAutostart({
    enabled: true, startMinimized: true, platform: 'linux',
    execPath: '/opt/clipvault/clipvault', home: fakeHome
  });
  const desktop = linuxOn.ok && fs.readFileSync(linuxOn.file, 'utf8');
  check('linux writes an autostart .desktop file',
    Boolean(desktop && desktop.includes('Exec="/opt/clipvault/clipvault" --hidden')));

  const linuxOff = autostart.applyAutostart({
    enabled: false, startMinimized: true, platform: 'linux',
    execPath: '/opt/clipvault/clipvault', home: fakeHome
  });
  check('linux removes the file when disabled', linuxOff.ok && !fs.existsSync(linuxOff.file));

  // Update checking, with the network stubbed out.
  const updater = require('../src/main/updater');
  check('version compare orders releases',
    updater.compareVersions('1.2.0', '1.1.9') === 1 &&
    updater.compareVersions('1.1.0', '1.1.0') === 0 &&
    updater.compareVersions('1.1.0-beta.1', '1.1.0') === -1 &&
    updater.compareVersions('v2.0.0', '1.9.9') === 1);

  const stub = (json, statusCode = 200) => async () => ({ statusCode, json });
  const opts = { owner: 'Loseless02', repo: 'Vault' };

  const newer = await updater.checkForUpdate({
    ...opts, currentVersion: '1.1.0',
    request: stub({ tag_name: 'v1.4.0', html_url: 'https://github.com/Loseless02/Vault/releases/tag/v1.4.0' })
  });
  check('detects a newer release', newer.status === 'update-available' && newer.latest === '1.4.0');

  const same = await updater.checkForUpdate({
    ...opts, currentVersion: '1.4.0', request: stub({ tag_name: 'v1.4.0' })
  });
  check('reports up to date', same.status === 'up-to-date');

  const none = await updater.checkForUpdate({
    ...opts, currentVersion: '1.1.0', request: stub(null, 404)
  });
  check('handles a repo with no releases', none.status === 'no-releases');

  const failed = await updater.checkForUpdate({
    ...opts, currentVersion: '1.1.0',
    request: async () => { throw new Error('getaddrinfo ENOTFOUND'); }
  });
  check('survives a network failure', failed.status === 'error' && Boolean(failed.message));

  const parsed = updater.repoFromPackage(require('../package.json'));
  check('reads owner/repo from package.json',
    Boolean(parsed.owner && parsed.repo), parsed.owner + '/' + parsed.repo);

  watcher.stop();
  store.flush();

  // Render the real UI against this history.
  ipcMain.handle('history:list', (_e, q) => store.list(q || {}));
  ipcMain.handle('history:stats', () => store.stats());
  ipcMain.handle('history:copy', () => true);
  ipcMain.handle('history:pin', (_e, id) => store.togglePin(id));
  ipcMain.handle('history:delete', (_e, id) => store.remove(id));
  ipcMain.handle('history:clear', () => store.stats());
  ipcMain.handle('history:reveal', () => true);
  ipcMain.handle('history:open', () => true);
  ipcMain.handle('history:item', (_e, id) => store.get(id));
  ipcMain.handle('settings:get', () => ({ ...settings.all, paused: false, dataDir: tmp, version: require('../package.json').version }));
  ipcMain.handle('settings:update', (_e, p) => ({ ...settings.update(p), paused: false }));
  ipcMain.handle('capture:pause', (_e, v) => Boolean(v));
  ipcMain.handle('data:open', () => true);
  ipcMain.handle('update:check', () => ({
    status: 'update-available', current: '1.1.0', latest: '1.4.0',
    url: 'https://github.com/Loseless02/Vault/releases/latest', checkedAt: Date.now()
  }));
  ipcMain.handle('update:last', () => null);
  ipcMain.handle('update:download', () => true);

  const win = new BrowserWindow({
    width: 460,
    height: 640,
    show: false,
    frame: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'src', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  const consoleErrors = [];
  win.webContents.on('console-message', (_e, level, message) => {
    if (level >= 2) consoleErrors.push(message);
  });

  await win.loadFile(path.join(__dirname, '..', 'src', 'renderer', 'index.html'));
  await wait(900);

  await win.webContents.executeJavaScript('document.getElementById("checkUpdatesBtn").click()');
  await wait(400);
  const downloadLabel = await win.webContents.executeJavaScript(
    'document.getElementById("downloadUpdateBtn").hidden ? "" : document.getElementById("downloadUpdateBtn").textContent');
  check('update button offers the new version', downloadLabel === 'Download 1.4.0', downloadLabel);

  const cards = await win.webContents.executeJavaScript('document.querySelectorAll(".card").length');
  check('UI renders history cards', cards >= 4, cards + ' cards');
  check('renderer has no console errors', consoleErrors.length === 0, consoleErrors.join(' | '));

  const outDir = path.join(__dirname, '..', 'scratch');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'smoke.png'), (await win.webContents.capturePage()).toPNG());
  await wait(600);

  await win.webContents.executeJavaScript('document.getElementById("settingsSheet").hidden = false');
  await wait(300);
  await win.webContents.executeJavaScript(
    'const b = document.querySelector(".sheet-body"); b.scrollTop = b.scrollHeight;');
  await wait(600);
  fs.writeFileSync(path.join(outDir, 'smoke-settings.png'), (await win.webContents.capturePage()).toPNG());

  console.log('\n' + results.join('\n'));
  console.log('\nscreenshots: scratch/smoke.png, scratch/smoke-settings.png');
  console.log('temp data: ' + tmp);
  app.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
});
