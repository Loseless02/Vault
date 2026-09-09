#!/usr/bin/env node
'use strict';

// Launcher for `npx clip-vault`. Electron is a peer dependency, so it is
// installed alongside this package rather than bundled inside it.

const path = require('path');
const { spawn } = require('child_process');

let electronPath;
try {
  electronPath = require('electron');
} catch {
  console.error('ClipVault needs Electron to run.\n\n  npm install -g electron clip-vault\n');
  process.exit(1);
}

if (typeof electronPath !== 'string') {
  console.error('Electron did not resolve to an executable path. Reinstall it and try again.');
  process.exit(1);
}

const child = spawn(electronPath, [path.join(__dirname, '..')].concat(process.argv.slice(2)), {
  stdio: 'inherit',
  windowsHide: false
});

child.on('close', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code === null ? 1 : code);
});

child.on('error', (err) => {
  console.error('Failed to start ClipVault: ' + err.message);
  process.exit(1);
});
