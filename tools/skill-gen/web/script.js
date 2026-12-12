(function () {
  /**
   * @template {HTMLElement} T
   * @param {string} id
   * @param {new () => T} kind
   * @returns {T}
   */
  function requireElement(id, kind) {
    var element = document.getElementById(id);
    if (!(element instanceof kind)) throw new Error('Missing or invalid element: ' + id);
    return element;
  }

  var fileInput = requireElement('fileInput', HTMLInputElement);
  var folderInput = requireElement('folderInput', HTMLInputElement);
  var featureNameEl = requireElement('featureName', HTMLInputElement);
  var modeEl = requireElement('mode', HTMLSelectElement);
  var folderPathEl = requireElement('folderPath', HTMLInputElement);
  var cliHintEl = requireElement('cliHint', HTMLElement);
  var statusTextEl = requireElement('statusText', HTMLElement);
  var helpBtn = document.getElementById('helpBtn');
  var closeHelpBtn = document.getElementById('closeHelpBtn');
  var helpModal = document.getElementById('helpModal');
  const langToggleBtn = document.getElementById('langToggleBtn');

  var indexEl = requireElement('indexHtml', HTMLTextAreaElement);
  var styleEl = requireElement('styleCss', HTMLTextAreaElement);
  var scriptEl = requireElement('scriptJs', HTMLTextAreaElement);
  var outputEl = requireElement('output', HTMLTextAreaElement);

  var generateBtn = requireElement('generateBtn', HTMLButtonElement);
  var downloadBtn = requireElement('downloadBtn', HTMLButtonElement);
  var copyBtn = requireElement('copyBtn', HTMLButtonElement);

  var isZh = (document.documentElement.lang || '').toLowerCase().indexOf('zh') === 0;
  var i18n = {
    en: {
      cliHintEmpty: 'Tip: enter a folder path to generate a CLI command.',
      loaded: 'Loaded {count}/3 expected files from {source}.',
      loading: 'Reading selected files…',
      ready: 'Inputs ready. Generate SKILL.md.',
      editing: 'Provide all 3 files before generating.',
      generationErr: 'Generation failed: ',
      noFiles: 'No expected source files selected.',
      duplicate: 'Duplicate source filename: {name}. Select only one feature.',
      mixed: 'Select source files from one directory.',
      tooLarge: '{name} exceeds the 1,000,000-character limit.',
      unsafePath: 'No command generated: use a simple path with letters, numbers, spaces, dots, underscores, hyphens and forward slashes (Windows drive paths are supported).',
      generating: 'Generating SKILL.md…',
      uploadErr: 'Failed to read uploaded files: ',
      folderErr: 'Failed to read folder files: ',
      missing: 'Provide all 3 files before generating.',
      missingAlert: 'Please provide index.html, style.css, and script.js.',
      generated: 'Generated SKILL.md for {name}.',
      downloaded: 'Downloaded SKILL.md.',
      noOutput: 'No output available to copy.',
      noClipboard: 'Clipboard API unavailable. Copy manually from output.',
      copied: 'Copied SKILL.md content to clipboard.',
      clipboardBlocked: 'Clipboard blocked by browser. Copy manually from output.',
      sourceUpload: 'Upload files',
      sourceFolder: 'Folder input'
    },
    zh: {
      cliHintEmpty: '提示：輸入資料夾路徑可自動產生 CLI 指令。',
      loaded: '已從 {source} 載入 {count}/3 個必要檔案。',
      loading: '正在讀取選取的檔案…',
      ready: '輸入已就緒，可產生 SKILL.md。',
      editing: '請先提供 3 個必要檔案再產生。',
      generationErr: '產生失敗：',
      noFiles: '未選取必要的原始檔案。',
      duplicate: '檔名重複：{name}。請只選取一個功能。',
      mixed: '請選取同一個資料夾中的原始檔案。',
      tooLarge: '{name} 超過 1,000,000 字元限制。',
      unsafePath: '未產生指令：請使用英數字、文字、空格、句點、底線、連字號及正斜線的簡單路徑（支援 Windows 磁碟機路徑）。',
      generating: '正在產生 SKILL.md…',
      uploadErr: '讀取上傳檔案失敗：',
      folderErr: '讀取資料夾檔案失敗：',
      missing: '請先提供 3 個必要檔案再產生。',
      missingAlert: '請提供 index.html、style.css 與 script.js。',
      generated: '已為 {name} 產生 SKILL.md。',
      downloaded: '已下載 SKILL.md。',
      noOutput: '目前沒有可複製的輸出。',
      noClipboard: '瀏覽器不支援剪貼簿 API，請手動複製。',
      copied: '已將 SKILL.md 內容複製到剪貼簿。',
      clipboardBlocked: '瀏覽器阻擋剪貼簿權限，請手動複製。',
      sourceUpload: '上傳檔案',
      sourceFolder: '資料夾輸入'
    }
  };

  /** @param {keyof typeof i18n.en} key */
  function t(key) {
    return (isZh ? i18n.zh : i18n.en)[key];
  }

  /** @param {string} msg @param {Record<string, string | number>} vars */
  function fmt(msg, vars) {
    return msg.replace(/\{([^}]+)\}/g, function (_, k) {
      return Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : _;
    });
  }

  /** @param {string} text @param {'success' | 'error' | null} type */
  function setStatus(text, type) {
    statusTextEl.textContent = text;
    statusTextEl.classList.remove('success', 'error');
    if (type) {
      statusTextEl.classList.add(type);
    }
  }

  /**
   * @typedef {{ kind: 'empty' | 'ready' | 'loading' | 'generating' | 'error', revision: number }
   * | { kind: 'generated', revision: number, markdown: string }} UiState
   */
  /** @type {UiState} */
  var state = { kind: 'empty', revision: 0 };
  const sourceNames = ['index.html', 'style.css', 'script.js'];

  /** @param {UiState} next @param {string} message @param {'success' | 'error' | null} type */
  function transition(next, message, type) {
    state = next;
    const generated = next.kind === 'generated';
    outputEl.value = generated ? next.markdown : '';
    downloadBtn.disabled = !generated;
    copyBtn.disabled = !generated;
    generateBtn.disabled = next.kind === 'loading' || next.kind === 'generating';
    statusTextEl.dataset.state = next.kind;
    setStatus(message, type);
  }

  function inputKind() {
    return indexEl.value.trim() && styleEl.value.trim() && scriptEl.value.trim() ? 'ready' : 'empty';
  }

  function inputChanged() {
    const kind = inputKind();
    transition({ kind, revision: state.revision + 1 }, t(kind === 'ready' ? 'ready' : 'editing'), null);
  }

  function clearInputs() {
    indexEl.value = '';
    styleEl.value = '';
    scriptEl.value = '';
  }

  /** @param {unknown} error */
  function errorMessage(error) {
    return error instanceof Error ? error.message : String(error);
  }

  /** @param {string} content @param {string} name */
  function validateLength(content, name) {
    if (content.length > SkillGen.MAX_INPUT_LENGTH) throw new Error(fmt(t('tooLarge'), { name }));
    return content;
  }

  /** @param {File} file */
  async function readFile(file) {
    // Bound bytes before allocating text; decoded UTF-16 length is authoritative.
    if (file.size > SkillGen.MAX_INPUT_LENGTH * 4 + 3) throw new Error(fmt(t('tooLarge'), { name: file.name }));
    return validateLength(await file.text(), file.name);
  }

  function updateCliHint() {
    let p = folderPathEl.value.trim();
    if (!p) {
      cliHintEl.textContent = t('cliHintEmpty');
      return;
    }
    // Normalize explicit Windows drive/UNC paths only. Do not reinterpret arbitrary
    // backslashes in POSIX or relative filenames.
    if (/^[A-Za-z]:[\\/]/.test(p) || /^\\\\/.test(p)) p = p.replace(/\\/g, '/');
    // A deliberately conservative cross-shell subset. Reject instead of guessing
    // how shell metacharacters, control characters or expansion should be escaped.
    if (!/^[\p{L}\p{N}\p{M} _./:-]+$/u.test(p)) {
      cliHintEl.textContent = t('unsafePath');
      return;
    }
    if (p.startsWith('-')) p = './' + p;
    cliHintEl.textContent = 'node tools/skill-gen/cli.js --dir "' + p + '" --out SKILL.md';
  }

  /** @param {File[]} files */
  function fileMapFromList(files) {
    /** @type {Map<string, File>} */
    const map = new Map();
    const parents = new Set();
    for (const f of files) {
      const name = f.name.toLowerCase();
      if (!sourceNames.includes(name)) continue;
      if (map.has(name)) throw new Error(fmt(t('duplicate'), { name }));
      map.set(name, f);
      const relative = f.webkitRelativePath || '';
      parents.add(relative.slice(0, relative.lastIndexOf('/') + 1));
    }
    if (parents.size > 1) throw new Error(t('mixed'));
    if (!map.size) throw new Error(t('noFiles'));
    return map;
  }

  /** @param {ArrayLike<File>} fileList @param {string} sourceLabel @param {'uploadErr' | 'folderErr'} errorKey */
  async function hydrateFromFiles(fileList, sourceLabel, errorKey) {
    const files = Array.from(fileList);
    if (!files.length) return; // Picker cancellation is not a replacement.
    const revision = state.revision + 1;
    clearInputs();
    transition({ kind: 'loading', revision }, t('loading'), null);
    try {
      const map = fileMapFromList(files);
      // Read into a temporary snapshot; never commit a partial or stale batch.
      const [html, css, js] = await Promise.all(sourceNames.map(name => {
        const file = map.get(name);
        return file ? readFile(file) : Promise.resolve('');
      }));
      if (state.revision !== revision) return;
      indexEl.value = html;
      styleEl.value = css;
      scriptEl.value = js;
      transition({ kind: inputKind(), revision }, fmt(t('loaded'), { count: map.size, source: sourceLabel }), null);
    } catch (error) {
      if (state.revision !== revision) return;
      transition({ kind: 'error', revision }, t(errorKey) + errorMessage(error), 'error');
    }
  }

  function openHelp() {
    if (!helpModal) return;
    helpModal.hidden = false;
    helpModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeHelp() {
    if (!helpModal) return;
    helpModal.hidden = true;
    helpModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  fileInput.addEventListener('change', function () {
    void hydrateFromFiles(fileInput.files || [], t('sourceUpload'), 'uploadErr');
    fileInput.value = '';
  });

  folderInput.addEventListener('change', function () {
    void hydrateFromFiles(folderInput.files || [], t('sourceFolder'), 'folderErr');
    folderInput.value = '';
  });

  folderPathEl.addEventListener('input', updateCliHint);
  updateCliHint();

  if (helpBtn) {
    helpBtn.addEventListener('click', openHelp);
  }

  if (langToggleBtn) {
    langToggleBtn.addEventListener('click', function () {
      var target = langToggleBtn.getAttribute('data-target');
      if (target) {
        window.location.href = target;
        return;
      }
      window.location.href = isZh ? './index.html' : './index.zh-TW.html';
    });
  }
  if (closeHelpBtn) {
    closeHelpBtn.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      closeHelp();
    });
  }
  if (helpModal) {
    helpModal.addEventListener('click', function (event) {
      if (event.target === helpModal) {
        closeHelp();
      }
    });
  }
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && helpModal && !helpModal.hidden) {
      closeHelp();
    }
  });

  [indexEl, styleEl, scriptEl, featureNameEl, modeEl].forEach(function (el) {
    el.addEventListener('input', inputChanged);
    el.addEventListener('change', inputChanged);
  });
  transition(state, statusTextEl.textContent || t('editing'), null);

  generateBtn.addEventListener('click', function () {
    if (state.kind === 'loading' || state.kind === 'generating') return;
    const revision = state.revision + 1;
    transition({ kind: 'generating', revision }, t('generating'), null);
    try {
      const indexHtml = validateLength(indexEl.value, 'index.html').trim();
      const styleCss = validateLength(styleEl.value, 'style.css').trim();
      const scriptJs = validateLength(scriptEl.value, 'script.js').trim();
      if (!indexHtml || !styleCss || !scriptJs) {
        transition({ kind: 'error', revision }, t('missing'), 'error');
        return;
      }
      const sourceName = (featureNameEl.value || 'Mini Feature').trim();
      const mode = modeEl.value;
      if (!SkillGen.isGeneratorMode(mode)) throw new Error('Invalid generator mode');
      const result = SkillGen.generateSkillMarkdown({ sourceName, mode, indexHtml, styleCss, scriptJs });
      transition({ kind: 'generated', revision, markdown: result.markdown }, fmt(t('generated'), { name: sourceName }), 'success');
    } catch (error) {
      transition({ kind: 'error', revision }, t('generationErr') + errorMessage(error), 'error');
    }
  });

  downloadBtn.addEventListener('click', function () {
    if (state.kind !== 'generated') return;
    var blob = new Blob([state.markdown], { type: 'text/markdown;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'SKILL.md';
    a.click();
    URL.revokeObjectURL(url);
    setStatus(t('downloaded'), 'success');
  });

  copyBtn.addEventListener('click', function () {
    if (state.kind !== 'generated') {
      setStatus(t('noOutput'), 'error');
      return;
    }

    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      setStatus(t('noClipboard'), 'error');
      return;
    }

    const revision = state.revision;
    navigator.clipboard.writeText(state.markdown).then(function () {
      if (state.revision === revision) setStatus(t('copied'), 'success');
    }).catch(function () {
      if (state.revision === revision) setStatus(t('clipboardBlocked'), 'error');
    });
  });
})();
