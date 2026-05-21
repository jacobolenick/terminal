'use strict';

/**
 * Copies the optional Swift helper (Foundation Models / Apple Intelligence) into
 * the app bundle Resources when a release binary exists locally.
 * @param {import('electron-builder').AfterPackContext} context
 */
async function copyFoundationBridge(context) {
  if (context.electronPlatformName !== 'darwin') return;

  const fs = require('fs');
  const path = require('path');

  const appFile = `${context.packager.appInfo.productFilename}.app`;
  const appPath = path.join(context.appOutDir, appFile);
  const resources = path.join(appPath, 'Contents', 'Resources');
  const projectRoot = path.join(__dirname, '..');

  const candidates = [
    path.join(
      projectRoot,
      'native',
      'EspressoFoundationBridge',
      '.build',
      'arm64-apple-macosx',
      'release',
      'EspressoFoundationBridge'
    ),
    path.join(
      projectRoot,
      'native',
      'EspressoFoundationBridge',
      '.build',
      'release',
      'EspressoFoundationBridge'
    ),
  ];

  let src = null;
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      src = c;
      break;
    }
  }

  if (!src) {
    console.log(
      '[foundation-bridge] No local build found — skipping. Run: npm run build:bridge'
    );
    return;
  }

  fs.mkdirSync(resources, { recursive: true });
  const dest = path.join(resources, 'EspressoFoundationBridge');
  fs.copyFileSync(src, dest);
  fs.chmodSync(dest, 0o755);
  console.log('[foundation-bridge] Copied to', dest);
}

module.exports = { copyFoundationBridge };
