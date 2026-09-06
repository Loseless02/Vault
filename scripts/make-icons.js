'use strict';

// Renders assets/icon.png for electron-builder. Run: node scripts/make-icons.js
const fs = require('fs');
const path = require('path');
// icon.js only needs zlib, so it can be required outside Electron.
const { drawIcon } = require(path.join(__dirname, '..', 'src', 'main', 'icon.js'));

const out = path.join(__dirname, '..', 'assets');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'icon.png'), drawIcon(512));
console.log('wrote assets/icon.png');
