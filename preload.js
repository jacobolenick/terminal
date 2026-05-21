const path = require('path');
const { pathToFileURL } = require('url');
const { contextBridge, ipcRenderer } = require('electron');

function brandLogoHref(filename) {
  const abs = path.join(__dirname, 'app', 'images', filename);
  return pathToFileURL(abs).href;
}

contextBridge.exposeInMainWorld('espresso', {
  brandLogoWordmark: () => brandLogoHref('logo-dark.png'),
  themeInfo: () => ipcRenderer.invoke('theme-info'),
  shellPreferenceGet: () => ipcRenderer.invoke('shell-preference-get'),
  shellPreferenceSet: (mode) =>
    ipcRenderer.invoke('shell-preference-set', { mode }),
  onThemeChanged: (cb) => {
    const fn = (_e, payload) => cb(payload);
    ipcRenderer.on('theme-changed', fn);
    return () => ipcRenderer.removeListener('theme-changed', fn);
  },
  ptyTabCreate: (cols, rows) =>
    ipcRenderer.invoke('pty-tab-create', { cols, rows }),
  ptyTabClose: (tabId) => ipcRenderer.send('pty-tab-close', tabId),
  ptyInput: (tabId, data) => ipcRenderer.send('pty-input', { tabId, data }),
  ptyResize: (tabId, cols, rows) =>
    ipcRenderer.send('pty-resize', { tabId, cols, rows }),
  ptyKillAll: () => ipcRenderer.send('pty-kill-all'),
  onPtyData: (cb) => {
    const fn = (_e, payload) => cb(payload);
    ipcRenderer.on('pty-data', fn);
    return () => ipcRenderer.removeListener('pty-data', fn);
  },
  onPtyExit: (cb) => {
    const fn = (_e, payload) => cb(payload);
    ipcRenderer.on('pty-exit', fn);
    return () => ipcRenderer.removeListener('pty-exit', fn);
  },
  aiPreferencesGet: () => ipcRenderer.invoke('ai-preferences-get'),
  aiPreferencesSet: (payload) =>
    ipcRenderer.invoke('ai-preferences-set', payload),
  nlSuggestCommand: (text) =>
    ipcRenderer.invoke('nl-suggest-command', { text }),
  copyToClipboard: (text) =>
    ipcRenderer.invoke('copy-to-clipboard', { text }),
});
