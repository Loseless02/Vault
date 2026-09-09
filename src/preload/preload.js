'use strict';

const { contextBridge, ipcRenderer } = require('electron');

/**
 * The renderer gets exactly these calls and nothing else — no Node, no direct
 * ipcRenderer, no filesystem. Every argument is a plain value.
 */
contextBridge.exposeInMainWorld('clipvault', {
  history: {
    list: (query) => ipcRenderer.invoke('history:list', query),
    item: (id) => ipcRenderer.invoke('history:item', id),
    stats: () => ipcRenderer.invoke('history:stats'),
    copy: (id) => ipcRenderer.invoke('history:copy', id),
    pin: (id) => ipcRenderer.invoke('history:pin', id),
    remove: (id) => ipcRenderer.invoke('history:delete', id),
    clear: (keepPinned) => ipcRenderer.invoke('history:clear', keepPinned),
    reveal: (id) => ipcRenderer.invoke('history:reveal', id),
    open: (id) => ipcRenderer.invoke('history:open', id)
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (patch) => ipcRenderer.invoke('settings:update', patch),
    openDataFolder: () => ipcRenderer.invoke('data:open')
  },
  updates: {
    check: () => ipcRenderer.invoke('update:check'),
    last: () => ipcRenderer.invoke('update:last'),
    download: () => ipcRenderer.invoke('update:download')
  },
  capture: {
    setPaused: (paused) => ipcRenderer.invoke('capture:pause', paused)
  },
  window: {
    minimize: () => ipcRenderer.send('window:minimize'),
    hide: () => ipcRenderer.send('window:hide'),
    quit: () => ipcRenderer.send('window:quit')
  },
  on: (channel, handler) => {
    const allowed = ['history:changed', 'history:pruned', 'settings:changed', 'update:status'];
    if (!allowed.includes(channel)) return () => {};
    const listener = (_event, payload) => handler(payload);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  }
});
