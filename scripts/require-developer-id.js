'use strict';

/**
 * Fail fast before dist:release if no Developer ID Application cert (avoids unsigned DMG).
 */
const { execSync } = require('child_process');

if (process.platform !== 'darwin') {
  console.error('dist:release must be run on macOS.');
  process.exit(1);
}

let out;
try {
  out = execSync('/usr/bin/security find-identity -v -p codesigning', {
    encoding: 'utf8',
  });
} catch (e) {
  console.error('Could not list code signing identities.');
  process.exit(1);
}

if (!out.includes('Developer ID Application:')) {
  console.error(
    'No "Developer ID Application" certificate found in your keychain.\n' +
      'Install one from developer.apple.com (Apple Developer Program), then run:\n' +
      '  npm run dist:release\n' +
      'See build/NOTARIZE.txt for notarization environment variables.'
  );
  process.exit(1);
}
