/* ===== TOUCANCODE APP.JS ===== */
'use strict';

// ===================== STATE =====================
const State = {
  files: {}, // id -> { id, name, content, language, dirty, folderId }
  folders: {}, // id -> { id, name, parentId }
  activeFileId: null,
  tabs: [], // [fileId, ...]
  extensions: {
    live: false,
    keysound: false,
    redline: false,
  },
  settings: {
    fontSize: 14,
    tabSize: 2,
    wordWrap: false,
    autocomplete: true,
    lineNumbers: true,
    minimap: false,
    theme: 'purple-dark',
    soundVolume: 0.3,
    autoSave: false,
    formatOnSave: false,
    cursorBlink: true,
  },
  termHistory: [],
  termHistoryIdx: -1,
  ctxTarget: null,
  liveOpen: false,
  acIndex: -1,
  acItems: [],
  errorLines: new Set(),
  recentFiles: [],
};

// ===================== UTILS =====================
const uid = () => Math.random().toString(36).slice(2, 9);
const $ = id => document.getElementById(id);
const ext = name => name.split('.').pop().toLowerCase();

function langFromExt(e) {
  const m = { html: 'HTML', css: 'CSS', js: 'JavaScript', ts: 'TypeScript', py: 'Python', json: 'JSON', md: 'Markdown', txt: 'Texto', java: 'Java', c: 'C', cpp: 'C++', rs: 'Rust', go: 'Go', php: 'PHP', rb: 'Ruby', sh: 'Shell' };
  return m[e] || ext.toUpperCase() || 'Texto';
}

function fileIcon(name) {
  const e = ext(name);
  const m = { html: '🌐', css: '🎨', js: '⚡', ts: '🔷', py: '🐍', json: '📋', md: '📝', txt: '📄', java: '☕', c: '⚙', cpp: '⚙', rs: '🦀', go: '🐹', php: '🐘', rb: '💎', sh: '💻' };
  return m[e] || '📄';
}

function notify(msg, type = 'ok') {
  const el = document.createElement('div');
  el.className = `notif ${type}`;
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2800);
}

function saveToStorage() {
  localStorage.setItem('toucancode_files', JSON.stringify(State.files));
  localStorage.setItem('toucancode_folders', JSON.stringify(State.folders));
  localStorage.setItem('toucancode_settings', JSON.stringify(State.settings));
  localStorage.setItem('toucancode_extensions', JSON.stringify(State.extensions));
  localStorage.setItem('toucancode_recent', JSON.stringify(State.recentFiles));
}

function loadFromStorage() {
  try {
    const f = localStorage.getItem('toucancode_files');
    const fo = localStorage.getItem('toucancode_folders');
    const s = localStorage.getItem('toucancode_settings');
    const ex = localStorage.getItem('toucancode_extensions');
    const re = localStorage.getItem('toucancode_recent');
    if (f) State.files = JSON.parse(f);
    if (fo) State.folders = JSON.parse(fo);
    if (s) State.settings = { ...State.settings, ...JSON.parse(s) };
    if (ex) State.extensions = { ...State.extensions, ...JSON.parse(ex) };
    if (re) State.recentFiles = JSON.parse(re);
  } catch (e) {}
}

// ===================== SPLASH =====================
window.addEventListener('load', () => {
  loadFromStorage();
  setTimeout(() => {
    const splash = $('splash');
    splash.classList.add('fade-out');
    setTimeout(() => {
      splash.remove();
      $('app').classList.remove('hidden');
      initApp();
    }, 600);
  }, 2000);
});

// ===================== INIT =====================
function initApp() {
  renderFileTree();
  renderTabs();
  renderExtensions();
  renderLearnList();
  applySettings();
  bindEvents();
  updateInfoBar();

  // Open recent or show welcome
  if (State.tabs.length > 0 && State.activeFileId) {
    openFile(State.activeFileId);
  } else {
    showWelcome();
  }
  renderRecentFiles();
  termPrint('Bem-vindo ao ToucanCode! 🦜 Digite "help" para ver os comandos disponíveis.', 'info');
}

// ===================== SPLASH status bar =====================
function appendStatusBar() {
  const sb = document.createElement('div');
  sb.className = 'statusbar';
  sb.innerHTML = `
    <div class="status-item"><span class="status-dot"></span><span>ToucanCode v1.0</span></div>
    <div class="status-item" id="sbLang">HTML</div>
    <div class="status-item" id="sbBranch">🌿 main</div>
    <div class="status-item" id="sbErrors">✓ Sem erros</div>
    <div class="status-item" id="sbExtBar"></div>
  `;
  $('app').appendChild(sb);
}

// ===================== FILE SYSTEM =====================
function createFile(name, content = '', folderId = null) {
  const id = uid();
  State.files[id] = {
    id, name, content: content || defaultContent(name),
    language: langFromExt(ext(name)),
    dirty: false,
    folderId,
  };
  saveToStorage();
  return id;
}

function defaultContent(name) {
  const e = ext(name);
  const d = {
    html: `<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n  <meta charset="UTF-8" />\n  <title>Minha Página</title>\n</head>\n<body>\n  <h1>Olá Mundo!</h1>\n</body>\n</html>`,
    css: `/* Estilos */\nbody {\n  margin: 0;\n  font-family: sans-serif;\n  background: #f0f0f0;\n}\n`,
    js: `// JavaScript\nconsole.log('Olá Mundo!');\n`,
    py: `# Python\nprint("Olá Mundo!")`,
    json: `{\n  "nome": "ToucanCode",\n  "versao": "1.0"\n}`,
    md: `# Título\n\nConteúdo aqui.`,
  };
  return d[e] || '';
}

function createFolder(name, parentId = null) {
  const id = uid();
  State.folders[id] = { id, name, parentId };
  saveToStorage();
  return id;
}

function openFile(id) {
  if (!State.files[id]) return;
  if (!State.tabs.includes(id)) State.tabs.push(id);
  State.activeFileId = id;
  $('welcomeScreen').classList.add('hidden');
  $('editorWrapper').classList.remove('hidden');
  const file = State.files[id];
  $('codeEditor').value = file.content;
  updateLineNumbers();
  updateInfoBar();
  renderTabs();
  renderFileTree();
  highlightErrorLines();
  if (State.extensions.live && file.language === 'HTML') triggerLivePreview();

  // add to recent
  State.recentFiles = [id, ...State.recentFiles.filter(r => r !== id)].slice(0, 8);
  saveToStorage();
}

function saveFile(id) {
  if (!id) return;
  const file = State.files[id];
  file.content = $('codeEditor').value;
  file.dirty = false;
  saveToStorage();
  notify(`💾 ${file.name} salvo!`);
  renderTabs();
}

function closeTab(id) {
  const idx = State.tabs.indexOf(id);
  State.tabs.splice(idx, 1);
  if (State.activeFileId === id) {
    State.activeFileId = State.tabs[Math.max(0, idx - 1)] || null;
    if (State.activeFileId) openFile(State.activeFileId);
    else showWelcome();
  }
  renderTabs();
}

function showWelcome() {
  $('welcomeScreen').classList.remove('hidden');
  $('editorWrapper').classList.add('hidden');
  State.activeFileId = null;
  renderRecentFiles();
}

function renderRecentFiles() {
  const el = $('recentArea');
  if (!el) return;
  const items = State.recentFiles.map(id => State.files[id]).filter(Boolean).slice(0, 5);
  if (!items.length) { el.innerHTML = ''; return; }
  el.innerHTML = '<p style="color:var(--text-dim);font-size:0.8rem;margin-bottom:6px">Recentes</p>' +
    items.map(f => `<div class="recent-item" data-id="${f.id}">${fileIcon(f.name)} ${f.name}</div>`).join('');
  el.querySelectorAll('.recent-item').forEach(el2 => {
    el2.addEventListener('click', () => openFile(el2.dataset.id));
  });
}

