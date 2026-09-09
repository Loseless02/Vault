'use strict';

const api = window.clipvault;

const el = {
  list: document.getElementById('list'),
  empty: document.getElementById('empty'),
  emptyText: document.getElementById('emptyText'),
  search: document.getElementById('search'),
  filters: document.getElementById('filters'),
  status: document.getElementById('status'),
  clearBtn: document.getElementById('clearBtn'),
  pauseBtn: document.getElementById('pauseBtn'),
  pausedBadge: document.getElementById('pausedBadge'),
  settingsBtn: document.getElementById('settingsBtn'),
  settingsSheet: document.getElementById('settingsSheet'),
  closeSettings: document.getElementById('closeSettings'),
  minimizeBtn: document.getElementById('minimizeBtn'),
  closeBtn: document.getElementById('closeBtn'),
  toast: document.getElementById('toast'),
  retention: document.getElementById('retention'),
  dataDir: document.getElementById('dataDir'),
  versionLine: document.getElementById('versionLine'),
  openDataFolder: document.getElementById('openDataFolder'),
  quitBtn: document.getElementById('quitBtn'),
  checkUpdatesBtn: document.getElementById('checkUpdatesBtn'),
  downloadUpdateBtn: document.getElementById('downloadUpdateBtn'),
  updateStatus: document.getElementById('updateStatus')
};

const CHECKBOXES = ['captureText', 'captureImages', 'captureFiles', 'launchAtLogin', 'startMinimized', 'checkForUpdates'];
const NUMBERS = ['pollInterval', 'maxItems', 'ignoreLargerThanMB'];

const state = {
  items: [],
  query: '',
  type: 'all',
  selectedId: null,
  settings: null
};

const ICONS = {
  text: '<svg viewBox="0 0 16 16"><path d="M3 3h10v1.6H9v8.4H7V4.6H3Z"/></svg>',
  html: '<svg viewBox="0 0 16 16"><path d="M5.6 3.3 2 8l3.6 4.7 1.2-.9L4.1 8l2.7-3.8Zm4.8 0-1.2.9L11.9 8l-2.7 3.8 1.2.9L14 8Z"/></svg>',
  link: '<svg viewBox="0 0 16 16"><path d="M6.6 9.4a2.6 2.6 0 0 1 0-3.7l2-2a2.6 2.6 0 0 1 3.7 3.7l-.9.9-1.1-1.1.9-.9a1 1 0 0 0-1.5-1.5l-2 2a1 1 0 0 0 0 1.5Zm2.8-2.8a2.6 2.6 0 0 1 0 3.7l-2 2a2.6 2.6 0 0 1-3.7-3.7l.9-.9 1.1 1.1-.9.9a1 1 0 0 0 1.5 1.5l2-2a1 1 0 0 0 0-1.5Z"/></svg>',
  image: '<svg viewBox="0 0 16 16"><path d="M2.5 3h11c.3 0 .5.2.5.5v9c0 .3-.2.5-.5.5h-11a.5.5 0 0 1-.5-.5v-9c0-.3.2-.5.5-.5Zm1 8.5h9L9.6 7.7 7.4 10.4 5.9 9Zm1.7-4.2a1.1 1.1 0 1 0 0-2.3 1.1 1.1 0 0 0 0 2.3Z"/></svg>',
  files: '<svg viewBox="0 0 16 16"><path d="M2 4c0-.6.4-1 1-1h3l1.3 1.4H13c.6 0 1 .4 1 1V12c0 .6-.4 1-1 1H3c-.6 0-1-.4-1-1Z"/></svg>',
  color: '<svg viewBox="0 0 16 16"><path d="M8 2a6 6 0 1 0 0 12c.8 0 1.4-.6 1.4-1.4 0-.4-.1-.7-.4-.9a1.3 1.3 0 0 1 1-2.2h1.2A3.8 3.8 0 0 0 14 6.8C13.7 4 11.1 2 8 2ZM5 8.5a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Zm1.6-3a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Zm3.4 0a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Z"/></svg>'
};

