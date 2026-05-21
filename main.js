const { app, BrowserWindow, ipcMain, nativeTheme, clipboard } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { spawnSync } = require('child_process');
const { suggestShellCommandHeuristic } = require('./lib/suggestShellCommand');
const { resolveFoundationBridgePath } = require('./lib/bridgePath');

const AI_CONSENT_VERSION = 1;

let mainWindow = null;
const ptyByTab = new Map();

function parseScreenshotTheme() {
  const arg = process.argv.find((x) => x.startsWith('--screenshot='));
  if (!arg) return null;
  const v = arg.split('=')[1];
  return v === 'dark' ? 'dark' : v === 'light' ? 'light' : null;
}

const screenshotTheme = parseScreenshotTheme();

function prefsPath() {
  return path.join(app.getPath('userData'), 'preferences.json');
}

function readShellMode() {
  try {
    const raw = fs.readFileSync(prefsPath(), 'utf8');
    const j = JSON.parse(raw);
    if (j && typeof j.shell === 'string') return j.shell;
  } catch (_) {}
  return 'auto';
}

function writeShellMode(mode) {
  let j = {};
  try {
    j = JSON.parse(fs.readFileSync(prefsPath(), 'utf8'));
  } catch (_) {}
  j.shell = mode;
  fs.mkdirSync(path.dirname(prefsPath()), { recursive: true });
  fs.writeFileSync(prefsPath(), JSON.stringify(j, null, 2), 'utf8');
}

function readPrefs() {
  try {
    const j = JSON.parse(fs.readFileSync(prefsPath(), 'utf8'));
    return j && typeof j === 'object' ? j : {};
  } catch (_) {
    return {};
  }
}

function writePrefs(mutator) {
  const j = readPrefs();
  mutator(j);
  fs.mkdirSync(path.dirname(prefsPath()), { recursive: true });
  fs.writeFileSync(prefsPath(), JSON.stringify(j, null, 2), 'utf8');
}

function aiPreferencePayload() {
  const j = readPrefs();
  const enabled = j.appleIntelligenceEnabled === true;
  const consentVersion = Number(j.appleIntelligenceConsentVersion) || 0;
  const bridge = resolveFoundationBridgePath(app.isPackaged, __dirname);
  return {
    appleIntelligenceEnabled: enabled,
    appleIntelligenceConsentVersion: consentVersion,
    bridgePresent: Boolean(bridge),
    supportsAppleIntelligence: process.platform === 'darwin',
    aiConsentVersionRequired: AI_CONSENT_VERSION,
  };
}

function foundationBridgePath() {
  return resolveFoundationBridgePath(app.isPackaged, __dirname);
}

function firstExisting(paths) {
  for (const p of paths) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

function bashExecutable() {
  return (
    firstExisting([
      '/opt/homebrew/bin/bash',
      '/usr/local/bin/bash',
      '/bin/bash',
    ]) || '/bin/bash'
  );
}

function zshExecutable() {
  return firstExisting(['/bin/zsh', '/usr/local/bin/zsh', '/opt/homebrew/bin/zsh']) || '/bin/zsh';
}

function getShell() {
  if (process.platform === 'win32') {
    return process.env.COMSPEC || 'cmd.exe';
  }

  const mode = readShellMode();
  if (mode === 'bash') return bashExecutable();
  if (mode === 'zsh') return zshExecutable();

  const fromEnv = process.env.ESPRESSO_SHELL || process.env.SHELL;
  if (fromEnv && fs.existsSync(fromEnv)) return fromEnv;

  try {
    const u = os.userInfo();
    if (u.shell && fs.existsSync(u.shell)) return u.shell;
  } catch (_) {}

  if (fs.existsSync('/bin/zsh')) return '/bin/zsh';
  if (fs.existsSync('/bin/bash')) return '/bin/bash';
  return '/bin/sh';
}

function shellPreferencePayload() {
  const resolved = getShell();
  const base = path.basename(resolved);
  return {
    mode: readShellMode(),
    resolved,
    label: base,
    supportsShellChoice: process.platform !== 'win32',
  };
}

function sendTheme() {
  if (!mainWindow?.webContents) return;
  mainWindow.webContents.send('theme-changed', {
    dark: nativeTheme.shouldUseDarkColors,
    highContrast: nativeTheme.shouldUseHighContrastColors,
  });
}

function windowBackgroundForTheme() {
  if (screenshotTheme === 'light') return '#F4F4F5';
  if (screenshotTheme === 'dark') return '#141416';
  return nativeTheme.shouldUseDarkColors ? '#141416' : '#F4F4F5';
}

function killAllPtys() {
  for (const proc of ptyByTab.values()) {
    try {
      proc.kill();
    } catch (_) {}
  }
  ptyByTab.clear();
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 880,
    minHeight: 520,
    backgroundColor: windowBackgroundForTheme(),
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 16, y: 14 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'app', 'index.html'));
  mainWindow.setTitle('Espresso Terminal');

  mainWindow.on('closed', () => {
    mainWindow = null;
    killAllPtys();
  });

  mainWindow.webContents.on('did-finish-load', () => {
    sendTheme();
    if (screenshotTheme) {
      const outDir = path.join(__dirname, 'website', 'images');
      const outFile = path.join(outDir, `hero-${screenshotTheme}.png`);
      setTimeout(async () => {
        try {
          fs.mkdirSync(outDir, { recursive: true });
          const img = await mainWindow.webContents.capturePage();
          fs.writeFileSync(outFile, img.toPNG());
          // eslint-disable-next-line no-console
          console.log('Saved screenshot:', outFile);
        } catch (err) {
          // eslint-disable-next-line no-console
          console.error('Screenshot failed:', err);
        }
        app.quit();
      }, 4000);
    }
  });
}