// ===================== TABS =====================
function renderTabs() {
  const container = $('fileTabs');
  container.innerHTML = '';
  State.tabs.forEach(id => {
    const file = State.files[id];
    if (!file) return;
    const tab = document.createElement('div');
    tab.className = 'tab-item' + (State.activeFileId === id ? ' active' : '');
    tab.innerHTML = `<span class="tab-dot ${file.dirty ? 'dirty' : ''}"></span>${fileIcon(file.name)} ${file.name}<button class="tab-close" data-id="${id}">✕</button>`;
    tab.addEventListener('click', e => { if (!e.target.classList.contains('tab-close')) openFile(id); });
    container.appendChild(tab);
  });
  container.querySelectorAll('.tab-close').forEach(btn => {
    btn.addEventListener('click', e => { e.stopPropagation(); closeTab(btn.dataset.id); });
  });
}

// ===================== FILE TREE =====================
function renderFileTree() {
  const tree = $('fileTree');
  tree.innerHTML = '';
  const rootFolders = Object.values(State.folders).filter(f => !f.parentId);
  const rootFiles = Object.values(State.files).filter(f => !f.folderId);
  rootFolders.forEach(folder => renderFolder(folder, tree));
  rootFiles.forEach(file => tree.appendChild(createFileEl(file)));
}

function renderFolder(folder, parent) {
  const div = document.createElement('div');
  div.className = 'folder-item';
  div.dataset.id = folder.id;
  div.innerHTML = `📁 ${folder.name}`;
  div.addEventListener('click', e => { e.stopPropagation(); toggleFolder(folder.id); });
  div.addEventListener('contextmenu', e => showCtxMenu(e, 'folder', folder.id));
  parent.appendChild(div);
  const children = document.createElement('div');
  children.className = 'folder-children';
  children.id = 'fc_' + folder.id;
  Object.values(State.files).filter(f => f.folderId === folder.id).forEach(f => children.appendChild(createFileEl(f)));
  Object.values(State.folders).filter(f => f.parentId === folder.id).forEach(f => renderFolder(f, children));
  parent.appendChild(children);
}

function toggleFolder(id) {
  const el = $('fc_' + id);
  if (el) el.classList.toggle('collapsed');
}

function createFileEl(file) {
  const div = document.createElement('div');
  div.className = 'file-item' + (State.activeFileId === file.id ? ' active' : '');
  div.dataset.id = file.id;
  div.innerHTML = `<span class="file-icon">${fileIcon(file.name)}</span>${file.name}`;
  div.addEventListener('click', () => openFile(file.id));
  div.addEventListener('contextmenu', e => showCtxMenu(e, 'file', file.id));
  return div;
}

// ===================== CONTEXT MENU =====================
function showCtxMenu(e, type, id) {
  e.preventDefault();
  State.ctxTarget = { type, id };
  const menu = $('ctxMenu');
  menu.classList.remove('hidden');
  menu.style.left = Math.min(e.clientX, window.innerWidth - 180) + 'px';
  menu.style.top = Math.min(e.clientY, window.innerHeight - 120) + 'px';
}

document.addEventListener('click', () => $('ctxMenu').classList.add('hidden'));

$('ctxRename').addEventListener('click', () => {
  if (!State.ctxTarget) return;
  const { type, id } = State.ctxTarget;
  const obj = type === 'file' ? State.files[id] : State.folders[id];
  const newName = prompt('Novo nome:', obj.name);
  if (newName) { obj.name = newName; saveToStorage(); renderFileTree(); renderTabs(); }
});

$('ctxDelete').addEventListener('click', () => {
  if (!State.ctxTarget) return;
  const { type, id } = State.ctxTarget;
  if (!confirm('Deletar?')) return;
  if (type === 'file') {
    delete State.files[id];
    State.tabs = State.tabs.filter(t => t !== id);
    if (State.activeFileId === id) showWelcome();
  } else {
    delete State.folders[id];
    Object.values(State.files).filter(f => f.folderId === id).forEach(f => { f.folderId = null; });
  }
  saveToStorage(); renderFileTree(); renderTabs();
});

$('ctxDuplicate').addEventListener('click', () => {
  if (!State.ctxTarget || State.ctxTarget.type !== 'file') return;
  const orig = State.files[State.ctxTarget.id];
  const newId = createFile('copy_' + orig.name, orig.content, orig.folderId);
  renderFileTree();
  notify('Duplicado!');
});

// ===================== EDITOR EVENTS =====================
const editor = $('codeEditor');

editor.addEventListener('input', () => {
  if (!State.activeFileId) return;
  State.files[State.activeFileId].content = editor.value;
  State.files[State.activeFileId].dirty = true;
  updateLineNumbers();
  renderTabs();
  updateInfoBar();
  if (State.settings.autocomplete) showAutocomplete();
  if (State.settings.autoSave) { clearTimeout(editor._saveTimer); editor._saveTimer = setTimeout(() => saveFile(State.activeFileId), 2000); }
  if (State.extensions.live && State.activeFileId && State.files[State.activeFileId].language === 'HTML') {
    clearTimeout(editor._liveTimer);
    editor._liveTimer = setTimeout(triggerLivePreview, 600);
  }
});

editor.addEventListener('keydown', e => {
  if (State.extensions.keysound) playKeySound();

  // TAB key -> insert spaces
  if (e.key === 'Tab') {
    e.preventDefault();
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    const spaces = ' '.repeat(State.settings.tabSize);
    editor.value = editor.value.substring(0, start) + spaces + editor.value.substring(end);
    editor.selectionStart = editor.selectionEnd = start + spaces.length;
    editor.dispatchEvent(new Event('input'));
    return;
  }

  // Auto-close brackets/quotes
  const pairs = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" };
  if (pairs[e.key]) {
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    if (start === end) {
      e.preventDefault();
      const ch = e.key + pairs[e.key];
      editor.value = editor.value.substring(0, start) + ch + editor.value.substring(end);
      editor.selectionStart = editor.selectionEnd = start + 1;
      editor.dispatchEvent(new Event('input'));
      return;
    }
  }

  // Autocomplete: Enter/Tab to accept
  if ((e.key === 'Enter' || e.key === 'Tab') && State.acItems.length && State.acIndex >= 0) {
    e.preventDefault();
    acceptAutocomplete();
    return;
  }
  if (e.key === 'ArrowDown' && State.acItems.length) { e.preventDefault(); State.acIndex = (State.acIndex + 1) % State.acItems.length; renderAcItems(); return; }
  if (e.key === 'ArrowUp' && State.acItems.length) { e.preventDefault(); State.acIndex = (State.acIndex - 1 + State.acItems.length) % State.acItems.length; renderAcItems(); return; }
  if (e.key === 'Escape') { hideAutocomplete(); return; }

  // F5 run
  if (e.key === 'F5') { e.preventDefault(); runCode(); }

  // Ctrl+S
  if (e.ctrlKey && e.key === 's') { e.preventDefault(); saveFile(State.activeFileId); }

  // Ctrl+Z undo (native)

  updateInfoBar();
});

editor.addEventListener('click', () => { hideAutocomplete(); updateInfoBar(); });
editor.addEventListener('scroll', () => { $('lineNumbers').scrollTop = editor.scrollTop; });

function updateLineNumbers() {
  if (!State.settings.lineNumbers) { $('lineNumbers').innerHTML = ''; return; }
  const lines = editor.value.split('\n').length;
  let html = '';
  for (let i = 1; i <= lines; i++) {
    const errClass = State.errorLines.has(i) ? ' error-line' : '';
    html += `<span class="line-num${errClass}">${i}</span>\n`;
  }
  $('lineNumbers').innerHTML = html;
}

function updateInfoBar() {
  if (!State.activeFileId) return;
  const file = State.files[State.activeFileId];
  $('infoLang').textContent = file.language;
  const pos = getCursorPos();
  $('infoCursor').textContent = `Ln ${pos.line}, Col ${pos.col}`;
}

function getCursorPos() {
  const val = editor.value.substring(0, editor.selectionStart);
  const lines = val.split('\n');
  return { line: lines.length, col: lines[lines.length - 1].length + 1 };
}

// ===================== LINE NUMBERS SYNC =====================
editor.addEventListener('scroll', () => { $('lineNumbers').style.marginTop = `-${editor.scrollTop}px`; });

