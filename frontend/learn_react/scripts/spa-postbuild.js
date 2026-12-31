/**
 * Copy CRA build output to Laravel public/spa for server-rendered CSP + nonce shell.
 */
/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');

const buildDir = path.join(__dirname, '..', 'build');
const spaOut = path.join(__dirname, '..', '..', '..', 'public', 'spa');

if (!fs.existsSync(buildDir)) {
  console.warn('[spa-postbuild] build/ missing — run npm run build first');
  process.exit(0);
}

fs.rmSync(spaOut, { recursive: true, force: true });
fs.cpSync(buildDir, spaOut, { recursive: true });
console.log('[spa-postbuild] copied', buildDir, '->', spaOut);
