'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { EventEmitter } = require('events');
const { clipboard, nativeImage } = require('electron');

const URL_RE = /^(https?:\/\/|ftp:\/\/|mailto:|file:\/\/)\S+$/i;
const COLOR_RE = /^(#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\([^)]+\)|hsla?\([^)]+\))$/i;

/**
 * Polls the system clipboard and emits `entry` for anything new.
 *
 * Electron gives no cross-platform clipboard change event, so polling is the
 * only portable option. The interval is user-configurable; every read is
 * cheap because we hash the payload and bail out when it has not changed.
 */
class ClipboardWatcher extends EventEmitter {
  constructor({ store, settings }) {
    super();
    this.store = store;
    this.settings = settings;
    this.timer = null;
    this.lastHash = store.latestHash();
    this.paused = false;
    this.suppressUntil = 0;
  }

  start() {
    this.stop();
    const interval = this.settings.get('pollInterval');
    this.timer = setInterval(() => this.tick(), interval);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  restart() {
    this.start();
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    return this.paused;
  }

  /** Called when the app itself writes to the clipboard, so we do not re-capture it. */
  suppressNext(hash) {
    this.lastHash = hash;
    this.suppressUntil = Date.now() + 1500;
  }

  tick() {
    if (this.paused) return;
    let entry = null;
    try {
      entry = this.read();
    } catch (err) {
      console.error('[watcher] read failed:', err.message);
      return;
    }
    if (!entry) return;
    if (entry.hash === this.lastHash) return;
    if (Date.now() < this.suppressUntil && entry.hash === this.lastHash) return;

    this.lastHash = entry.hash;
    const limit = this.settings.get('ignoreLargerThanMB') * 1024 * 1024;
    if (entry.sizeBytes > limit) return;

    const saved = this.store.add(entry);
    this.emit('entry', saved);
  }

  read() {
    const files = this.settings.get('captureFiles') ? readFilePaths() : [];
    if (files.length) return buildFilesEntry(files);

    if (this.settings.get('captureImages')) {
      const image = clipboard.readImage();
      if (!image.isEmpty()) return buildImageEntry(image, this.store);
    }

    if (!this.settings.get('captureText')) return null;

    const text = clipboard.readText();
    if (!text || !text.trim()) return null;
    return buildTextEntry(text, clipboard.readHTML(), clipboard.readRTF());
  }
}

/** Reads native file-list clipboard formats. Returns absolute paths. */
function readFilePaths() {
  const raw = [];
  try {
    if (process.platform === 'win32') {
      const buf = clipboard.readBuffer('FileNameW');
      if (buf && buf.length) {
        buf.toString('ucs2').split('\0').forEach((p) => p && raw.push(p));
      }
    } else if (process.platform === 'darwin') {
      const url = clipboard.read('public.file-url');
      if (url) raw.push(url);
      const list = clipboard.read('NSFilenamesPboardType');
      if (list) {
        for (const match of list.matchAll(/<string>([^<]+)<\/string>/g)) raw.push(match[1]);
      }
    } else {
      const uriList = clipboard.read('text/uri-list') || clipboard.read('x-special/gnome-copied-files');
      if (uriList) {
        uriList.split(/\r?\n/).forEach((line) => {
          const trimmed = line.trim();
          if (trimmed.startsWith('file://')) raw.push(trimmed);
        });
      }
    }
  } catch { /* format not present */ }

  const seen = new Set();
  const paths = [];
  for (const value of raw) {
    const resolved = toLocalPath(value);
    if (!resolved || seen.has(resolved)) continue;
    seen.add(resolved);
    if (fs.existsSync(resolved)) paths.push(resolved);
  }
  return paths;
}

function toLocalPath(value) {
  let out = value.trim();
  if (!out) return null;
  if (out.startsWith('file://')) {
    try {
      out = decodeURIComponent(new URL(out).pathname);
      if (process.platform === 'win32' && /^\/[a-z]:/i.test(out)) out = out.slice(1);
    } catch {
      return null;
    }
  }
  return path.normalize(out);
}

function buildFilesEntry(paths) {
  const entries = paths.map((p) => {
    let stat = null;
    try {
      stat = fs.statSync(p);
    } catch { /* vanished between read and stat */ }
    return {
      path: p,
      name: path.basename(p) || p,
      isDirectory: Boolean(stat && stat.isDirectory()),
      size: stat && stat.isFile() ? stat.size : 0
    };
  });

  const preview = entries.length === 1
    ? entries[0].name
    : `${entries.length} items — ${entries.slice(0, 3).map((e) => e.name).join(', ')}${entries.length > 3 ? '…' : ''}`;

  const text = entries.map((e) => e.path).join('\n');
  return {
    type: 'files',
    text,
    preview,
    meta: { files: entries, count: entries.length },
    sizeBytes: Buffer.byteLength(text, 'utf8'),
    source: path.dirname(entries[0].path),
    hash: sha1(`files:${text}`)
  };
}

function buildImageEntry(image, store) {
  const png = image.toPNG();
  const hash = sha1(png);
  const existing = store.items.find((item) => item.hash === hash);
  const size = image.getSize();
  const thumb = image.resize({ width: Math.min(size.width, 320), quality: 'good' });
  return {
    type: 'image',
    text: hash,
    preview: `Image ${size.width}×${size.height}`,
    meta: {
      width: size.width,
      height: size.height,
      thumbnail: thumb.toDataURL()
    },
    blob: existing ? existing.blob : store.writeBlob(png, 'png'),
    sizeBytes: png.length,
    hash
  };
}

function buildTextEntry(text, html, rtf) {
  const trimmed = text.trim();
  let type = 'text';
  if (URL_RE.test(trimmed) && !/\s/.test(trimmed)) type = 'link';
  else if (COLOR_RE.test(trimmed)) type = 'color';
  else if (html && html.trim() && html.length > text.length * 1.2) type = 'html';

  const meta = {
    lines: text.split(/\r?\n/).length,
    chars: text.length,
    words: trimmed ? trimmed.split(/\s+/).length : 0
  };
  if (type === 'link') {
    try {
      meta.host = new URL(trimmed).hostname;
    } catch { /* not parseable, keep as plain link */ }
  }
  if (type === 'html') meta.hasHtml = true;
  if (rtf) meta.hasRtf = true;

  return {
    type,
    text,
    preview: trimmed.slice(0, 400),
    meta,
    sizeBytes: Buffer.byteLength(text, 'utf8'),
    hash: sha1(`${type}:${text}`)
  };
}

function sha1(value) {
  return crypto.createHash('sha1').update(value).digest('hex');
}

module.exports = { ClipboardWatcher, sha1 };