// ===================== AUTOCOMPLETE =====================
const acKeywords = {
  html: [
    { text: '<!DOCTYPE html>', type: 'snippet' }, { text: '<html>', type: 'tag' }, { text: '<head>', type: 'tag' },
    { text: '<body>', type: 'tag' }, { text: '<div>', type: 'tag' }, { text: '<span>', type: 'tag' },
    { text: '<p>', type: 'tag' }, { text: '<a href="">', type: 'tag' }, { text: '<img src="" alt="">', type: 'tag' },
    { text: '<ul>', type: 'tag' }, { text: '<li>', type: 'tag' }, { text: '<form>', type: 'tag' },
    { text: '<input type="text">', type: 'tag' }, { text: '<button>', type: 'tag' }, { text: '<h1>', type: 'tag' },
    { text: '<h2>', type: 'tag' }, { text: '<script>', type: 'tag' }, { text: '<style>', type: 'tag' },
    { text: '<table>', type: 'tag' }, { text: '<tr>', type: 'tag' }, { text: '<td>', type: 'tag' },
    { text: '<nav>', type: 'tag' }, { text: '<header>', type: 'tag' }, { text: '<footer>', type: 'tag' },
    { text: '<section>', type: 'tag' }, { text: '<article>', type: 'tag' }, { text: '<main>', type: 'tag' },
  ],
  css: [
    { text: 'display: flex;', type: 'property' }, { text: 'display: grid;', type: 'property' },
    { text: 'position: relative;', type: 'property' }, { text: 'position: absolute;', type: 'property' },
    { text: 'background-color:', type: 'property' }, { text: 'border-radius:', type: 'property' },
    { text: 'font-family:', type: 'property' }, { text: 'font-size:', type: 'property' },
    { text: 'margin:', type: 'property' }, { text: 'padding:', type: 'property' },
    { text: 'color:', type: 'property' }, { text: 'width:', type: 'property' }, { text: 'height:', type: 'property' },
    { text: 'flex-direction:', type: 'property' }, { text: 'align-items:', type: 'property' },
    { text: 'justify-content:', type: 'property' }, { text: 'transition:', type: 'property' },
    { text: 'transform:', type: 'property' }, { text: 'animation:', type: 'property' },
    { text: 'box-shadow:', type: 'property' }, { text: 'z-index:', type: 'property' },
    { text: 'overflow:', type: 'property' }, { text: 'cursor: pointer;', type: 'property' },
    { text: '@media (max-width: 768px) {}', type: 'snippet' },
    { text: '@keyframes {}', type: 'snippet' },
  ],
  js: [
    { text: 'console.log()', type: 'function' }, { text: 'document.getElementById()', type: 'function' },
    { text: 'document.querySelector()', type: 'function' }, { text: 'addEventListener()', type: 'function' },
    { text: 'const ', type: 'keyword' }, { text: 'let ', type: 'keyword' }, { text: 'var ', type: 'keyword' },
    { text: 'function ', type: 'keyword' }, { text: 'return ', type: 'keyword' },
    { text: 'if () {}', type: 'snippet' }, { text: 'else {}', type: 'snippet' },
    { text: 'for (let i = 0; i < ; i++) {}', type: 'snippet' },
    { text: 'while () {}', type: 'snippet' }, { text: 'forEach()', type: 'function' },
    { text: 'map()', type: 'function' }, { text: 'filter()', type: 'function' },
    { text: 'fetch()', type: 'function' }, { text: 'async function () {}', type: 'snippet' },
    { text: 'await ', type: 'keyword' }, { text: 'Promise', type: 'keyword' },
    { text: 'setTimeout()', type: 'function' }, { text: 'setInterval()', type: 'function' },
    { text: 'JSON.parse()', type: 'function' }, { text: 'JSON.stringify()', type: 'function' },
    { text: 'localStorage.getItem()', type: 'function' }, { text: 'localStorage.setItem()', type: 'function' },
    { text: 'Math.random()', type: 'function' }, { text: 'Math.floor()', type: 'function' },
    { text: 'Array.from()', type: 'function' }, { text: 'Object.keys()', type: 'function' },
    { text: 'class {} ', type: 'snippet' }, { text: 'import {} from ""', type: 'snippet' },
    { text: 'export default ', type: 'keyword' }, { text: 'try {} catch(e) {}', type: 'snippet' },
    { text: 'switch () {}', type: 'snippet' }, { text: 'template literal ``', type: 'snippet' },
  ],
  py: [
    { text: 'print()', type: 'function' }, { text: 'def ', type: 'keyword' },
    { text: 'class ', type: 'keyword' }, { text: 'import ', type: 'keyword' },
    { text: 'from import', type: 'keyword' }, { text: 'if __name__ == "__main__":', type: 'snippet' },
    { text: 'for in range():', type: 'snippet' }, { text: 'while True:', type: 'snippet' },
    { text: 'try: except:', type: 'snippet' }, { text: 'return ', type: 'keyword' },
    { text: 'lambda ', type: 'keyword' }, { text: 'list()', type: 'function' },
    { text: 'dict()', type: 'function' }, { text: 'len()', type: 'function' },
    { text: 'range()', type: 'function' }, { text: 'enumerate()', type: 'function' },
    { text: 'isinstance()', type: 'function' }, { text: 'open()', type: 'function' },
  ],
};

function getWordAtCursor() {
  const pos = editor.selectionStart;
  const text = editor.value.substring(0, pos);
  const match = text.match(/[\w<@!.-]+$/);
  return match ? match[0] : '';
}

function showAutocomplete() {
  if (!State.settings.autocomplete) return;
  const word = getWordAtCursor();
  if (word.length < 1) { hideAutocomplete(); return; }
  const file = State.files[State.activeFileId];
  if (!file) return;
  const langKey = { HTML: 'html', CSS: 'css', JavaScript: 'js', Python: 'py' }[file.language] || 'js';
  const pool = acKeywords[langKey] || [];
  State.acItems = pool.filter(k => k.text.toLowerCase().startsWith(word.toLowerCase()) && k.text !== word).slice(0, 10);
  State.acIndex = 0;
  if (!State.acItems.length) { hideAutocomplete(); return; }
  renderAcItems();
  positionAcBox();
  $('autocompleteBox').classList.remove('hidden');
}

function renderAcItems() {
  const box = $('autocompleteBox');
  box.innerHTML = State.acItems.map((item, i) =>
    `<div class="ac-item${i === State.acIndex ? ' selected' : ''}" data-i="${i}">
      <span>${escHtml(item.text)}</span>
      <span class="ac-type">${item.type}</span>
    </div>`
  ).join('');
  box.querySelectorAll('.ac-item').forEach(el => {
    el.addEventListener('mousedown', e => { e.preventDefault(); State.acIndex = parseInt(el.dataset.i); acceptAutocomplete(); });
  });
}

function positionAcBox() {
  const box = $('autocompleteBox');
  const rect = editor.getBoundingClientRect();
  const pos = editor.selectionStart;
  const text = editor.value.substring(0, pos);
  const lines = text.split('\n');
  const line = lines.length;
  const col = lines[lines.length - 1].length;
  const lineH = parseFloat(getComputedStyle(editor).lineHeight) || 22;
  const charW = 8.4; // approx mono char width at 14px
  const top = rect.top + (line - 1) * lineH + lineH - editor.scrollTop;
  const left = rect.left + 48 + col * charW - editor.scrollLeft;
  box.style.top = Math.min(top, window.innerHeight - 220) + 'px';
  box.style.left = Math.min(left, window.innerWidth - 220) + 'px';
}

function acceptAutocomplete() {
  const item = State.acItems[State.acIndex];
  if (!item) return;
  const word = getWordAtCursor();
  const pos = editor.selectionStart;
  const before = editor.value.substring(0, pos - word.length);
  const after = editor.value.substring(pos);
  editor.value = before + item.text + after;
  editor.selectionStart = editor.selectionEnd = pos - word.length + item.text.length;
  editor.dispatchEvent(new Event('input'));
  hideAutocomplete();
}

