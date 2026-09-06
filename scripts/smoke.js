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
  ipcMain.handle('settings:get', () => ({ ...settings.all, paused: false, dataDir: tmp, version: '1.0.0' }));
  ipcMain.handle('settings:update', (_e, p) => ({ ...settings.update(p), paused: false }));
  ipcMain.handle('capture:pause', (_e, v) => Boolean(v));
  ipcMain.handle('data:open', () => true);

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

  const cards = await win.webContents.executeJavaScript('document.querySelectorAll(".card").length');
  check('UI renders history cards', cards >= 4, cards + ' cards');
  check('renderer has no console errors', consoleErrors.length === 0, consoleErrors.join(' | '));

  const outDir = path.join(__dirname, '..', 'scratch');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'smoke.png'), (await win.webContents.capturePage()).toPNG());
  await wait(600);

  await win.webContents.executeJavaScript('document.getElementById("settingsSheet").hidden = false');
  await wait(600);
  fs.writeFileSync(path.join(outDir, 'smoke-settings.png'), (await win.webContents.capturePage()).toPNG());

  console.log('\n' + results.join('\n'));
  console.log('\nscreenshots: scratch/smoke.png, scratch/smoke-settings.png');
  console.log('temp data: ' + tmp);
  app.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
});
