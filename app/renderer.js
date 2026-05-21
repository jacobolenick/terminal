(function () {
  const api = window.espresso;
  if (!api) return;

  const brandLogo = document.querySelector('.brand-logo');
  if (brandLogo && typeof api.brandLogoWordmark === 'function') {
    brandLogo.src = api.brandLogoWordmark();
  }

  const appEl = document.querySelector('.app');
  const terminalStack = document.getElementById('terminalStack');
  const tabList = document.getElementById('tabList');
  const shellHint = document.getElementById('shellHint');
  const shellPanel = document.getElementById('shellPanel');
  const shellSelect = document.getElementById('shellSelect');
  const btnAddTab = document.getElementById('btnAddTab');
  const appleIntelBlock = document.getElementById('appleIntelBlock');
  const aiOfflineHint = document.getElementById('aiOfflineHint');
  const aiEnabled = document.getElementById('aiEnabled');
  const nlInput = document.getElementById('nlInput');
  const nlSuggestBtn = document.getElementById('nlSuggestBtn');
  const nlResult = document.getElementById('nlResult');
  const nlCommand = document.getElementById('nlCommand');
  const nlSource = document.getElementById('nlSource');
  const nlError = document.getElementById('nlError');
  const nlApplyBtn = document.getElementById('nlApplyBtn');
  const nlCopyBtn = document.getElementById('nlCopyBtn');
  const nlBridgeWarn = document.getElementById('nlBridgeWarn');

  let lastSuggestion = '';

  function applyShellHint(payload) {
    if (!shellHint || !payload) return;
    shellHint.textContent = `${payload.label} · home folder`;
  }

  function xtermTheme(dark) {
    if (dark) {
      return {
        foreground: '#e8e8ec',
        background: '#0e0e10',
        cursor: '#7aa8e8',
        cursorAccent: '#0e0e10',
        selectionBackground: 'rgba(122, 168, 232, 0.35)',
        black: '#141416',
        red: '#e88f9a',
        green: '#5bc4b0',
        yellow: '#d4c56f',
        blue: '#7aa8e8',
        magenta: '#c89fd4',
        cyan: '#5bc4b0',
        white: '#e8e8ec',
        brightBlack: '#6e6e78',
        brightRed: '#f0a8b0',
        brightGreen: '#7ad4c4',
        brightYellow: '#e4d88a',
        brightBlue: '#9bbcf0',
        brightMagenta: '#d4b4e0',
        brightCyan: '#7ad4c4',
        brightWhite: '#f6f6f8',
      };
    }
    return {
      foreground: '#e6e6ea',
      background: '#1a1d22',
      cursor: '#5b8fd4',
      cursorAccent: '#1a1d22',
      selectionBackground: 'rgba(91, 143, 212, 0.35)',
      black: '#1a1d22',
      red: '#d96d7a',
      green: '#3d9a8a',
      yellow: '#c4a84a',
      blue: '#5b8fd4',
      magenta: '#a67bb8',
      cyan: '#3d9a8a',
      white: '#e6e6ea',
      brightBlack: '#5a5a62',
      brightRed: '#e88894',
      brightGreen: '#52b8a6',
      brightYellow: '#d4bc68',
      brightBlue: '#7aa8e8',
      brightMagenta: '#b894c8',
      brightCyan: '#52b8a6',
      brightWhite: '#f4f4f6',
    };
  }

  function applyChromeTheme(dark) {
    appEl.setAttribute('data-theme', dark ? 'dark' : 'light');
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  }

  const sessions = new Map();
  let activeTabId = null;
  let tabSerial = 0;
  let stackResizeObs = null;
  let unSubPty = null;
  let unSubExit = null;
  let resizeHandler = null;

  function getActiveSession() {
    return activeTabId ? sessions.get(activeTabId) : null;
  }

  function syncActivePtySize() {
    const s = getActiveSession();
    if (!s) return;
    s.fitAddon.fit();
    api.ptyResize(s.id, s.term.cols, s.term.rows);
  }

  function updateTabSelectionUI() {
    sessions.forEach((sess) => {
      const selected = sess.id === activeTabId;
      sess.tabBtn.setAttribute('aria-selected', selected ? 'true' : 'false');
      sess.slotEl.setAttribute('aria-selected', selected ? 'true' : 'false');
      sess.paneEl.classList.toggle('is-active', selected);
      if (selected) {
        sess.term.focus();
      }
    });
  }

  function selectTab(tabId) {
    if (!sessions.has(tabId)) return;
    activeTabId = tabId;
    updateTabSelectionUI();
    requestAnimationFrame(syncActivePtySize);
  }

  async function closeTab(tabId) {
    if (sessions.size <= 1) return;

    const sess = sessions.get(tabId);
    if (!sess) return;

    api.ptyTabClose(tabId);
    sess.term.dispose();
    sess.slotEl.remove();
    sess.paneEl.remove();
    sessions.delete(tabId);

    if (activeTabId === tabId) {
      const remaining = [...sessions.keys()];
      activeTabId = remaining[0] || null;
      updateTabSelectionUI();
      syncActivePtySize();
    }
  }

  function handlePtyExit(tabId) {
    const sess = sessions.get(tabId);
    if (!sess) return;
    sess.term.writeln(
      '\r\n\x1b[90m— Shell exited. Close the tab or open a new one.\x1b[0m'
    );
  }

  async function addTab() {
    tabSerial += 1;
    const label = `Tab ${tabSerial}`;

    const paneEl = document.createElement('div');
    paneEl.className = 'terminal-pane';
    terminalStack.appendChild(paneEl);

    const dark = appEl.getAttribute('data-theme') === 'dark';
    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'bar',
      fontSize: 13,
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      lineHeight: 1.35,
      scrollback: 5000,
      theme: xtermTheme(dark),
    });

    const fitAddon = new FitAddon.FitAddon();
    term.loadAddon(fitAddon);
    term.open(paneEl);
    fitAddon.fit();

    const tabId = await api.ptyTabCreate(term.cols, term.rows);

    const slotEl = document.createElement('div');
    slotEl.className = 'tab-slot';
    slotEl.dataset.tabId = tabId;

    const tabBtn = document.createElement('button');
    tabBtn.type = 'button';
    tabBtn.className = 'tab';
    tabBtn.setAttribute('role', 'tab');
    tabBtn.id = `tab-${tabId}`;
    tabBtn.setAttribute('aria-controls', `pane-${tabId}`);

    const labelEl = document.createElement('span');
    labelEl.className = 'tab-label';
    labelEl.textContent = label;
    tabBtn.appendChild(labelEl);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'tab-close';
    closeBtn.setAttribute('aria-label', `Close ${label}`);
    closeBtn.textContent = '×';

    slotEl.appendChild(tabBtn);
    slotEl.appendChild(closeBtn);
    tabList.appendChild(slotEl);

    paneEl.id = `pane-${tabId}`;
    paneEl.setAttribute('role', 'tabpanel');
    paneEl.setAttribute('aria-labelledby', `tab-${tabId}`);

    term.onData((d) => api.ptyInput(tabId, d));

    tabBtn.addEventListener('click', () => selectTab(tabId));
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeTab(tabId);
    });

    sessions.set(tabId, {
      id: tabId,
      term,
      fitAddon,
      paneEl,
      slotEl,
      tabBtn,
    });

    selectTab(tabId);
    try {
      const shellInfo = await api.shellPreferenceGet();
      applyShellHint(shellInfo);
    } catch (_) {
      shellHint.textContent = 'Your home folder';
    }
  }

  function sourceLabel(source) {
    if (source === 'apple_intelligence') {
      return 'Source: Apple Intelligence (on-device)';
    }
    if (source === 'heuristic') return 'Source: built-in hints (offline)';
    return '';
  }

  function setNlError(msg) {
    if (!nlError) return;
    if (msg) {
      nlError.textContent = msg;
      nlError.hidden = false;
    } else {
      nlError.textContent = '';
      nlError.hidden = true;
    }
  }

  async function syncAiUi() {
    if (typeof api.aiPreferencesGet !== 'function') return;
    try {
      const p = await api.aiPreferencesGet();
      if (p.supportsAppleIntelligence) {
        if (appleIntelBlock) appleIntelBlock.hidden = false;
        if (aiOfflineHint) aiOfflineHint.hidden = true;
        if (aiEnabled) aiEnabled.checked = p.appleIntelligenceEnabled === true;
        if (nlBridgeWarn) {
          nlBridgeWarn.hidden = !(
            p.supportsAppleIntelligence && p.bridgePresent === false
          );
        }
      } else {
        if (appleIntelBlock) appleIntelBlock.hidden = true;
        if (aiOfflineHint) aiOfflineHint.hidden = false;
        if (nlBridgeWarn) nlBridgeWarn.hidden = true;
      }
    } catch (_) {}
  }

  if (aiEnabled && typeof api.aiPreferencesSet === 'function') {
    aiEnabled.addEventListener('change', () => {
      api
        .aiPreferencesSet({ appleIntelligenceEnabled: aiEnabled.checked })
        .then(() => syncAiUi())
        .catch(() => {});
    });
  }

  if (nlSuggestBtn && typeof api.nlSuggestCommand === 'function') {
    nlSuggestBtn.addEventListener('click', async () => {
      setNlError('');
      if (nlResult) nlResult.hidden = true;
      const text = nlInput ? nlInput.value : '';
      nlSuggestBtn.disabled = true;
      try {
        const r = await api.nlSuggestCommand(text);
        if (r.ok && r.command) {
          lastSuggestion = r.command;
          if (nlCommand) nlCommand.textContent = r.command;
          if (nlSource) {
            const parts = [sourceLabel(r.source), r.note].filter(Boolean);
            nlSource.textContent = parts.join(' · ');
          }
          if (nlResult) nlResult.hidden = false;
        } else {
          setNlError(r.message || 'Could not suggest a command.');
        }
      } catch (_) {
        setNlError('Something went wrong. Try again.');
      } finally {
        nlSuggestBtn.disabled = false;
      }
    });
  }

  if (nlApplyBtn) {
    nlApplyBtn.addEventListener('click', () => {
      const s = getActiveSession();
      if (!s || !lastSuggestion) return;
      api.ptyInput(s.id, `${lastSuggestion}\n`);
    });
  }

  if (nlCopyBtn && typeof api.copyToClipboard === 'function') {
    nlCopyBtn.addEventListener('click', () => {
      if (!lastSuggestion) return;
      api.copyToClipboard(lastSuggestion);
    });
  }

  async function init() {
    const info = await api.themeInfo();
    applyChromeTheme(info.dark);

    unSubPty = api.onPtyData(({ tabId, data }) => {
      const sess = sessions.get(tabId);
      if (sess) sess.term.write(data);
    });

    unSubExit = api.onPtyExit(({ tabId }) => {
      handlePtyExit(tabId);
    });

    stackResizeObs = new ResizeObserver(() => {
      requestAnimationFrame(syncActivePtySize);
    });
    stackResizeObs.observe(terminalStack);

    resizeHandler = () => syncActivePtySize();
    window.addEventListener('resize', resizeHandler);

    api.onThemeChanged((payload) => {
      applyChromeTheme(payload.dark);
      sessions.forEach((sess) => {
        sess.term.options.theme = xtermTheme(payload.dark);
      });
    });

    if (typeof api.shellPreferenceGet === 'function') {
      try {
        const shellInfo = await api.shellPreferenceGet();
        if (shellPanel && shellInfo.supportsShellChoice === false) {
          shellPanel.hidden = true;
        }
        if (shellSelect && shellInfo.mode) {
          shellSelect.value = shellInfo.mode;
        }
        applyShellHint(shellInfo);
      } catch (_) {}
    }

    if (shellSelect && typeof api.shellPreferenceSet === 'function') {
      shellSelect.addEventListener('change', () => {
        api
          .shellPreferenceSet(shellSelect.value)
          .then((p) => applyShellHint(p))
          .catch(() => {});
      });
    }

    await addTab();
    await syncAiUi();
  }

  if (btnAddTab) {
    btnAddTab.addEventListener('click', () => {
      addTab().catch(() => {});
    });
  }

  document.querySelectorAll('.chip[data-cmd]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cmd = btn.getAttribute('data-cmd');
      const s = getActiveSession();
      if (!cmd || !s) return;
      api.ptyInput(s.id, `${cmd}\n`);
    });
  });

  init().catch(() => {});

  window.addEventListener('beforeunload', () => {
    if (resizeHandler) window.removeEventListener('resize', resizeHandler);
    if (stackResizeObs) stackResizeObs.disconnect();
    if (unSubPty) unSubPty();
    if (unSubExit) unSubExit();
    sessions.forEach((sess) => {
      try {
        sess.term.dispose();
      } catch (_) {}
    });
    sessions.clear();
    api.ptyKillAll();
  });
})();
