'use strict';

const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const RETENTION_PRESETS = {
  '24h': 24 * 60 * 60 * 1000,
  '1w': 7 * 24 * 60 * 60 * 1000,
  '1m': 30 * 24 * 60 * 60 * 1000
};

const DEFAULTS = {
  retention: '24h',
  pollInterval: 600,
  maxItems: 5000,
  captureText: true,
  captureImages: true,
  captureFiles: true,
  launchAtLogin: false,
  startMinimized: true,
  checkForUpdates: true,
  globalShortcut: process.platform === 'darwin' ? 'Command+Shift+V' : 'Control+Shift+V',
  theme: 'system',
  ignoreLargerThanMB: 25
};

class Settings {
  constructor() {
    this.file = path.join(app.getPath('userData'), 'settings.json');
    this.values = { ...DEFAULTS };
    this.load();
  }

  load() {
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      const parsed = JSON.parse(raw);
      this.values = { ...DEFAULTS, ...parsed };
    } catch {
      // First run or unreadable file — keep defaults.
      this.values = { ...DEFAULTS };
    }
    return this.values;
  }

  save() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.values, null, 2), 'utf8');
    } catch (err) {
      console.error('[settings] save failed:', err.message);
    }
  }

  get all() {
    return { ...this.values };
  }

  get(key) {
    return this.values[key];
  }

  update(patch) {
    const next = { ...this.values };
    for (const [key, value] of Object.entries(patch || {})) {
      if (!(key in DEFAULTS)) continue;
      next[key] = value;
    }
    if (!RETENTION_PRESETS[next.retention]) next.retention = DEFAULTS.retention;
    next.pollInterval = clamp(Number(next.pollInterval) || DEFAULTS.pollInterval, 200, 5000);
    next.maxItems = clamp(Number(next.maxItems) || DEFAULTS.maxItems, 100, 100000);
    next.ignoreLargerThanMB = clamp(Number(next.ignoreLargerThanMB) || DEFAULTS.ignoreLargerThanMB, 1, 500);
    this.values = next;
    this.save();
    return this.all;
  }

  get retentionMs() {
    return RETENTION_PRESETS[this.values.retention] || RETENTION_PRESETS['24h'];
  }
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

module.exports = { Settings, RETENTION_PRESETS, DEFAULTS };
