'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { app } = require('electron');

/**
 * History storage.
 *
 * Metadata lives in a single JSON file so the app has zero native
 * dependencies and builds cleanly on every platform. Image payloads are
 * written next to it as PNG files and referenced by name, which keeps the
 * JSON small even with thousands of entries.
 */
class Store {
  constructor() {
    this.dir = app.getPath('userData');
    this.file = path.join(this.dir, 'history.json');
    this.blobDir = path.join(this.dir, 'blobs');
    this.items = [];
    this.dirty = false;
    this.flushTimer = null;
    this.load();
  }

  load() {
    try {
      fs.mkdirSync(this.blobDir, { recursive: true });
    } catch { /* ignore */ }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.items = Array.isArray(parsed.items) ? parsed.items : [];
    } catch {
      this.items = [];
    }
  }

  scheduleFlush() {
    this.dirty = true;
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flush();
    }, 1000);
  }

  flush() {
    if (!this.dirty) return;
    this.dirty = false;
    try {
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ version: 1, items: this.items }), 'utf8');
      fs.renameSync(tmp, this.file);
    } catch (err) {
      console.error('[store] flush failed:', err.message);
    }
  }

  /** Newest entry, used by the watcher to skip duplicates. */
  latestHash() {
    return this.items.length ? this.items[0].hash : null;
  }

  add(entry) {
    const hash = entry.hash || hashOf(entry);
    const existingIndex = this.items.findIndex((item) => item.hash === hash);
    if (existingIndex !== -1) {
      // Re-copying something old moves it back to the top instead of duplicating.
      const [existing] = this.items.splice(existingIndex, 1);
      existing.createdAt = Date.now();
      existing.copyCount = (existing.copyCount || 1) + 1;
      this.items.unshift(existing);
      this.scheduleFlush();
      return existing;
    }

    const item = {
      id: crypto.randomUUID(),
      type: entry.type,
      text: entry.text || '',
      preview: entry.preview || '',
      meta: entry.meta || {},
      blob: entry.blob || null,
      sizeBytes: entry.sizeBytes || Buffer.byteLength(entry.text || '', 'utf8'),
      source: entry.source || '',
      hash,
      pinned: false,
      copyCount: 1,
      createdAt: Date.now()
    };
    this.items.unshift(item);
    this.scheduleFlush();
    return item;
  }

  writeBlob(buffer, ext) {
    const name = `${crypto.randomUUID()}.${ext}`;
    fs.writeFileSync(path.join(this.blobDir, name), buffer);
    return name;
  }

  blobPath(name) {
    return path.join(this.blobDir, name);
  }

  removeBlob(name) {
    if (!name) return;
    try {
      fs.unlinkSync(path.join(this.blobDir, name));
    } catch { /* already gone */ }
  }

  get(id) {
    return this.items.find((item) => item.id === id) || null;
  }

  list({ query = '', type = 'all', limit = 300 } = {}) {
    const needle = query.trim().toLowerCase();
    const pinned = [];
    const rest = [];
    for (const item of this.items) {
      if (type !== 'all' && item.type !== type) continue;
      if (needle) {
        const haystack = `${item.preview}\n${item.text}\n${item.source}`.toLowerCase();
        if (!haystack.includes(needle)) continue;
      }
      // Pinned matches always make the page, however old they are.
      if (item.pinned) pinned.push(this.toSummary(item));
      else if (rest.length < limit) rest.push(this.toSummary(item));
    }
    return pinned.concat(rest).slice(0, limit + pinned.length);
  }

  toSummary(item) {
    return {
      id: item.id,
      type: item.type,
      preview: item.preview,
      meta: item.meta,
      blob: item.blob,
      sizeBytes: item.sizeBytes,
      source: item.source,
      pinned: item.pinned,
      copyCount: item.copyCount,
      createdAt: item.createdAt
    };
  }

  togglePin(id) {
    const item = this.get(id);
    if (!item) return null;
    item.pinned = !item.pinned;
    this.scheduleFlush();
    return this.toSummary(item);
  }

  remove(id) {
    const index = this.items.findIndex((item) => item.id === id);
    if (index === -1) return false;
    const [item] = this.items.splice(index, 1);
    this.removeBlob(item.blob);
    this.scheduleFlush();
    return true;
  }

  clear({ keepPinned = true } = {}) {
    const kept = [];
    for (const item of this.items) {
      if (keepPinned && item.pinned) kept.push(item);
      else this.removeBlob(item.blob);
    }
    this.items = kept;
    this.scheduleFlush();
  }

  /** Drop everything older than the retention window, plus overflow. Pinned items never expire. */
  prune(retentionMs, maxItems) {
    const cutoff = Date.now() - retentionMs;
    const kept = [];
    let removed = 0;
    for (const item of this.items) {
      const expired = !item.pinned && item.createdAt < cutoff;
      const overflow = !item.pinned && kept.length >= maxItems;
      if (expired || overflow) {
        this.removeBlob(item.blob);
        removed += 1;
        continue;
      }
      kept.push(item);
    }
    if (removed) {
      this.items = kept;
      this.scheduleFlush();
    }
    return removed;
  }

  stats() {
    let bytes = 0;
    for (const item of this.items) bytes += item.sizeBytes || 0;
    return { count: this.items.length, pinned: this.items.filter((i) => i.pinned).length, bytes };
  }
}

function hashOf(entry) {
  const basis = entry.type === 'image' ? entry.text : `${entry.type}:${entry.text}`;
  return crypto.createHash('sha1').update(basis || '').digest('hex');
}

module.exports = { Store, hashOf };
