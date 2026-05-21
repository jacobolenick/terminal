'use strict';

const { copyFoundationBridge } = require('./copy-foundation-bridge');

/**
 * Ad-hoc codesign so Gatekeeper accepts the app when no Apple Developer ID cert is present.
 * Runs after the app bundle is fully assembled (asar + unpacked native modules).
 */
exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return;

  await copyFoundationBridge(context);

  if (process.env.SKIP_ADHOC_SIGN === '1') {
    console.log('[adhoc-sign] SKIP_ADHOC_SIGN=1 — using Developer ID sign + notarize only');
    return;
  }

  const { execFileSync } = require('child_process');
  const fs = require('fs');
  const path = require('path');

  const appFile = `${context.packager.appInfo.productFilename}.app`;
  const appPath = path.join(context.appOutDir, appFile);

  if (!fs.existsSync(appPath)) {
    console.warn('[adhoc-sign] Missing app bundle:', appPath);
    return;
  }

  console.log('[adhoc-sign] codesign --sign - (ad hoc):', appPath);
  execFileSync(
    '/usr/bin/codesign',
    [
      '--sign',
      '-',
      '--force',
      '--deep',
      '--timestamp=none',
      appPath,
    ],
    { stdio: 'inherit' }
  );
};
