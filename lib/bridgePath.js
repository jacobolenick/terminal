'use strict';

const fs = require('fs');
const path = require('path');

const CANDIDATE_REL = [
  ['native', 'EspressoFoundationBridge', '.build', 'arm64-apple-macosx', 'release', 'EspressoFoundationBridge'],
  ['native', 'EspressoFoundationBridge', '.build', 'release', 'EspressoFoundationBridge'],
];

/**
 * @param {boolean} packaged
 * @param {string} appRoot __dirname of main process
 * @returns {string | null}
 */
function resolveFoundationBridgePath(packaged, appRoot) {
  if (packaged) {
    const p = path.join(process.resourcesPath, 'EspressoFoundationBridge');
    return fs.existsSync(p) ? p : null;
  }
  for (const parts of CANDIDATE_REL) {
    const p = path.join(appRoot, ...parts);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

module.exports = { resolveFoundationBridgePath };