function hideAutocomplete() {
  State.acItems = [];
  State.acIndex = -1;
  $('autocompleteBox').classList.add('hidden');
}

function escHtml(s) { return s.replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

// ===================== RUN CODE =====================
function runCode() {
  if (!State.activeFileId) { notify('Nenhum arquivo aberto!', 'err'); return; }
  const file = State.files[State.activeFileId];
  State.errorLines.clear();
  updateLineNumbers();
  $('errorPopup').classList.add('hidden');

  const lang = file.language;
  const code = editor.value;

  if (lang === 'HTML') {
    openLivePreview(code);
    return;
  }

  if (lang === 'JavaScript') {
    termPrint('▶ Executando JavaScript...', 'info');
    runJavaScript(code);
    return;
  }

  if (lang === 'CSS') {
    termPrint('▶ CSS carregado no preview (abra um HTML com Live).', 'info');
    return;
  }

  if (lang === 'Python') {
    termPrint('▶ Python: simulando execução...', 'info');
    simulatePython(code);
    return;
  }

  termPrint(`▶ Linguagem ${lang}: execute via terminal.`, 'warn');
}

function runJavaScript(code) {
  const logs = [];
  const origLog = console.log;
  const origWarn = console.warn;
  const origErr = console.error;
  console.log = (...a) => logs.push({ t: 'out', m: a.join(' ') });
  console.warn = (...a) => logs.push({ t: 'warn', m: a.join(' ') });
  console.error = (...a) => logs.push({ t: 'err', m: a.join(' ') });
  try {
    // eslint-disable-next-line no-new-func
    const fn = new Function(code);
    fn();
    logs.forEach(l => termPrint(l.m, l.t));
    termPrint('✓ Execução concluída.', 'ok');
  } catch (e) {
    console.log = origLog; console.warn = origWarn; console.error = origErr;
    const lineMatch = e.stack && e.stack.match(/<anonymous>:(\d+)/);
    const lineNum = lineMatch ? parseInt(lineMatch[1]) : null;
    logs.forEach(l => termPrint(l.m, l.t));
    termPrint('✗ Erro: ' + e.message, 'err');
    if (lineNum) {
      State.errorLines.add(lineNum);
      updateLineNumbers();
      showErrorPopup(e.message, lineNum);
    } else {
      showErrorPopup(e.message, null);
    }
  }
  console.log = origLog; console.warn = origWarn; console.error = origErr;
}

function simulatePython(code) {
  const lines = code.split('\n');
  const output = [];
  lines.forEach((line, i) => {
    const m = line.match(/^print\((.+)\)$/);
    if (m) {
      let val = m[1].trim();
      val = val.replace(/^["']|["']$/g, '');
      output.push({ t: 'out', m: val, line: i + 1 });
    }
    if (line.includes('SyntaxError')) output.push({ t: 'err', m: 'SyntaxError na linha ' + (i+1), line: i+1 });
  });
  if (!output.length) { termPrint('(sem saída)', 'info'); return; }
  output.forEach(o => termPrint(o.m, o.t));
  termPrint('✓ Execução simulada (Python roda no terminal nativo).', 'ok');
}

function showErrorPopup(msg, line) {
  const popup = $('errorPopup');
  $('errorPopupBody').innerHTML = `<strong>Mensagem:</strong> ${escHtml(msg)}\n${line ? `<strong>Linha:</strong> ${line}` : ''}`;
  popup.classList.remove('hidden');
}

$('closeErrorPopup').addEventListener('click', () => $('errorPopup').classList.add('hidden'));

// ===================== LIVE PREVIEW =====================
function openLivePreview(code) {
  State.liveOpen = true;
  $('livePanel').classList.remove('hidden');
  $('btnLive').classList.add('active');
  updateLiveFrame(code);
}

function updateLiveFrame(code) {
  const frame = $('liveFrame');
  const doc = frame.contentDocument || frame.contentWindow.document;
  // inject console interceptor
  const intercepted = code.replace('</body>', `
<script>
  window.onerror = function(msg, src, line) {
    parent.postMessage({type:'iframe-error', msg, line}, '*');
  };
  const orig = console.log;
  console.log = function(...a) { orig(...a); parent.postMessage({type:'iframe-log', msg: a.join(' ')}, '*'); };
  const origerr = console.error;
  console.error = function(...a) { origerr(...a); parent.postMessage({type:'iframe-err', msg: a.join(' ')}, '*'); };
</script>
</body>`);
  doc.open();
  doc.write(intercepted);
  doc.close();
  $('liveUrlText').textContent = 'live-preview://' + (State.files[State.activeFileId]?.name || 'index.html');
}

window.addEventListener('message', e => {
  if (!e.data) return;
  if (e.data.type === 'iframe-error') {
    termPrint(`[Live] Erro: ${e.data.msg} (Linha ${e.data.line})`, 'err');
    if (e.data.line) { State.errorLines.add(e.data.line); updateLineNumbers(); showErrorPopup(e.data.msg, e.data.line); }
  }
  if (e.data.type === 'iframe-log') termPrint('[Live] ' + e.data.msg, 'out');
  if (e.data.type === 'iframe-err') termPrint('[Live] ERR: ' + e.data.msg, 'err');
});

function triggerLivePreview() {
  if (!State.liveOpen) return;
  const file = State.files[State.activeFileId];
  if (!file) return;
  updateLiveFrame(editor.value);
}

$('btnCloseLive').addEventListener('click', () => {
  $('livePanel').classList.add('hidden');
  $('btnLive').classList.remove('active');
  State.liveOpen = false;
});

$('btnRefreshLive').addEventListener('click', () => {
  if (State.activeFileId) triggerLivePreview();
});

$('btnLive').addEventListener('click', () => {
  if (!State.activeFileId) { notify('Abra um arquivo HTML!', 'err'); return; }
  if ($('livePanel').classList.contains('hidden')) {
    openLivePreview(editor.value);
  } else {
    $('livePanel').classList.add('hidden');
    $('btnLive').classList.remove('active');
    State.liveOpen = false;
  }
});

$('btnRun').addEventListener('click', runCode);

// ===================== TERMINAL =====================
const termOutput = $('terminalOutput');
const termInput = $('termInput');

function termPrint(text, type = 'out') {
  const line = document.createElement('div');
  line.className = 'term-line ' + type;
  line.textContent = text;
  termOutput.appendChild(line);
  termOutput.scrollTop = termOutput.scrollHeight;
}

const termCommands = {
  help: () => {
    termPrint('Comandos disponíveis:', 'info');
    termPrint('  new <nome>         - Criar novo arquivo', 'out');
    termPrint('  open <nome>        - Abrir arquivo', 'out');
    termPrint('  save               - Salvar arquivo atual', 'out');
    termPrint('  ls                 - Listar arquivos', 'out');
    termPrint('  rm <nome>          - Deletar arquivo', 'out');
    termPrint('  run                - Executar arquivo atual', 'out');
    termPrint('  clear              - Limpar terminal', 'out');
    termPrint('  echo <texto>       - Imprimir texto', 'out');
    termPrint('  date               - Data/hora atual', 'out');
    termPrint('  whoami             - Usuário', 'out');
    termPrint('  pwd                - Diretório atual', 'out');
    termPrint('  ver                - Versão do ToucanCode', 'out');
    termPrint('  live               - Abrir/fechar Live Preview', 'out');
    termPrint('  font <tamanho>     - Mudar fonte do editor', 'out');
    termPrint('  node <código>      - Executar JS rápido', 'out');
    termPrint('  python <código>    - Simular Python', 'out');
    termPrint('  calc <expressao>   - Calculadora', 'out');
    termPrint('  color <cor>        - Mudar cor de destaque', 'out');
    termPrint('  toucan             - 🦜 ASCII art', 'out');
  },
  clear: () => { termOutput.innerHTML = ''; },
  ls: () => {
    const files = Object.values(State.files);
    if (!files.length) { termPrint('(sem arquivos)', 'info'); return; }
    files.forEach(f => termPrint(`  ${fileIcon(f.name)} ${f.name}  [${f.language}]`, 'out'));
  },
  save: () => { if (State.activeFileId) saveFile(State.activeFileId); else termPrint('Nenhum arquivo aberto.', 'warn'); },
  run: () => runCode(),
  date: () => termPrint(new Date().toLocaleString('pt-BR'), 'out'),
  whoami: () => termPrint('toucan-user', 'out'),
  pwd: () => termPrint('/toucancode/workspace', 'out'),
  ver: () => termPrint('ToucanCode v1.0.0 — O editor que faz seu código voar 🦜', 'info'),
  live: () => {
    if (!State.activeFileId) { termPrint('Abra um arquivo HTML primeiro.', 'warn'); return; }
    openLivePreview(editor.value);
    termPrint('Live Preview aberto!', 'ok');
  },
  toucan: () => {
    termPrint('      .  .', 'out');
    termPrint('   .  |  |  .', 'out');
    termPrint('    \\ | /| /', 'out');
    termPrint('     \\|/ |/', 'out');
    termPrint('  ---🦜---', 'out');
    termPrint('     /|  |\\', 'out');
    termPrint('    / |  | \\', 'out');
    termPrint('  ToucanCode 🎉', 'ok');
  },
};

termInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    const raw = termInput.value.trim();
    if (!raw) return;
    termPrint('toucan $ ' + raw, 'cmd');
    State.termHistory.unshift(raw);
    State.termHistoryIdx = -1;
    termInput.value = '';
    processTermCommand(raw);
  }
  if (e.key === 'ArrowUp') { State.termHistoryIdx = Math.min(State.termHistoryIdx + 1, State.termHistory.length - 1); termInput.value = State.termHistory[State.termHistoryIdx] || ''; }
  if (e.key === 'ArrowDown') { State.termHistoryIdx = Math.max(State.termHistoryIdx - 1, -1); termInput.value = State.termHistory[State.termHistoryIdx] || ''; }
});