function spawnPtyForTab(tabId, cols, rows) {
  const pty = require('node-pty');
  const shell = getShell();
  const home = os.homedir();

  const proc = pty.spawn(shell, ['-l'], {
    name: 'xterm-256color',
    cols: Math.max(cols || 80, 20),
    rows: Math.max(rows || 24, 10),
    cwd: home,
    env: {
      ...process.env,
      TERM: 'xterm-256color',
      COLORTERM: 'truecolor',
    },
  });

  ptyByTab.set(tabId, proc);

  proc.onData((data) => {
    if (mainWindow?.webContents) {
      mainWindow.webContents.send('pty-data', { tabId, data });
    }
  });

  proc.onExit(() => {
    ptyByTab.delete(tabId);
    if (mainWindow?.webContents) {
      mainWindow.webContents.send('pty-exit', { tabId });
    }
  });
}

app.whenReady().then(() => {
  if (screenshotTheme === 'light' || screenshotTheme === 'dark') {
    nativeTheme.themeSource = screenshotTheme;
  }

  createWindow();

  nativeTheme.on('updated', () => {
    if (!screenshotTheme) sendTheme();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (screenshotTheme) {
    app.quit();
    return;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('theme-info', () => ({
  dark: nativeTheme.shouldUseDarkColors,
  highContrast: nativeTheme.shouldUseHighContrastColors,
}));

ipcMain.handle('shell-preference-get', () => shellPreferencePayload());

ipcMain.handle('shell-preference-set', (_e, payload) => {
  const m = payload && payload.mode;
  const allowed = ['auto', 'bash', 'zsh'];
  const mode = allowed.includes(m) ? m : 'auto';
  writeShellMode(mode);
  return shellPreferencePayload();
});

ipcMain.handle('pty-tab-create', (_e, { cols, rows }) => {
  const tabId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  spawnPtyForTab(tabId, cols, rows);
  return tabId;
});

ipcMain.on('pty-tab-close', (_e, tabId) => {
  const proc = ptyByTab.get(tabId);
  if (proc) {
    try {
      proc.kill();
    } catch (_) {}
    ptyByTab.delete(tabId);
  }
});

ipcMain.on('pty-input', (_e, payload) => {
  const { tabId, data } = payload || {};
  if (!tabId || data == null) return;
  const proc = ptyByTab.get(tabId);
  if (proc) proc.write(data);
});

ipcMain.on('pty-resize', (_e, payload) => {
  const { tabId, cols, rows } = payload || {};
  const proc = tabId ? ptyByTab.get(tabId) : null;
  if (proc && cols > 0 && rows > 0) {
    proc.resize(cols, rows);
  }
});

ipcMain.on('pty-kill-all', () => {
  killAllPtys();
});

ipcMain.handle('ai-preferences-get', () => aiPreferencePayload());

ipcMain.handle('ai-preferences-set', (_e, payload) => {
  const on = payload && payload.appleIntelligenceEnabled === true;
  writePrefs((j) => {
    j.appleIntelligenceEnabled = on;
    if (on) j.appleIntelligenceConsentVersion = AI_CONSENT_VERSION;
  });
  return aiPreferencePayload();
});

ipcMain.handle('copy-to-clipboard', (_e, { text } = {}) => {
  clipboard.writeText(String(text ?? ''));
  return true;
});

ipcMain.handle('nl-suggest-command', (_e, { text } = {}) => {
  const trimmed = String(text || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'empty' };
  }

  const home = os.homedir();
  const prefs = readPrefs();
  const useBridge =
    process.platform === 'darwin' &&
    prefs.appleIntelligenceEnabled === true &&
    Number(prefs.appleIntelligenceConsentVersion) >= AI_CONSENT_VERSION;

  let bridgeTried = false;
  if (useBridge) {
    const bp = foundationBridgePath();
    if (bp) {
      bridgeTried = true;
      const input = JSON.stringify({ prompt: trimmed, home });
      const r = spawnSync(bp, [], {
        input: input,
        encoding: 'utf8',
        maxBuffer: 2 * 1024 * 1024,
        timeout: 120000,
        env: { ...process.env },
      });
      if (!r.error && r.stdout) {
        try {
          const j = JSON.parse(r.stdout.trim());
          if (j.command && typeof j.command === 'string') {
            return {
              ok: true,
              command: j.command.trim(),
              source: 'apple_intelligence',
            };
          }
        } catch (_) {
          /* fall through to heuristic */
        }
      }
    }
  }

  const h = suggestShellCommandHeuristic(trimmed, home);
  if (h) {
    return {
      ok: true,
      command: h.command,
      source: 'heuristic',
      note:
        h.note ||
        (bridgeTried
          ? 'Apple Intelligence did not return a command; using an offline hint.'
          : undefined),
    };
  }

  return {
    ok: false,
    error: 'no_match',
    message:
      'No quick match. Enable Apple Intelligence (on supported Macs) or type the command directly.',
  };
});