const ACTION_ICONS = {
  copy: '<svg viewBox="0 0 16 16"><path d="M5 2h6c.6 0 1 .4 1 1v1h-1V3H5v7h1v1H5c-.6 0-1-.4-1-1V3c0-.6.4-1 1-1Zm3 3h6c.6 0 1 .4 1 1v7c0 .6-.4 1-1 1H8c-.6 0-1-.4-1-1V6c0-.6.4-1 1-1Z"/></svg>',
  pin: '<svg viewBox="0 0 16 16"><path d="M9.6 1.6 14 6l-1.1 1.1-.6-.2-2.6 2.6.3 1.9-1.1 1.1-2.6-2.6L3 13.2l-.5-.5 2.7-3.3L2.5 6.8l1.1-1.1 1.9.3L8.1 3.4l-.2-.6Z"/></svg>',
  open: '<svg viewBox="0 0 16 16"><path d="M9 2h5v5h-1.5V4.6L7.6 9.4 6.6 8.4l4.8-4.9H9Zm-6 1h4v1.5H4.5v7h7V9H13v4H3Z"/></svg>',
  reveal: '<svg viewBox="0 0 16 16"><path d="M8 3.5c3 0 5.3 2 6 4.5-.7 2.5-3 4.5-6 4.5S2.7 10.5 2 8c.7-2.5 3-4.5 6-4.5Zm0 1.6a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8Zm0 1.5a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8Z"/></svg>',
  remove: '<svg viewBox="0 0 16 16"><path d="M6.5 2h3l.5 1H13v1.5H3V3h3ZM4 5.5h8l-.6 8a1 1 0 0 1-1 .9H5.6a1 1 0 0 1-1-.9Z"/></svg>'
};

/* ---------- rendering ---------- */

function render() {
  el.list.textContent = '';
  const fragment = document.createDocumentFragment();
  for (const item of state.items) fragment.appendChild(renderCard(item));
  el.list.appendChild(fragment);

  const isEmpty = state.items.length === 0;
  el.empty.hidden = !isEmpty;
  if (isEmpty) {
    el.emptyText.textContent = state.query || state.type !== 'all'
      ? 'No matching items.'
      : 'Nothing captured yet.';
  }
}

function renderCard(item) {
  const card = document.createElement('div');
  card.className = 'card' + (item.pinned ? ' is-pinned' : '') + (item.id === state.selectedId ? ' is-selected' : '');
  card.dataset.id = item.id;

  const icon = document.createElement('div');
  icon.className = 'card-icon';
  icon.innerHTML = ICONS[item.type] || ICONS.text;
  card.appendChild(icon);

  const body = document.createElement('div');
  body.className = 'card-body';

  const preview = document.createElement('div');
  preview.className = 'card-preview' + (item.type === 'link' || item.type === 'color' ? ' mono' : '');
  if (item.type === 'color') {
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = item.preview;
    preview.appendChild(swatch);
  }
  preview.appendChild(document.createTextNode(item.preview));
  body.appendChild(preview);

  if (item.type === 'image' && item.meta && item.meta.thumbnail) {
    const img = document.createElement('img');
    img.className = 'thumb';
    img.src = item.meta.thumbnail;
    img.alt = item.preview;
    body.appendChild(img);
  }

  const meta = document.createElement('div');
  meta.className = 'card-meta';
  for (const part of metaParts(item)) {
    if (meta.childElementCount) {
      const dot = document.createElement('span');
      dot.className = 'dot';
      meta.appendChild(dot);
    }
    const span = document.createElement('span');
    span.textContent = part;
    meta.appendChild(span);
  }
  body.appendChild(meta);
  card.appendChild(body);

  const actions = document.createElement('div');
  actions.className = 'card-actions';
  actions.appendChild(actionButton('copy', 'Copy', ACTION_ICONS.copy));
  const pin = actionButton('pin', item.pinned ? 'Unpin' : 'Pin', ACTION_ICONS.pin);
  pin.classList.add('pin-btn');
  actions.appendChild(pin);
  if (item.type === 'link') actions.appendChild(actionButton('open', 'Open link', ACTION_ICONS.open));
  if (item.type === 'files' || item.type === 'image') {
    actions.appendChild(actionButton('reveal', 'Show in folder', ACTION_ICONS.reveal));
  }
  actions.appendChild(actionButton('remove', 'Delete', ACTION_ICONS.remove));
  card.appendChild(actions);

  return card;
}

function actionButton(action, title, svg) {
  const button = document.createElement('button');
  button.className = 'icon-btn';
  button.dataset.action = action;
  button.title = title;
  button.setAttribute('aria-label', title);
  button.innerHTML = svg;
  return button;
}

function metaParts(item) {
  const parts = [timeAgo(item.createdAt)];
  if (item.type === 'files' && item.meta) {
    const folders = (item.meta.files || []).filter((f) => f.isDirectory).length;
    const files = (item.meta.count || 0) - folders;
    if (folders) parts.push(folders + (folders === 1 ? ' folder' : ' folders'));
    if (files) parts.push(files + (files === 1 ? ' file' : ' files'));
  } else if (item.type === 'link' && item.meta && item.meta.host) {
    parts.push(item.meta.host);
  } else if (item.type === 'image' && item.meta) {
    parts.push(item.meta.width + '×' + item.meta.height);
  } else if (item.meta && item.meta.chars) {
    parts.push(item.meta.chars + (item.meta.chars === 1 ? ' char' : ' chars'));
  }
  parts.push(formatBytes(item.sizeBytes));
  if (item.copyCount > 1) parts.push('copied ' + item.copyCount + '×');
  return parts;
}