function processTermCommand(raw) {
  const parts = raw.split(' ');
  const cmd = parts[0].toLowerCase();
  const args = parts.slice(1).join(' ');

  if (termCommands[cmd]) { termCommands[cmd](args); return; }

  if (cmd === 'new') {
    if (!args) { termPrint('Uso: new <nome>', 'warn'); return; }
    const id = createFile(args);
    renderFileTree();
    openFile(id);
    termPrint(`Arquivo "${args}" criado!`, 'ok');
    return;
  }

  if (cmd === 'open') {
    const file = Object.values(State.files).find(f => f.name === args);
    if (!file) { termPrint(`Arquivo "${args}" não encontrado.`, 'err'); return; }
    openFile(file.id);
    termPrint(`Abrindo ${args}...`, 'ok');
    return;
  }

  if (cmd === 'rm') {
    const file = Object.values(State.files).find(f => f.name === args);
    if (!file) { termPrint(`Arquivo "${args}" não encontrado.`, 'err'); return; }
    delete State.files[file.id];
    State.tabs = State.tabs.filter(t => t !== file.id);
    if (State.activeFileId === file.id) showWelcome();
    saveToStorage(); renderFileTree(); renderTabs();
    termPrint(`Arquivo "${args}" deletado.`, 'ok');
    return;
  }

  if (cmd === 'echo') { termPrint(args, 'out'); return; }

  if (cmd === 'node') {
    try {
      const result = eval(args); // eslint-disable-line
      termPrint(String(result), 'ok');
    } catch (e) { termPrint('Erro: ' + e.message, 'err'); }
    return;
  }

  if (cmd === 'python') {
    const m = args.match(/^print\((.+)\)$/);
    if (m) termPrint(m[1].replace(/["']/g, ''), 'ok');
    else termPrint('Simulação básica: use print() por enquanto.', 'warn');
    return;
  }

  if (cmd === 'calc') {
    try {
      const result = eval(args); // eslint-disable-line
      termPrint('= ' + result, 'ok');
    } catch (e) { termPrint('Expressão inválida.', 'err'); }
    return;
  }

  if (cmd === 'font') {
    const size = parseInt(args);
    if (isNaN(size) || size < 8 || size > 32) { termPrint('Use: font <8-32>', 'warn'); return; }
    State.settings.fontSize = size;
    applySettings();
    saveToStorage();
    termPrint(`Fonte: ${size}px`, 'ok');
    return;
  }

  if (cmd === 'color') {
    document.documentElement.style.setProperty('--accent', args);
    termPrint(`Cor de destaque: ${args}`, 'ok');
    return;
  }

  termPrint(`Comando desconhecido: "${cmd}". Digite "help" para ver os comandos.`, 'warn');
}

$('btnClearTerm').addEventListener('click', () => { termOutput.innerHTML = ''; });
$('btnToggleTerm').addEventListener('click', () => {
  $('terminalArea').classList.toggle('collapsed');
  $('btnToggleTerm').textContent = $('terminalArea').classList.contains('collapsed') ? '▲' : '▼';
});

// ===================== KEYBOARD SOUND =====================
let audioCtx = null;
function playKeySound() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.frequency.value = 200 + Math.random() * 100;
    osc.type = 'square';
    gain.gain.setValueAtTime(State.settings.soundVolume * 0.03, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.05);
    osc.start(); osc.stop(audioCtx.currentTime + 0.06);
  } catch (e) {}
}

// ===================== EXTENSIONS =====================
const extensionsData = [
  { id: 'live', name: '⚡ Live Preview', desc: 'Executa HTML/CSS/JS no navegador em tempo real enquanto você digita.', category: 'UI' },
  { id: 'keysound', name: '⌨ KeyboardSong', desc: 'Som mecânico de teclado enquanto digita. Recomendado para celular.', category: 'Fun' },
  { id: 'redline', name: '🔴 RedLine', desc: 'Deixa as linhas com erro em vermelho além do aviso padrão.', category: 'Dev' },
  { id: 'minimap', name: '🗺 Minimap', desc: 'Mostra um mini-mapa do código (visual)', category: 'UI' },
  { id: 'autosave', name: '💾 AutoSave', desc: 'Salva automaticamente a cada 2 segundos de inatividade.', category: 'Dev' },
  { id: 'rainbow', name: '🌈 Rainbow Brackets', desc: 'Colore colchetes e parênteses com cores diferentes.', category: 'UI' },
  { id: 'wordcount', name: '📊 Word Count', desc: 'Exibe contagem de palavras, linhas e caracteres na barra de status.', category: 'Dev' },
  { id: 'zen', name: '🧘 Zen Mode', desc: 'Esconde a interface e foca no código. Pressione ESC para sair.', category: 'UI' },
  { id: 'prettier', name: '✨ Auto Format', desc: 'Formata o código automaticamente ao salvar (HTML/CSS/JS básico).', category: 'Dev' },
  { id: 'gitblame', name: '📜 Git Blame', desc: 'Simulação de histórico de alterações por linha.', category: 'Dev' },
];

const installedExtensions = new Set(Object.entries(State.extensions).filter(([,v]) => v).map(([k]) => k));

function renderExtensions() {
  const list = $('extList');
  list.innerHTML = '';
  extensionsData.forEach(ext => {
    const card = document.createElement('div');
    card.className = 'ext-card';
    const isOn = installedExtensions.has(ext.id);
    card.innerHTML = `
      <div class="ext-name">${ext.name} <span class="ext-badge">${ext.category}</span></div>
      <div class="ext-desc">${ext.desc}</div>
      <button class="ext-btn${isOn ? ' installed' : ''}" data-id="${ext.id}">${isOn ? '✓ Instalado' : 'Instalar'}</button>
    `;
    card.querySelector('.ext-btn').addEventListener('click', btn => toggleExtension(ext.id, btn.target, card.querySelector('.ext-btn')));
    list.appendChild(card);
  });
}

function toggleExtension(id, el, btn) {
  const wasOn = installedExtensions.has(id);
  if (wasOn) {
    installedExtensions.delete(id);
    btn.textContent = 'Instalar';
    btn.classList.remove('installed');
    notify(`Extensão ${id} removida.`, 'info');
  } else {
    installedExtensions.add(id);
    btn.textContent = '✓ Instalado';
    btn.classList.add('installed');
    notify(`Extensão ${id} instalada! ✓`, 'ok');
  }
  // apply
  if (id === 'live') State.extensions.live = !wasOn;
  if (id === 'keysound') State.extensions.keysound = !wasOn;
  if (id === 'redline') State.extensions.redline = !wasOn;
  if (id === 'autosave') State.settings.autoSave = !wasOn;
  if (id === 'zen') { document.body.classList.toggle('zen-mode', !wasOn); }
  saveToStorage();
}

// ===================== LEARN =====================
const learnData = [
  {
    lang: 'HTML',
    title: 'Estrutura Básica HTML',
    desc: 'Aprenda a criar uma página HTML do zero.',
    content: `<h3>Estrutura Básica HTML</h3>
<p>Todo arquivo HTML começa com a declaração <!DOCTYPE html>. Isso diz ao navegador qual versão de HTML usar.</p>
<p>A estrutura básica é:</p>
<pre>&lt;!DOCTYPE html&gt;
&lt;html lang="pt-BR"&gt;
  &lt;head&gt;
    &lt;meta charset="UTF-8" /&gt;
    &lt;title&gt;Meu Site&lt;/title&gt;
  &lt;/head&gt;
  &lt;body&gt;
    &lt;h1&gt;Olá Mundo!&lt;/h1&gt;
    &lt;p&gt;Meu primeiro parágrafo.&lt;/p&gt;
  &lt;/body&gt;
&lt;/html&gt;</pre>
<p>&lt;head&gt; contém informações sobre a página (invisíveis). &lt;body&gt; contém o conteúdo visível.</p>`,
  },
  {
    lang: 'CSS',
    title: 'CSS: Estilizando Elementos',
    desc: 'Como aplicar estilos a elementos HTML.',
    content: `<h3>CSS Básico</h3>
<p>CSS (Cascading Style Sheets) é a linguagem para estilizar HTML. Você pode mudar cores, tamanhos, fontes e muito mais.</p>
<pre>/* Seleciona todos os parágrafos */
p {
  color: blue;
  font-size: 16px;
  margin: 10px;
}

/* Seleciona elemento por ID */
#meu-titulo {
  font-family: Arial;
  background-color: #f0f0f0;
}

/* Seleciona por classe */
.botao {
  background: purple;
  color: white;
  padding: 10px 20px;
  border-radius: 5px;
}</pre>`,
  },
  {
    lang: 'JavaScript',
    title: 'JavaScript: Primeiros Passos',
    desc: 'Variáveis, funções e manipulação do DOM.',
    content: `<h3>JavaScript Básico</h3>
<p>JavaScript é a linguagem que torna as páginas interativas.</p>
<pre>// Variáveis
const nome = "Maria";
let idade = 25;

// Função
function saudacao(nome) {
  return "Olá, " + nome + "!";
}

console.log(saudacao(nome)); // "Olá, Maria!"

// Manipular HTML
const botao = document.getElementById("meu-botao");
botao.addEventListener("click", function() {
  alert("Você clicou!");
});

// Condições
if (idade >= 18) {
  console.log("Adulto");
} else {
  console.log("Menor de idade");
}

// Laço
for (let i = 0; i < 5; i++) {
  console.log("Número: " + i);
}</pre>`,
  },
  {
    lang: 'Python',
    title: 'Python: Introdução',
    desc: 'Aprenda Python do zero com exemplos práticos.',
    content: `<h3>Python Básico</h3>
<p>Python é uma linguagem simples e poderosa, muito usada em ciência de dados, automação e web.</p>
<pre># Olá Mundo
print("Olá, Mundo!")

# Variáveis
nome = "João"
idade = 30
pi = 3.14

# Função
def somar(a, b):
    return a + b

resultado = somar(10, 5)
print(f"Resultado: {resultado}")

# Lista
frutas = ["maçã", "banana", "laranja"]
for fruta in frutas:
    print(fruta)

# Condição
if idade >= 18:
    print("Adulto")
else:
    print("Menor")

# Classe
class Pessoa:
    def __init__(self, nome):
        self.nome = nome
    
    def falar(self):
        print(f"Olá, sou {self.nome}")</pre>`,
  },
  {
    lang: 'CSS',
    title: 'Flexbox: Layout Moderno',
    desc: 'Use Flexbox para criar layouts responsivos facilmente.',
    content: `<h3>Flexbox</h3>
<p>Flexbox é um sistema de layout que facilita alinhar e distribuir elementos.</p>
<pre>/* Container */
.container {
  display: flex;
  flex-direction: row;      /* linha ou coluna */
  justify-content: center;  /* alinha no eixo principal */
  align-items: center;      /* alinha no eixo cruzado */
  gap: 10px;                /* espaço entre itens */
  flex-wrap: wrap;          /* quebra linha se necessário */
}

/* Item */
.item {
  flex: 1;   /* cresce igualmente */
  min-width: 200px;
}

/* Layout coluna em mobile */
@media (max-width: 600px) {
  .container {
    flex-direction: column;
  }
}</pre>`,
  },
  {
    lang: 'JavaScript',
    title: 'Async/Await e Fetch',
    desc: 'Como consumir APIs com JavaScript moderno.',
    content: `<h3>Fetch e Async/Await</h3>
<p>Para buscar dados de uma API, use fetch() com async/await.</p>
<pre>// Buscar dados de uma API
async function buscarUsuario(id) {
  try {
    const resposta = await fetch(
      \`https://jsonplaceholder.typicode.com/users/\${id}\`
    );
    
    if (!resposta.ok) {
      throw new Error("Erro na requisição");
    }
    
    const dados = await resposta.json();
    console.log(dados.name);
    return dados;
    
  } catch (erro) {
    console.error("Falhou:", erro.message);
  }
}

// Chamar a função
buscarUsuario(1).then(user => {
  document.body.innerHTML = \`&lt;h1&gt;\${user.name}&lt;/h1&gt;\`;
});</pre>`,
  },
];

function renderLearnList() {
  const list = $('learnList');
  list.innerHTML = '';
  learnData.forEach((item, i) => {
    const card = document.createElement('div');
    card.className = 'learn-card';
    card.innerHTML = `<div class="learn-lang">${item.lang}</div><div class="learn-title">${item.title}</div><div class="learn-desc">${item.desc}</div>`;
    card.addEventListener('click', () => openLesson(item));
    list.appendChild(card);
  });
}

function openLesson(item) {
  $('learnTitle').textContent = item.title;
  $('learnModalBody').innerHTML = item.content;
  $('modalLearn').classList.remove('hidden');
}

$('closeLearn').addEventListener('click', () => $('modalLearn').classList.add('hidden'));

// ===================== SETTINGS =====================
const settingsContent = {
  editor: () => `
    <div class="setting-section">Editor</div>
    ${settingRow('Tamanho da Fonte', 'Tamanho em px do código', `<input type="range" class="range-input" id="setFontSize" min="10" max="28" value="${State.settings.fontSize}" /><span id="fontSizeVal">${State.settings.fontSize}px</span>`)}
    ${settingRow('Tab Size', 'Espaços por Tab', `<select class="select-input" id="setTabSize"><option value="2" ${State.settings.tabSize===2?'selected':''}>2</option><option value="4" ${State.settings.tabSize===4?'selected':''}>4</option></select>`)}
    ${settingRow('Autocomplete', 'Sugestões de código', `<div class="toggle${State.settings.autocomplete?' on':''}" id="togAC"></div>`)}
    ${settingRow('Word Wrap', 'Quebra de linha automática', `<div class="toggle${State.settings.wordWrap?' on':''}" id="togWW"></div>`)}
    ${settingRow('Números de Linha', 'Mostrar numeração', `<div class="toggle${State.settings.lineNumbers?' on':''}" id="togLN"></div>`)}
    ${settingRow('Auto Salvar', 'Salva a cada 2s de inatividade', `<div class="toggle${State.settings.autoSave?' on':''}" id="togAS"></div>`)}
    <div class="setting-section">Aparência</div>
    ${settingRow('Volume do Som', 'Volume do teclado', `<input type="range" class="range-input" id="setVol" min="0" max="1" step="0.1" value="${State.settings.soundVolume}" />`)}
  `,
  appearance: () => `
    <div class="setting-section">Tema</div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin:14px 0;">
      ${[
        ['purple-dark', '#7c3aed', 'Roxo Escuro (padrão)'],
        ['blue-dark', '#2563eb', 'Azul Noturno'],
        ['green-dark', '#16a34a', 'Verde Hacker'],
        ['red-dark', '#dc2626', 'Vermelho Dark'],
        ['gold-dark', '#d97706', 'Gold Dark'],
      ].map(([id, color, label]) => `
        <div class="theme-btn" data-theme="${id}" data-color="${color}" style="cursor:pointer;padding:8px 16px;border-radius:6px;border:2px solid ${State.settings.theme===id?color:'var(--border)'};background:var(--bg-mid);color:${color};font-size:0.8rem;transition:.2s">
          <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${color};margin-right:6px;"></span>${label}
        </div>
      `).join('')}
    </div>
    <div class="setting-section">Fonte</div>
    ${settingRow('Família de Fonte', 'Fonte do editor', `<select class="select-input" id="setFontFamily">
      <option value="'JetBrains Mono', monospace">JetBrains Mono</option>
      <option value="'Courier New', monospace">Courier New</option>
      <option value="'Fira Code', monospace">Fira Code</option>
      <option value="monospace">Monospace</option>
    </select>`)}
  `,
  'extensions-set': () => `
    <div class="setting-section">Extensões Ativas</div>
    ${extensionsData.map(e => `
      <div class="setting-row">
        <div class="setting-label-group">
          <span class="setting-label">${e.name}</span>
          <span class="setting-desc">${e.desc}</span>
        </div>
        <div class="toggle${installedExtensions.has(e.id)?' on':''}" data-extid="${e.id}" id="togExt_${e.id}"></div>
      </div>
    `).join('')}
  `,
  atalhos: () => `
    <div class="setting-section">Atalhos de Teclado</div>
    ${[
      ['F5', 'Executar código'],
      ['Ctrl+S', 'Salvar arquivo'],
      ['Ctrl+Z', 'Desfazer'],
      ['Tab', 'Indentar'],
      ['Esc', 'Fechar autocomplete'],
      ['↑↓ no terminal', 'Histórico de comandos'],
      ['Ctrl+F5', 'Atualizar Live Preview'],
    ].map(([k, v]) => `
      <div class="setting-row">
        <span class="setting-label">${v}</span>
        <code style="background:var(--bg-editor);padding:3px 8px;border-radius:4px;font-family:var(--font-mono);font-size:0.8rem;color:var(--accent3)">${k}</code>
      </div>
    `).join('')}
  `,
  about: () => `
    <div class="about-logo">
      <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="60" cy="72" rx="28" ry="32" fill="#1a0a2e"/>
        <ellipse cx="60" cy="80" rx="18" ry="22" fill="#f0e6ff"/>
        <circle cx="60" cy="44" r="22" fill="#1a0a2e"/>
        <circle cx="66" cy="40" r="5" fill="#fff"/>
        <circle cx="67" cy="40" r="3" fill="#7c3aed"/>
        <path d="M72 46 Q105 42 108 52 Q108 62 72 58 Z" fill="#f59e0b"/>
        <path d="M72 46 L72 58 Q68 52 72 46Z" fill="#1a0a2e"/>
        <path d="M80 47 Q102 44 107 52" stroke="#ef4444" stroke-width="2" fill="none"/>
        <ellipse cx="60" cy="102" rx="10" ry="8" fill="#7c3aed"/>
      </svg>
      <div class="about-name">ToucanCode</div>
      <div class="about-ver">Versão 1.0.0 — O editor que faz seu código voar</div>
      <div class="about-links">
        <a href="#" class="about-link">📖 Docs</a>
        <a href="#" class="about-link">🐛 Report Bug</a>
        <a href="#" class="about-link">⭐ GitHub</a>
      </div>
    </div>
    <div style="text-align:center;color:var(--text-dim);font-size:0.8rem;margin-top:12px">
      Feito com ❤️ para desenvolvedores que gostam de voar alto<br>
      <span style="color:var(--accent3)">© 2025 ToucanCode</span>
    </div>
  `,
};

function settingRow(label, desc, control) {
  return `<div class="setting-row">
    <div class="setting-label-group">
      <span class="setting-label">${label}</span>
      <span class="setting-desc">${desc}</span>
    </div>
    ${control}
  </div>`;
}

function renderSettings(tab = 'editor') {
  $('settingsBody').innerHTML = settingsContent[tab]?.() || '';
  // bind toggles
  bindToggle('togAC', 'autocomplete');
  bindToggle('togWW', 'wordWrap');
  bindToggle('togLN', 'lineNumbers');
  bindToggle('togAS', 'autoSave');
  // font size
  const fs = $('setFontSize');
  if (fs) { fs.addEventListener('input', () => { State.settings.fontSize = parseInt(fs.value); $('fontSizeVal').textContent = fs.value + 'px'; applySettings(); saveToStorage(); }); }
  // tab size
  const ts = $('setTabSize');
  if (ts) { ts.addEventListener('change', () => { State.settings.tabSize = parseInt(ts.value); saveToStorage(); }); }
  // volume
  const vol = $('setVol');
  if (vol) { vol.addEventListener('input', () => { State.settings.soundVolume = parseFloat(vol.value); saveToStorage(); }); }
  // theme buttons
  document.querySelectorAll('.theme-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const color = btn.dataset.color;
      State.settings.theme = btn.dataset.theme;
      document.documentElement.style.setProperty('--accent', color);
      document.documentElement.style.setProperty('--accent-dim', color + '44');
      saveToStorage();
      document.querySelectorAll('.theme-btn').forEach(b => b.style.borderColor = 'var(--border)');
      btn.style.borderColor = color;
      notify(`Tema aplicado! 🎨`, 'ok');
    });
  });
  // extension toggles in settings
  document.querySelectorAll('[data-extid]').forEach(tog => {
    tog.addEventListener('click', () => {
      const id = tog.dataset.extid;
      const isOn = tog.classList.contains('on');
      tog.classList.toggle('on');
      if (id === 'live') State.extensions.live = !isOn;
      if (id === 'keysound') State.extensions.keysound = !isOn;
      if (id === 'redline') State.extensions.redline = !isOn;
      if (id === 'autosave') State.settings.autoSave = !isOn;
      if (!isOn) installedExtensions.add(id); else installedExtensions.delete(id);
      saveToStorage();
      renderExtensions();
    });
  });
  // font family
  const ff = $('setFontFamily');
  if (ff) ff.addEventListener('change', () => { editor.style.fontFamily = ff.value; $('lineNumbers').style.fontFamily = ff.value; saveToStorage(); });
}

