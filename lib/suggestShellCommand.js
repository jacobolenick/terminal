'use strict';

/**
 * Offline plain-language → shell hints when Apple Intelligence / Foundation Models
 * is unavailable or disabled. Keeps suggestions conservative and local.
 */

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function expandHome(p, home) {
  if (!p) return p;
  return p.replace(/^~\b/, home).replace(/^~$/, home);
}

/**
 * @param {string} raw
 * @param {string} home
 * @returns {{ command: string, note?: string } | null}
 */
function suggestShellCommandHeuristic(raw, home) {
  const t = norm(raw);
  if (!t) return null;

  const h = home || process.env.HOME || '';

  if (
    /^(where am i|what folder am i in|current (folder|directory)|show (my )?path)\??$/.test(
      t
    )
  ) {
    return { command: 'pwd' };
  }

  if (
    /^(list (files|everything)( here)?|show (files|contents)|what'?s in (this )?folder)\??$/.test(
      t
    ) ||
    /^list (all )?files$/.test(t)
  ) {
    return { command: 'ls' };
  }

  if (
    /^(list (all )?files with details|show hidden|detailed list|list including hidden)\??$/.test(
      t
    )
  ) {
    return { command: 'ls -la' };
  }

  if (
    /^(go (to )?home|open home( folder)?|take me home|cd home)$/.test(t) ||
    t === 'home'
  ) {
    return { command: 'cd ~' };
  }

  if (/^clear( the)? (screen|terminal)$/.test(t) || t === 'clear') {
    return { command: 'clear' };
  }

  if (
    /open (my )?desktop( folder)? (in )?finder/.test(t) ||
    t === 'open desktop' ||
    t === 'show desktop in finder'
  ) {
    return { command: 'open ~/Desktop' };
  }

  if (/open (my )?documents( folder)? (in )?finder/.test(t) || t === 'open documents') {
    return { command: 'open ~/Documents' };
  }

  if (/open (my )?downloads( folder)? (in )?finder/.test(t) || t === 'open downloads') {
    return { command: 'open ~/Downloads' };
  }

  if (
    /open (this )?folder (in )?finder/.test(t) ||
    /^open finder (here|to (this folder|here))$/.test(t) ||
    t === 'open current folder in finder'
  ) {
    return { command: 'open .' };
  }

  if (/^open (my )?home (folder )?(in )?finder$/.test(t)) {
    return { command: 'open ~' };
  }

  let m = t.match(
    /^open (?:the )?folder (.+?) (?:in finder|with finder)$/
  );
  if (m) {
    const p = expandHome(m[1].replace(/^["']|["']$/g, ''), h);
    return { command: `open "${p.replace(/"/g, '\\"')}"` };
  }

  m = t.match(/^cd (?:to )?(.+)$/);
  if (m) {
    const p = expandHome(m[1].replace(/^["']|["']$/g, ''), h);
    if (!/^[a-z0-9_./~\- ]+$/i.test(p) || /[;&|>`$]/.test(p)) return null;
    return { command: `cd "${p}"` };
  }

  m = t.match(/^(?:make|create) (?:a )?folder (?:called |named )?(.+)$/);
  if (m) {
    const name = m[1].replace(/^["']|["']$/g, '').trim();
    if (!name || !/^[a-z0-9 _.\-]+$/i.test(name)) return null;
    return { command: `mkdir -p "${name.replace(/"/g, '\\"')}"` };
  }

  if (/^(disk space|how much space|show (disk )?usage)\??$/.test(t)) {
    return { command: 'df -h' };
  }

  if (/^git status$/.test(t) || /^show git status$/.test(t)) {
    return { command: 'git status' };
  }

  if (/^node version$/.test(t) || /^check node$/.test(t)) {
    return { command: 'node -v' };
  }

  return null;
}

module.exports = { suggestShellCommandHeuristic, norm };