function timeAgo(ts) {
  const seconds = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return minutes + 'm ago';
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours + 'h ago';
  const days = Math.round(hours / 24);
  return days + 'd ago';
}

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, exp);
  return (exp === 0 ? value : value.toFixed(value < 10 ? 1 : 0)) + ' ' + units[exp];
}

/* ---------- data ---------- */

async function refresh() {
  state.items = await api.history.list({ query: state.query, type: state.type });
  render();
  updateStatus();
}

async function updateStatus() {
  const stats = await api.history.stats();
  const retention = { '24h': '24 hours', '1w': '1 week', '1m': '1 month' }[state.settings ? state.settings.retention : '24h'];
  el.status.textContent = stats.count + (stats.count === 1 ? ' item' : ' items')
    + ' · ' + formatBytes(stats.bytes)
    + ' · kept ' + retention;
}

function toast(message) {
  el.toast.textContent = message;
  el.toast.hidden = false;
  el.toast.classList.add('is-visible');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    el.toast.classList.remove('is-visible');
    setTimeout(() => { el.toast.hidden = true; }, 200);
  }, 1400);
}

/* ---------- actions ---------- */

async function runAction(action, id) {
  if (action === 'copy') {
    await api.history.copy(id);
    toast('Copied to clipboard');
    await refresh();
    return;
  }
  if (action === 'pin') {
    await api.history.pin(id);
    await refresh();
    return;
  }
  if (action === 'remove') {
    await api.history.remove(id);
    if (state.selectedId === id) state.selectedId = null;
    await refresh();
    return;
  }
  if (action === 'open') {
    await api.history.open(id);
    return;
  }
  if (action === 'reveal') {
    await api.history.reveal(id);
  }
}

function selectRelative(delta) {
  if (!state.items.length) return;
  const index = state.items.findIndex((item) => item.id === state.selectedId);
  const next = index === -1
    ? (delta > 0 ? 0 : state.items.length - 1)
    : Math.min(state.items.length - 1, Math.max(0, index + delta));
  state.selectedId = state.items[next].id;
  render();
  const node = el.list.querySelector('.is-selected');
  if (node) node.scrollIntoView({ block: 'nearest' });
}

/* ---------- settings ---------- */

function applySettings(values) {
  state.settings = values;
  document.documentElement.dataset.theme = values.theme === 'system' ? '' : values.theme;
  if (values.theme === 'system') document.documentElement.removeAttribute('data-theme');

  for (const button of el.retention.querySelectorAll('button')) {
    button.classList.toggle('is-active', button.dataset.value === values.retention);
  }
  for (const key of CHECKBOXES) document.getElementById(key).checked = Boolean(values[key]);

  // "Start in the background" only means anything alongside start-at-login.
  const startMinimizedRow = document.getElementById('startMinimizedRow');
  document.getElementById('startMinimized').disabled = !values.launchAtLogin;
  startMinimizedRow.style.opacity = values.launchAtLogin ? '1' : '0.45';
  for (const key of NUMBERS) document.getElementById(key).value = values[key];
  document.getElementById('shortcut').value = values.globalShortcut || '';
  document.getElementById('theme').value = values.theme;

  const paused = Boolean(values.paused);
  el.pausedBadge.hidden = !paused;
  el.pauseBtn.classList.toggle('is-active', paused);
  el.pauseBtn.title = paused ? 'Resume capture' : 'Pause capture';

  if (values.dataDir) el.dataDir.textContent = values.dataDir;
  if (values.version) el.versionLine.textContent = 'ClipVault ' + values.version;
  updateStatus();
}

async function patchSettings(patch) {
  applySettings(await api.settings.update(patch));
  await refresh();
}

/* ---------- updates ---------- */

function renderUpdate(result) {
  const version = state.settings && state.settings.version ? state.settings.version : '';
  const hasUpdate = Boolean(result && result.status === 'update-available');

  el.downloadUpdateBtn.hidden = !hasUpdate;
  if (hasUpdate) el.downloadUpdateBtn.textContent = 'Download ' + result.latest;
  el.settingsBtn.classList.toggle('has-update', hasUpdate);

  if (!result) {
    el.updateStatus.textContent = version ? 'ClipVault ' + version : '';
    return;
  }

  const when = result.checkedAt ? ' · checked ' + timeAgo(result.checkedAt) : '';
  if (result.status === 'update-available') {
    el.updateStatus.textContent = 'Version ' + result.latest + ' is available (you have ' + version + ').';
  } else if (result.status === 'up-to-date') {
    el.updateStatus.textContent = 'ClipVault ' + version + ' is the latest release' + when + '.';
  } else if (result.status === 'no-releases') {
    el.updateStatus.textContent = 'No releases published yet' + when + '.';
  } else {
    el.updateStatus.textContent = 'Could not check: ' + (result.message || 'unknown error') + '.';
  }
}