function bindToggle(id, key) {
  const el = $(id);
  if (!el) return;
  el.addEventListener('click', () => {
    State.settings[key] = !State.settings[key];
    el.classList.toggle('on', State.settings[key]);
    applySettings();
    saveToStorage();
  });
}

$('btnSettings').addEventListener('click', () => {
  $('modalSettings').classList.remove('hidden');
  renderSettings('editor');
});
$('closeSettings').addEventListener('click', () => $('modalSettings').classList.add('hidden'));

document.querySelectorAll('.set-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.set-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    renderSettings(tab.dataset.stab);
  });
});

// ===================== APPLY SETTINGS =====================
function applySettings() {
  editor.style.fontSize = State.settings.fontSize + 'px';
  $('lineNumbers').style.fontSize = State.settings.fontSize + 'px';
  editor.style.whiteSpace = State.settings.wordWrap ? 'pre-wrap' : 'pre';
  $('lineNumbers').style.display = State.settings.lineNumbers ? 'block' : 'none';
  updateLineNumbers();
}

// ===================== ERROR HIGHLIGHTING =====================
function highlightErrorLines() {
  updateLineNumbers();
}

// ===================== SEARCH =====================
$('searchInput').addEventListener('input', () => {
  const q = $('searchInput').value.toLowerCase();
  const res = $('searchResults');
  if (!q || !State.activeFileId) { res.innerHTML = ''; return; }
  const lines = editor.value.split('\n');
  const hits = [];
  lines.forEach((line, i) => {
    if (line.toLowerCase().includes(q)) hits.push({ line: i + 1, text: line.trim() });
  });
  res.innerHTML = hits.slice(0, 20).map(h => `<div class="search-hit" data-line="${h.line}">L${h.line}: ${escHtml(h.text).replace(new RegExp(q, 'gi'), m => `<mark>${m}</mark>`)}</div>`).join('') || '<span style="color:var(--text-dim);font-size:0.8rem;padding:6px">Nenhum resultado</span>';
  res.querySelectorAll('.search-hit').forEach(el => {
    el.addEventListener('click', () => {
      const line = parseInt(el.dataset.line);
      const lines2 = editor.value.split('\n');
      let pos = 0;
      for (let i = 0; i < line - 1; i++) pos += lines2[i].length + 1;
      editor.focus();
      editor.setSelectionRange(pos, pos + lines2[line-1].length);
    });
  });
});

// ===================== SIDEBAR PANEL SWITCH =====================
document.querySelectorAll('.si-btn[data-panel]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.si-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.sidebar-panel').forEach(p => p.classList.remove('active'));
    const panel = $('panel-' + btn.dataset.panel);
    if (panel) panel.classList.add('active');
  });
});

// ===================== MOBILE =====================
$('mobileMenuBtn').addEventListener('click', () => {
  document.querySelector('.sidebar').classList.toggle('open');
});

// ===================== NEW FILE =====================
$('btnNewFile').addEventListener('click', () => { $('newFileName').value = ''; $('modalNewFile').classList.remove('hidden'); setTimeout(() => $('newFileName').focus(), 50); });
$('wBtnNew').addEventListener('click', () => { $('newFileName').value = ''; $('modalNewFile').classList.remove('hidden'); setTimeout(() => $('newFileName').focus(), 50); });
$('cancelNewFile').addEventListener('click', () => $('modalNewFile').classList.add('hidden'));
$('confirmNewFile').addEventListener('click', () => {
  const name = $('newFileName').value.trim();
  if (!name) return;
  const id = createFile(name);
  $('modalNewFile').classList.add('hidden');
  renderFileTree();
  openFile(id);
  notify(`📄 ${name} criado!`, 'ok');
});
$('newFileName').addEventListener('keydown', e => { if (e.key === 'Enter') $('confirmNewFile').click(); });