/* ---------- events ---------- */

el.list.addEventListener('click', (event) => {
  const card = event.target.closest('.card');
  if (!card) return;
  state.selectedId = card.dataset.id;
  const button = event.target.closest('[data-action]');
  if (button) {
    runAction(button.dataset.action, card.dataset.id);
    return;
  }
  render();
});

el.list.addEventListener('dblclick', (event) => {
  const card = event.target.closest('.card');
  if (card) runAction('copy', card.dataset.id);
});

let searchTimer = null;
el.search.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.query = el.search.value;
    refresh();
  }, 120);
});

el.filters.addEventListener('click', (event) => {
  const chip = event.target.closest('.chip');
  if (!chip) return;
  state.type = chip.dataset.type;
  for (const other of el.filters.querySelectorAll('.chip')) {
    other.classList.toggle('is-active', other === chip);
  }
  refresh();
});

el.retention.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (button) patchSettings({ retention: button.dataset.value });
});

for (const key of CHECKBOXES) {
  document.getElementById(key).addEventListener('change', (event) => {
    patchSettings({ [key]: event.target.checked });
  });
}

for (const key of NUMBERS) {
  document.getElementById(key).addEventListener('change', (event) => {
    patchSettings({ [key]: Number(event.target.value) });
  });
}

document.getElementById('shortcut').addEventListener('change', (event) => {
  patchSettings({ globalShortcut: event.target.value.trim() });
});

document.getElementById('theme').addEventListener('change', (event) => {
  patchSettings({ theme: event.target.value });
});

el.pauseBtn.addEventListener('click', async () => {
  const paused = await api.capture.setPaused(!(state.settings && state.settings.paused));
  applySettings({ ...state.settings, paused });
  toast(paused ? 'Capture paused' : 'Capture running');
});

el.clearBtn.addEventListener('click', async () => {
  await api.history.clear(true);
  state.selectedId = null;
  await refresh();
  toast('History cleared');
});

el.checkUpdatesBtn.addEventListener('click', async () => {
  el.checkUpdatesBtn.disabled = true;
  el.updateStatus.textContent = 'Checking GitHub...';
  try {
    renderUpdate(await api.updates.check());
  } finally {
    el.checkUpdatesBtn.disabled = false;
  }
});

el.downloadUpdateBtn.addEventListener('click', () => api.updates.download());

el.settingsBtn.addEventListener('click', () => { el.settingsSheet.hidden = false; });
el.closeSettings.addEventListener('click', () => { el.settingsSheet.hidden = true; });
el.openDataFolder.addEventListener('click', () => api.settings.openDataFolder());
el.quitBtn.addEventListener('click', () => api.window.quit());
el.minimizeBtn.addEventListener('click', () => api.window.minimize());
el.closeBtn.addEventListener('click', () => api.window.hide());

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (!el.settingsSheet.hidden) el.settingsSheet.hidden = true;
    else if (el.search.value) { el.search.value = ''; state.query = ''; refresh(); }
    else api.window.hide();
    return;
  }
  const typing = document.activeElement && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    if (typing && document.activeElement !== el.search) return;
    event.preventDefault();
    selectRelative(event.key === 'ArrowDown' ? 1 : -1);
    return;
  }
  if (event.key === 'Enter' && state.selectedId) {
    event.preventDefault();
    runAction('copy', state.selectedId);
    return;
  }
  if ((event.key === 'Delete' || event.key === 'Backspace') && state.selectedId && !typing) {
    event.preventDefault();
    runAction('remove', state.selectedId);
    return;
  }
  if (event.key === '/' && !typing) {
    event.preventDefault();
    el.search.focus();
  }
});

api.on('history:changed', () => refresh());
api.on('history:pruned', () => refresh());
api.on('settings:changed', (values) => applySettings(values));
api.on('update:status', (result) => renderUpdate(result));

// Timestamps are relative, so re-render every half minute to keep them honest.
setInterval(() => { if (state.items.length) render(); }, 30000);

(async function init() {
  applySettings(await api.settings.get());
  renderUpdate(await api.updates.last());
  await refresh();
  el.search.focus();
})();