// NEW FOLDER
$('btnNewFolder').addEventListener('click', () => { $('newFolderName').value = ''; $('modalNewFolder').classList.remove('hidden'); setTimeout(() => $('newFolderName').focus(), 50); });
$('cancelNewFolder').addEventListener('click', () => $('modalNewFolder').classList.add('hidden'));
$('confirmNewFolder').addEventListener('click', () => {
  const name = $('newFolderName').value.trim();
  if (!name) return;
  createFolder(name);
  $('modalNewFolder').classList.add('hidden');
  renderFileTree();
  notify(`📁 Pasta "${name}" criada!`, 'ok');
});
$('newFolderName').addEventListener('keydown', e => { if (e.key === 'Enter') $('confirmNewFolder').click(); });

// SAVE
$('btnSave').addEventListener('click', () => {
  if (!State.activeFileId) return;
  const file = State.files[State.activeFileId];
  $('saveFileName').value = file.name;
  $('modalSave').classList.remove('hidden');
});
$('cancelSave').addEventListener('click', () => $('modalSave').classList.add('hidden'));
$('confirmSave').addEventListener('click', () => {
  if (!State.activeFileId) return;
  const file = State.files[State.activeFileId];
  const newName = $('saveFileName').value.trim();
  if (newName) { file.name = newName; file.language = langFromExt(ext(newName)); }
  saveFile(State.activeFileId);
  $('modalSave').classList.add('hidden');
  renderFileTree(); renderTabs(); updateInfoBar();
});

// LEARN
$('wBtnLearn').addEventListener('click', () => {
  document.querySelectorAll('.si-btn').forEach(b => b.classList.remove('active'));
  document.querySelector('.si-btn[data-panel="learn"]').classList.add('active');
  document.querySelectorAll('.sidebar-panel').forEach(p => p.classList.remove('active'));
  $('panel-learn').classList.add('active');
  document.querySelector('.sidebar').classList.add('open');
});

// Close modals on overlay click
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.classList.add('hidden'); });
});

// ===================== KEYBOARD SHORTCUTS =====================
document.addEventListener('keydown', e => {
  if (e.key === 'F5' && !$('editorWrapper').classList.contains('hidden')) { e.preventDefault(); runCode(); }
  if (e.ctrlKey && e.key === 's') { e.preventDefault(); saveFile(State.activeFileId); }
  if (e.ctrlKey && e.key === 'n') { e.preventDefault(); $('btnNewFile').click(); }
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden'));
    $('errorPopup').classList.add('hidden');
    hideAutocomplete();
  }
});

// ===================== STATUS BAR =====================
appendStatusBar();

// Update status bar periodically
setInterval(() => {
  const sbLang = $('sbLang');
  const sbErrors = $('sbErrors');
  const sbExtBar = $('sbExtBar');
  if (sbLang && State.activeFileId && State.files[State.activeFileId]) {
    sbLang.textContent = State.files[State.activeFileId].language;
  }
  if (sbErrors) {
    sbErrors.textContent = State.errorLines.size ? `⚠ ${State.errorLines.size} erro(s)` : '✓ Sem erros';
    sbErrors.style.color = State.errorLines.size ? 'var(--red)' : 'var(--green)';
  }
  if (sbExtBar) {
    const active = [];
    if (State.extensions.live) active.push('⚡Live');
    if (State.extensions.keysound) active.push('⌨Sound');
    if (State.extensions.redline) active.push('🔴Red');
    sbExtBar.textContent = active.join(' ');
  }
}, 1000);

// ===================== TERMINAL PANEL IN SIDEBAR =====================
$('panel-terminal-panel') && ($('panel-terminal-panel').innerHTML = '<div style="padding:10px;color:var(--text-dim);font-size:0.82rem">Use o terminal abaixo do editor.</div>');

// ===================== INIT DEMO FILES =====================
function createDemoFiles() {
  if (Object.keys(State.files).length === 0) {
    const htmlId = createFile('index.html', `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Meu Projeto</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <div class="container">
    <h1>🦜 ToucanCode</h1>
    <p>Seu editor de código favorito!</p>
    <button id="btn">Clique aqui</button>
  </div>
  <script src="script.js"></script>
</body>
</html>`);
    createFile('style.css', `/* Estilos */
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  background: linear-gradient(135deg, #0a0612, #1a0a3e);
  font-family: 'Inter', sans-serif;
  color: #e2d9f3;
}

.container {
  text-align: center;
  padding: 40px;
}

h1 {
  font-size: 2.5rem;
  margin-bottom: 16px;
  background: linear-gradient(135deg, #9d5cff, #f59e0b);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}

button {
  margin-top: 20px;
  padding: 12px 28px;
  background: #7c3aed;
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 1rem;
  cursor: pointer;
  transition: 0.2s;
}

button:hover {
  background: #9d5cff;
  transform: translateY(-2px);
  box-shadow: 0 0 20px #7c3aed88;
}`);
    createFile('script.js', `// JavaScript
const btn = document.getElementById('btn');
let count = 0;

btn.addEventListener('click', () => {
  count++;
  btn.textContent = \`Clicou \${count} vez\${count > 1 ? 'es' : ''}! 🦜\`;
  console.log('Botão clicado!', count, 'vez(es)');
});

console.log('Script carregado! Bem-vindo ao ToucanCode 🦜');`);
    openFile(htmlId);
    renderFileTree();
    renderTabs();
  }
}

// Wait for initApp, then create demo files if none
setTimeout(createDemoFiles, 100);