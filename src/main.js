import { invoke, convertFileSrc } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { getVersion } from '@tauri-apps/api/app';
import { open as openDialog, save as saveDialog, ask, message } from '@tauri-apps/plugin-dialog';
import { openUrl, openPath } from '@tauri-apps/plugin-opener';
import { EditorView, basicSetup } from 'codemirror';
import { EditorState, Compartment } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { markdown } from '@codemirror/lang-markdown';
import { oneDark } from '@codemirror/theme-one-dark';
import mermaid from 'mermaid';
import { renderMarkdown } from './markdown.js';
import { assistExtensions, configureAssist, formatCommands, insertItem, insertImagesAt } from './assist.js';
import { createHelpPanel } from './help.js';
import { MERMAID_TYPES, ALERT_TYPES, IMAGE_EXT, byId } from './snippets.js';
import { OS, IS_WIN, IS_MAC, SEP, keyLabel, fileUrl, fileUrlPath } from './platform.js';

const $ = (sel) => document.querySelector(sel);
const layout = $('#layout');
const previewPane = $('#preview-pane');
const preview = $('#preview');
const tocList = $('#toc-list');
const appWindow = getCurrentWindow();

const MD_EXT = /\.(md|markdown|mdown|mkd|txt)$/i;

let currentPath = null;
let savedText = ''; // last known disk content, with \n line endings (as the editor keeps it)
let eol = '\n'; // the file's own line ending, restored on save
let pendingDiskText = null;

// ---------- persisted preferences ----------

function pref(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
function setPref(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

let theme = pref('theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
let tocVisible = pref('toc', '1') === '1';
let splitRatio = Number(pref('split', '50')) || 50;
let zoom = Number(pref('zoom', '1')) || 1;
// Always start in reading mode; 'split' = editor | preview.
let mode = 'view';

// ---------- editor ----------

const themeCompartment = new Compartment();
const editorTheme = () => (theme === 'dark' ? oneDark : []);

function editorExtensions() {
  return [
    keymap.of([
      { key: 'Mod-s', run: () => (saveFile(), true) },
      { key: 'Mod-o', run: () => (pickFile(), true) },
    ]),
    basicSetup,
    markdown(),
    EditorView.lineWrapping,
    themeCompartment.of(editorTheme()),
    assistExtensions(),
    EditorView.updateListener.of((u) => {
      if (u.docChanged) {
        scheduleRender();
        updateTitle();
      }
    }),
  ];
}

const view = new EditorView({
  parent: $('#editor-pane'),
  state: EditorState.create({ doc: '', extensions: editorExtensions() }),
});

const getText = () => view.state.doc.toString();
const isDirty = () => getText() !== savedText;

// Replace content in place (keeps undo history and roughly the scroll position).
function replaceDoc(text) {
  const scrollTop = view.scrollDOM.scrollTop;
  const head = Math.min(view.state.selection.main.head, text.length);
  view.dispatch({
    changes: { from: 0, to: view.state.doc.length, insert: text },
    selection: { anchor: head },
  });
  view.scrollDOM.scrollTop = scrollTop;
}

// ---------- preview rendering ----------

let renderTimer = null;
let renderGen = 0;

function scheduleRender() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(renderPreview, 150);
}

const EMPTY_HTML = keyLabel(`
  <div class="empty">
    <div class="empty-icon">
      <svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>
    </div>
    <h2>No document open</h2>
    <p>Drag a <code>.md</code> file into this window, or</p>
    <button class="pill primary" data-action="open">Open file…</button>
    <div class="shortcuts">
      <span><kbd>Ctrl</kbd> <kbd>O</kbd> Open</span>
      <span><kbd>Ctrl</kbd> <kbd>E</kbd> Edit</span>
      <span><kbd>Ctrl</kbd> <kbd>B</kbd> Outline</span>
      <span><kbd>F5</kbd> Present</span>
      <span><kbd>Ctrl</kbd> <kbd>+</kbd> / <kbd>−</kbd> Zoom</span>
    </div>
    <p class="muted">Want .md files to open here on double-click? Go to <a href="#" data-action="settings">Settings</a>.</p>
  </div>`);

async function renderPreview() {
  const gen = ++renderGen;
  const text = getText();
  const scrollTop = previewPane.scrollTop;

  if (!currentPath && !text.trim()) {
    preview.innerHTML = EMPTY_HTML;
    buildToc([]);
    return;
  }

  const { html, toc } = renderMarkdown(text);
  preview.innerHTML = html;
  resolveImages(preview);
  addCopyButtons(preview);
  buildToc(toc);
  previewPane.scrollTop = scrollTop;
  await renderMermaid(preview, gen);
  updateProgress();
  sizePreviewInk();
}

function dirname(p) {
  const i = Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/'));
  return i >= 0 ? p.slice(0, i) : p;
}

function joinPath(dir, rel) {
  const parts = dir.split(/[\\/]/);
  for (const seg of rel.split(/[\\/]/)) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (parts.length > 1) parts.pop();
    } else parts.push(seg);
  }
  return parts.join(SEP);
}

function safeDecode(s) {
  try {
    return decodeURI(s);
  } catch {
    return s;
  }
}

function resolveLocal(src) {
  if (/^[a-z]:[\\/]/i.test(src) || src.startsWith('\\\\')) return src;
  if (!IS_WIN && /^\/(?!\/)/.test(src)) return safeDecode(src.split(/[?#]/)[0]); // absolute path
  if (/^file:\/\//i.test(src)) return fileUrlPath(src);
  if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(src)) return null; // http:, data:, etc.
  if (!currentPath) return null;
  return joinPath(dirname(currentPath), safeDecode(src.split(/[?#]/)[0]));
}

function resolveImages(root) {
  for (const img of root.querySelectorAll('img[src]')) {
    const local = resolveLocal(img.getAttribute('src'));
    if (local) img.src = convertFileSrc(local);
  }
}

function addCopyButtons(root) {
  for (const pre of root.querySelectorAll('pre')) {
    const code = pre.querySelector('code');
    if (!code) continue;
    const btn = document.createElement('button');
    btn.className = 'copy-btn';
    btn.textContent = 'Copy';
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        await navigator.clipboard.writeText(code.innerText);
        btn.textContent = 'Copied ✓';
        btn.classList.add('done');
      } catch {
        btn.textContent = 'Failed';
      }
      setTimeout(() => {
        btn.textContent = 'Copy';
        btn.classList.remove('done');
      }, 1500);
    });
    pre.appendChild(btn);
  }
}

// ---------- mermaid ----------

let mermaidTheme = null;
let mermaidSeq = 0;
const mermaidCache = new Map();

function escapeHtml(s) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

function syncMermaidTheme() {
  const wanted = theme === 'dark' ? 'dark' : 'default';
  if (wanted !== mermaidTheme) {
    mermaid.initialize({ startOnLoad: false, theme: wanted, securityLevel: 'strict' });
    mermaidTheme = wanted;
    mermaidCache.clear();
  }
  if (mermaidCache.size > 100) mermaidCache.clear();
}

async function renderMermaid(root, gen) {
  const blocks = root.querySelectorAll('.mermaid-block');
  if (!blocks.length) return;
  syncMermaidTheme();

  for (const el of blocks) {
    const src = decodeURIComponent(el.dataset.src);
    let svg = mermaidCache.get(src);
    if (!svg) {
      const id = `mmd-${++mermaidSeq}`;
      try {
        ({ svg } = await mermaid.render(id, src));
        mermaidCache.set(src, svg);
      } catch (e) {
        document.getElementById(`d${id}`)?.remove();
        if (gen !== renderGen) return;
        el.innerHTML = `<pre class="mermaid-error">Mermaid error: ${escapeHtml(String(e?.message ?? e))}</pre>`;
        continue;
      }
    }
    if (gen !== renderGen) return; // a newer render replaced the DOM
    el.innerHTML = svg;
  }
}

// A small rendered example (completion info, syntax help).
async function renderSample(source, el) {
  el.innerHTML = renderMarkdown(source).html;
  const blocks = el.querySelectorAll('.mermaid-block');
  if (!blocks.length) return;
  syncMermaidTheme();
  for (const b of blocks) {
    const src = decodeURIComponent(b.dataset.src);
    let svg = mermaidCache.get(src);
    if (!svg) {
      const id = `mmd-${++mermaidSeq}`;
      try {
        ({ svg } = await mermaid.render(id, src));
        mermaidCache.set(src, svg);
      } catch {
        document.getElementById(`d${id}`)?.remove();
        continue;
      }
    }
    b.innerHTML = svg;
  }
}

// ---------- table of contents ----------

// Heading ids the user collapsed; kept across re-renders while editing.
const collapsedToc = new Set();
const CHEVRON = '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" /></svg>';

function buildToc(toc) {
  tocList.innerHTML = '';
  if (!toc.length) {
    tocList.innerHTML = '<li class="toc-empty">(No headings)</li>';
    return;
  }
  // Nest headings by level: each heading owns the deeper ones that follow it.
  const root = { children: [] };
  const stack = [{ level: 0, node: root }];
  for (const item of toc) {
    while (stack.length > 1 && stack.at(-1).level >= item.level) stack.pop();
    const node = { item, children: [] };
    stack.at(-1).node.children.push(node);
    stack.push({ level: item.level, node });
  }
  renderTocNodes(root.children, tocList, 0);
  highlightToc();
}

function renderTocNodes(nodes, ul, depth) {
  for (const { item, children } of nodes) {
    const li = document.createElement('li');
    li.dataset.id = item.id;

    const row = document.createElement('div');
    row.className = 'toc-row';
    row.style.paddingLeft = `${depth * 14}px`;

    const toggle = document.createElement('button');
    toggle.className = 'toc-toggle';
    toggle.tabIndex = -1;
    if (children.length) {
      toggle.innerHTML = CHEVRON;
      toggle.title = 'Collapse / expand';
      toggle.addEventListener('click', () => setTocNodeCollapsed(li, !li.classList.contains('collapsed')));
    } else {
      toggle.classList.add('leaf');
    }

    const a = document.createElement('a');
    a.textContent = item.text || '(untitled)';
    a.href = `#${item.id}`;
    a.dataset.id = item.id;
    a.title = item.text;
    a.addEventListener('click', (e) => {
      e.preventDefault();
      goToHeading(item);
    });

    row.append(toggle, a);
    li.append(row);
    if (children.length) {
      const sub = document.createElement('ul');
      renderTocNodes(children, sub, depth + 1);
      li.append(sub);
      li.classList.add('has-children');
      li.classList.toggle('collapsed', collapsedToc.has(item.id));
    }
    ul.append(li);
  }
}

function setTocNodeCollapsed(li, collapsed) {
  li.classList.toggle('collapsed', collapsed);
  if (collapsed) collapsedToc.add(li.dataset.id);
  else collapsedToc.delete(li.dataset.id);
  highlightToc();
}

function setAllTocCollapsed(collapsed) {
  // A lone top-level heading is usually the document title: keep it open so
  // "collapse all" still shows the main sections.
  const roots = tocList.querySelectorAll(':scope > li');
  const keepOpen = collapsed && roots.length === 1 ? roots[0] : null;
  for (const li of tocList.querySelectorAll('li.has-children')) {
    setTocNodeCollapsed(li, collapsed && li !== keepOpen);
  }
}

function goToHeading(item) {
  if (mode === 'split') {
    // Scrolling the editor drives the preview through scroll sync.
    const line = view.state.doc.line(Math.min(item.line + 1, view.state.doc.lines));
    view.dispatch({
      selection: { anchor: line.from },
      effects: EditorView.scrollIntoView(line.from, { y: 'start' }),
    });
    return;
  }
  scrollPreviewTo(document.getElementById(item.id));
}

// Position of an element inside the preview scroller (works with CSS zoom).
function previewTop(el) {
  return el.getBoundingClientRect().top - previewPane.getBoundingClientRect().top + previewPane.scrollTop;
}

function scrollPreviewTo(el) {
  if (el) previewPane.scrollTo({ top: previewTop(el) - 16, behavior: 'smooth' });
}

function highlightToc() {
  const headings = preview.querySelectorAll('h1[id],h2[id],h3[id],h4[id],h5[id],h6[id]');
  let active = null;
  for (const h of headings) {
    if (previewTop(h) - 24 <= previewPane.scrollTop) active = h.id;
    else break;
  }
  if (!active && headings.length) active = headings[0].id;

  // If the current heading is hidden inside a collapsed branch, mark the
  // outermost collapsed ancestor instead.
  let target = tocList.querySelector(`a[data-id="${CSS.escape(active ?? '')}"]`);
  for (let li = target?.closest('li')?.parentElement.closest('li'); li; li = li.parentElement.closest('li')) {
    if (li.classList.contains('collapsed')) target = li.querySelector(':scope > .toc-row a');
  }
  for (const a of tocList.querySelectorAll('a')) a.classList.toggle('active', a === target);
}

$('#toc-expand').addEventListener('click', () => setAllTocCollapsed(false));
$('#toc-collapse').addEventListener('click', () => setAllTocCollapsed(true));

const progress = $('#progress');
function updateProgress() {
  const max = previewPane.scrollHeight - previewPane.clientHeight;
  progress.style.transform = `scaleX(${max > 0 ? previewPane.scrollTop / max : 0})`;
}

let tocRaf = 0;
previewPane.addEventListener('scroll', () => {
  cancelAnimationFrame(tocRaf);
  tocRaf = requestAnimationFrame(() => {
    highlightToc();
    updateProgress();
  });
});

// ---------- scroll sync (editor -> preview) ----------

let syncRaf = 0;
view.scrollDOM.addEventListener('scroll', () => {
  if (mode !== 'split') return;
  cancelAnimationFrame(syncRaf);
  syncRaf = requestAnimationFrame(syncPreviewToEditor);
});

function syncPreviewToEditor() {
  const scroller = view.scrollDOM;
  if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2) {
    previewPane.scrollTop = previewPane.scrollHeight;
    return;
  }
  const block = view.lineBlockAtHeight(scroller.scrollTop);
  const line = view.state.doc.lineAt(block.from).number - 1;

  const els = preview.querySelectorAll('[data-line]');
  let before = null;
  let after = null;
  for (const el of els) {
    const l = Number(el.dataset.line);
    if (l <= line) before = { el, l };
    else {
      after = { el, l };
      break;
    }
  }
  if (!before) {
    previewPane.scrollTop = 0;
    return;
  }
  const top = (el) => el.getBoundingClientRect().top - preview.getBoundingClientRect().top;
  let target = top(before.el);
  if (after && after.l > before.l) {
    const frac = (line - before.l) / (after.l - before.l);
    target += (top(after.el) - target) * frac;
  }
  previewPane.scrollTop = target - 12;
}

// ---------- files ----------

function fileName(p) {
  return p ? p.split(/[\\/]/).pop() : 'Untitled';
}

function updateTitle() {
  const dirty = isDirty();
  const name = fileName(currentPath);
  $('#file-name').textContent = currentPath ? name : 'Aime Markdown';
  $('#file-dir').textContent = currentPath ? dirname(currentPath) : '';
  $('#file-name').parentElement.title = currentPath ?? '';
  $('#file-dirty').hidden = !dirty;
  tabList.querySelector('.tab.active')?.classList.toggle('dirty', dirty);
  appWindow.setTitle(`${dirty ? '● ' : ''}${currentPath ? name + ' - ' : ''}Aime Markdown`);
}

// Reads a file, normalizing line endings to \n and remembering the original.
async function readFileText(path) {
  const raw = await invoke('read_file', { path });
  return { text: raw.replace(/\r\n?/g, '\n'), eol: raw.includes('\r\n') ? '\r\n' : '\n' };
}

// ---------- tabs ----------
// Each tab keeps its own document. The globals (currentPath, savedText, eol,
// pendingDiskText, the editor state) always describe the active tab; the
// others are parked in their tab objects.

const tabs = [];
let activeTab = null;
let windowCount = 1;
const tabList = $('#tab-list');

// Windows paths are case-insensitive and take either slash.
const normPath = (p) => (IS_WIN ? p.replace(/\//g, '\\').toLowerCase() : p);
const tabPath = (t) => (t === activeTab ? currentPath : t.path);
const tabDirty = (t) => (t === activeTab ? isDirty() : t.state.doc.toString() !== t.savedText);
const findTab = (path) => tabs.find((t) => tabPath(t) && normPath(tabPath(t)) === normPath(path));

function newTab(path = null, text = '', fileEol = '\n') {
  return {
    path,
    savedText: text,
    eol: fileEol,
    pending: null,
    state: EditorState.create({ doc: text, extensions: editorExtensions() }),
    scroll: 0,
    ink: [],
    toc: new Set(),
  };
}

function stashActiveTab() {
  if (!activeTab) return;
  Object.assign(activeTab, {
    path: currentPath,
    savedText,
    eol,
    pending: pendingDiskText,
    state: view.state,
    scroll: previewPane.scrollTop,
    ink: previewInk.take(),
    toc: new Set(collapsedToc),
  });
}

async function activateTab(tab) {
  if (tab === activeTab) return;
  if (presenting) await stopPresentation();
  stashActiveTab();
  activeTab = tab;
  currentPath = tab.path;
  savedText = tab.savedText;
  eol = tab.eol;
  pendingDiskText = tab.pending;
  $('#banner').hidden = tab.pending == null;
  view.setState(tab.state);
  applyTheme(); // the editor theme lives in each state
  collapsedToc.clear();
  for (const id of tab.toc) collapsedToc.add(id);
  renderTabs();
  updateTitle();
  await renderPreview();
  previewPane.scrollTop = tab.scroll;
  previewInk.put(tab.ink);
  updateProgress();
}

async function openFile(path) {
  const existing = findTab(path);
  if (existing) return activateTab(existing);
  let file;
  try {
    file = await readFileText(path);
  } catch (e) {
    await message(`Could not open file:\n${path}\n\n${e}`, { title: 'Error', kind: 'error' });
    return;
  }
  if (findTab(path)) return activateTab(findTab(path)); // opened meanwhile
  const tab = newTab(path, file.text, file.eol);
  // A blank, untouched Untitled tab is replaced rather than kept.
  if (activeTab && !currentPath && !getText()) {
    tabs.splice(tabs.indexOf(activeTab), 1, tab);
    previewInk.clear();
    activeTab = null;
  } else {
    tabs.splice(activeTab ? tabs.indexOf(activeTab) + 1 : tabs.length, 0, tab);
  }
  await activateTab(tab);
  invoke('watch_file', { path }).catch(() => {});
}

async function openFiles(paths) {
  for (const p of paths) await openFile(p);
}

async function closeTab(tab) {
  if (tabDirty(tab)) {
    await activateTab(tab);
    const ok = await ask(`"${fileName(tabPath(tab))}" has unsaved changes. Close it without saving?`, {
      title: 'Aime Markdown',
      kind: 'warning',
      okLabel: 'Close',
      cancelLabel: 'Cancel',
    });
    if (!ok) return false;
  }
  const path = tabPath(tab);
  if (path) invoke('unwatch_file', { path }).catch(() => {});
  const i = tabs.indexOf(tab);
  tabs.splice(i, 1);
  if (tab === activeTab) {
    activeTab = null;
    previewInk.clear();
    if (!tabs.length) tabs.push(newTab());
    await activateTab(tabs[Math.min(i, tabs.length - 1)]);
  } else {
    renderTabs();
  }
  return true;
}

const CLOSE_ICON = '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17" /></svg>';

function renderTabs() {
  // The tab strip appears once there is something to switch between or to
  // drag into another window.
  const hasFile = tabs.some((t) => tabPath(t));
  $('#tabs').hidden = !(tabs.length > 1 || (windowCount > 1 && hasFile));
  tabList.replaceChildren(
    ...tabs.map((t) => {
      const el = document.createElement('div');
      el.className = 'tab';
      el.classList.toggle('active', t === activeTab);
      el.classList.toggle('dirty', tabDirty(t));
      el.title = tabPath(t) ?? 'Untitled';
      el.innerHTML = `<span class="tab-name"></span><span class="tab-dot"></span><button class="tab-close" title="${keyLabel('Close (Ctrl+W)')}">${CLOSE_ICON}</button>`;
      el.querySelector('.tab-name').textContent = fileName(tabPath(t));
      el.tab = t;
      return el;
    }),
  );
  tabList.querySelector('.tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function cycleTab(step) {
  if (tabs.length < 2) return;
  activateTab(tabs[(tabs.indexOf(activeTab) + step + tabs.length) % tabs.length]);
}

tabList.addEventListener('click', (e) => {
  const el = e.target.closest('.tab');
  if (el && e.target.closest('.tab-close')) closeTab(el.tab);
});
tabList.addEventListener('auxclick', (e) => {
  const el = e.target.closest('.tab');
  if (el && e.button === 1) closeTab(el.tab);
});
tabList.addEventListener('mousedown', (e) => {
  if (e.button === 1) e.preventDefault(); // no autoscroll on middle-click
});
tabList.addEventListener('wheel', (e) => {
  if (e.ctrlKey) return;
  tabList.scrollLeft += e.deltaY;
});
$('#tab-new').addEventListener('click', () => pickFile());

// Dragging a tab reorders it. Outside its window a card with the file name
// follows the cursor and the window under it is outlined; dropping there
// moves the tab into that window, or into a new window over empty space.
// Outside the window the app follows the mouse itself (tab_drag_start) and
// reports through tabDrag, as pointer events stop being reliable there.
let tabDrag = null; // { over(kind), drop({ over, at, target }) } while a tab is dragged
// Slides the strip's tabs from where they were (`before`: element -> left)
// to where they are now, so a reorder is visible.
function slideTabs(before, skip) {
  for (const n of tabList.children) {
    const from = before.get(n);
    if (n === skip || from === undefined) continue;
    const dx = from - n.getBoundingClientRect().left;
    if (Math.abs(dx) > 0.5) {
      n.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
    }
  }
}

tabList.addEventListener('pointerdown', (e) => {
  const first = e.target.closest('.tab');
  if (!first || e.button !== 0 || e.target.closest('.tab-close')) return;
  const tab = first.tab;
  activateTab(tab); // re-renders the strip, so the element is looked up each time
  const tabEl = () => [...tabList.children].find((n) => n.tab === tab);
  const x0 = e.clientX;
  const y0 = e.clientY;
  const grab = e.clientX - first.getBoundingClientRect().left; // where in the tab it was grabbed
  const movable = !!tabPath(tab); // an Untitled tab can only be reordered
  let dragging = false;
  let done = false;
  let over = 'self'; // 'self' (this window), 'other' (another window), 'new' or 'none'
  let lastX = e.clientX;
  tabList.setPointerCapture(e.pointerId);

  // The dragged tab is lifted and follows the pointer along the strip.
  const follow = () => {
    const el = tabEl();
    if (!el) return;
    el.classList.add('dragging');
    el.style.transform = 'none';
    if (over !== 'self') return;
    const strip = tabList.getBoundingClientRect();
    const left = Math.min(Math.max(lastX - grab, strip.left), strip.right - el.offsetWidth);
    el.style.transform = `translateX(${left - el.getBoundingClientRect().left}px)`;
  };
  const settle = () => {
    const el = tabEl();
    if (!el) return;
    const from = el.getBoundingClientRect().left;
    el.classList.remove('dragging', 'tearing');
    el.style.transform = '';
    const dx = from - el.getBoundingClientRect().left;
    if (Math.abs(dx) > 0.5) {
      el.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
    }
  };

  const finish = async (where, at, target) => {
    if (done) return;
    done = true;
    tabDrag = null;
    tabList.removeEventListener('pointermove', move);
    tabList.removeEventListener('pointerup', up);
    tabList.removeEventListener('pointercancel', up);
    if (tabList.hasPointerCapture(e.pointerId)) tabList.releasePointerCapture(e.pointerId);
    document.body.classList.remove('tab-dragging');
    if (!dragging) return;
    if (where === 'other' || where === 'new') {
      const result = await moveTabOut(tab, at, target);
      if (result !== 'none') return;
    }
    settle();
    tabs.splice(0, tabs.length, ...[...tabList.children].map((n) => n.tab));
    setTimeout(renderTabs, 170);
  };
  // Outside Windows the app cannot read the mouse button (nor, on Wayland,
  // the cursor), so the page reports the pointer while it drags.
  const report = (ev, down) => {
    if (IS_WIN || !movable) return;
    const [x, y] = [ev.screenX * devicePixelRatio, ev.screenY * devicePixelRatio];
    invoke('tab_drag_pointer', { x, y, down }).catch(() => {});
  };
  const move = (ev) => {
    if (done || (!dragging && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6)) return;
    lastX = ev.clientX;
    if (!dragging) {
      dragging = true;
      document.body.classList.add('tab-dragging');
      if (movable) {
        tabDrag = {
          over: (kind) => {
            over = kind;
            tabEl()?.classList.toggle('tearing', kind !== 'self');
            follow();
          },
          drop: ({ over, at, target }) => finish(over, at, target),
        };
        const strip = Math.round(tabList.getBoundingClientRect().bottom * devicePixelRatio);
        invoke('tab_drag_start', {
          name: fileName(tabPath(tab)),
          dark: theme === 'dark',
          canNew: tabs.length > 1,
          strip,
        }).catch(() => finish('self'));
      }
    }
    report(ev, true);
    if (over === 'self') {
      // Move the tab's slot once the pointer passes the middle of a neighbour.
      const el = tabEl();
      const target = [...tabList.children].find((n) => {
        const r = n.getBoundingClientRect();
        return n !== el && ev.clientX >= r.left && ev.clientX <= r.right;
      });
      if (el && target) {
        const r = target.getBoundingClientRect();
        const ref = ev.clientX > r.left + r.width / 2 ? target.nextSibling : target;
        if (ref !== el && ref !== el.nextSibling) {
          const before = new Map([...tabList.children].map((n) => [n, n.getBoundingClientRect().left]));
          tabList.insertBefore(el, ref);
          slideTabs(before, el);
        }
      }
    }
    follow();
  };
  const up = (ev) => {
    if (!dragging || !movable) return finish('self');
    report(ev, false);
    // The app sees the button go up as well and reports the drop (tabDrag.drop);
    // this only cleans up if that never comes.
    setTimeout(() => {
      if (done) return;
      invoke('tab_drag_end').catch(() => {});
      finish('self');
    }, 1000);
  };
  tabList.addEventListener('pointermove', move);
  tabList.addEventListener('pointerup', up);
  tabList.addEventListener('pointercancel', up);
});

// `at`: drop point in physical screen pixels (the cursor when omitted);
// `target`: label of the window it was dropped on, when known.
async function moveTabOut(tab, at = null, target = null) {
  const path = tabPath(tab);
  if (!path) return 'none';
  if (tabDirty(tab)) {
    await activateTab(tab);
    const ok = await ask(`Save "${fileName(path)}" before moving it to another window?`, {
      title: 'Aime Markdown',
      okLabel: 'Save and move',
      cancelLabel: 'Cancel',
    });
    if (!ok || !(await saveFile())) return 'none';
  }
  let result;
  try {
    result = await invoke('move_tab', { path, allowNew: tabs.length > 1, at, target });
  } catch (e) {
    await message(`Could not move the tab:\n${e}`, { title: 'Error', kind: 'error' });
    return 'none';
  }
  if (result === 'none') return result;
  if (tabs.length === 1) {
    // The window's only tab joined another window: this window goes away.
    invoke('unwatch_file', { path }).catch(() => {});
    appWindow.destroy();
    return result;
  }
  await closeTab(tab);
  return result;
}
window.__moveTabOut = (at) => moveTabOut(activeTab, at); // test hook

async function pickFile() {
  const picked = await openDialog({
    multiple: true,
    directory: false,
    filters: [
      { name: 'Markdown', extensions: ['md', 'markdown', 'mdown', 'mkd'] },
      { name: 'All files', extensions: ['*'] },
    ],
  });
  if (picked) await openFiles([].concat(picked));
}

async function saveFile() {
  let path = currentPath;
  if (!path) {
    path = await saveDialog({
      defaultPath: 'untitled.md',
      filters: [{ name: 'Markdown', extensions: ['md'] }],
    });
    if (!path) return false;
  }
  const text = getText();
  try {
    await invoke('save_file', { path, content: eol === '\n' ? text : text.replace(/\n/g, eol) });
  } catch (e) {
    await message(`Could not save file:\n${e}`, { title: 'Error', kind: 'error' });
    return false;
  }
  savedText = text;
  hideBanner();
  if (path !== currentPath) {
    currentPath = path;
    invoke('watch_file', { path }).catch(() => {});
    renderPreview();
    renderTabs();
  }
  updateTitle();
  return true;
}

// ---------- external changes ----------

// Every window hears about every watched file; each checks its own tabs.
const changeTimers = new Map();
listen('file-changed', (e) => {
  const key = normPath(e.payload);
  clearTimeout(changeTimers.get(key));
  changeTimers.set(key, setTimeout(() => onDiskChange(e.payload), 250));
});

async function onDiskChange(path) {
  if (!findTab(path)) return;
  let file;
  try {
    file = await readFileText(path);
  } catch {
    return; // file is mid-replace or was deleted
  }
  const tab = findTab(path);
  if (!tab) return;
  const { text } = file;
  if (tab !== activeTab) {
    // Background tab: update it quietly, or keep the change for when it is shown.
    if (text === tab.savedText) return;
    if (tabDirty(tab)) tab.pending = text;
    else {
      tab.state = tab.state.update({ changes: { from: 0, to: tab.state.doc.length, insert: text } }).state;
      tab.savedText = text;
      tab.eol = file.eol;
    }
    renderTabs();
    return;
  }
  if (text === savedText) return;
  eol = file.eol;
  if (!isDirty()) {
    savedText = text;
    replaceDoc(text);
    updateTitle();
  } else {
    pendingDiskText = text;
    $('#banner').hidden = false;
  }
}

function hideBanner() {
  pendingDiskText = null;
  $('#banner').hidden = true;
}

$('#btn-reload').addEventListener('click', () => {
  if (pendingDiskText == null) return;
  savedText = pendingDiskText;
  replaceDoc(pendingDiskText);
  hideBanner();
  updateTitle();
});
$('#btn-keep').addEventListener('click', hideBanner);

// ---------- links in preview ----------

preview.addEventListener('click', (e) => {
  const action = e.target.closest('[data-action]')?.dataset.action;
  if (action) {
    e.preventDefault();
    if (action === 'open') pickFile();
    else if (action === 'settings') $('#btn-settings').click();
    return;
  }
  const a = e.target.closest('a[href]');
  if (!a) return;
  e.preventDefault();
  const href = a.getAttribute('href');
  if (href.startsWith('#')) {
    scrollPreviewTo(document.getElementById(safeDecode(href.slice(1))));
    return;
  }
  if (/^(https?|mailto):/i.test(href)) {
    openUrl(href);
    return;
  }
  const local = resolveLocal(href);
  if (local && MD_EXT.test(local)) openFile(local); // opens in a new tab
});

// ---------- drag & drop ----------

getCurrentWebview().onDragDropEvent((event) => {
  const { type } = event.payload;
  if (type === 'enter' || type === 'over') {
    document.body.classList.add('dragging');
  } else {
    document.body.classList.remove('dragging');
    if (type === 'drop') {
      const paths = event.payload.paths || [];
      const docs = paths.filter((p) => MD_EXT.test(p));
      // Images dropped while editing become ![name](path) where they land.
      const images = paths.filter((p) => IMAGE_EXT.test(p));
      if (mode === 'split' && images.length && !docs.length) {
        const pos = event.payload.position;
        const at = pos && view.posAtCoords({ x: pos.x / devicePixelRatio, y: pos.y / devicePixelRatio });
        insertImagesAt(view, at ?? view.state.selection.main.head, images.map(imageLink));
        return;
      }
      openFiles(docs.length ? docs : paths.slice(0, 1));
    }
  }
});

// ---------- modes, theme, toc toggle ----------

function setMode(m) {
  mode = m;
  layout.dataset.mode = m;
  document.body.classList.toggle('editing', m === 'split');
  $('#btn-edit').classList.toggle('active', m === 'split');
  $('#btn-edit span').textContent = m === 'split' ? 'Done' : 'Edit';
  if (m === 'split') {
    requestAnimationFrame(() => {
      view.requestMeasure();
      view.focus();
    });
  }
  updateProgress();
}

function applyTheme() {
  document.documentElement.dataset.theme = theme;
  view.dispatch({ effects: themeCompartment.reconfigure(editorTheme()) });
}

// ---------- resizable split (edit mode) ----------

function applySplit() {
  layout.style.setProperty('--ed', `${splitRatio}fr`);
  layout.style.setProperty('--pv', `${100 - splitRatio}fr`);
}

const divider = $('#divider');
divider.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  divider.setPointerCapture(e.pointerId);
  document.body.classList.add('resizing');
  const editorRect = $('#editor-pane').getBoundingClientRect();
  const total = editorRect.width + previewPane.getBoundingClientRect().width;
  const onMove = (ev) => {
    const pct = ((ev.clientX - editorRect.left) / total) * 100;
    splitRatio = Math.min(80, Math.max(20, pct));
    applySplit();
  };
  const onUp = () => {
    divider.removeEventListener('pointermove', onMove);
    divider.removeEventListener('pointerup', onUp);
    document.body.classList.remove('resizing');
    setPref('split', String(Math.round(splitRatio)));
    view.requestMeasure();
  };
  divider.addEventListener('pointermove', onMove);
  divider.addEventListener('pointerup', onUp);
});
divider.addEventListener('dblclick', () => {
  splitRatio = 50;
  applySplit();
  setPref('split', '50');
});

function setTocVisible(v) {
  tocVisible = v;
  setPref('toc', v ? '1' : '0');
  layout.classList.toggle('no-toc', !v);
  $('#btn-toc').classList.toggle('active', v);
}

const toggleEdit = () => setMode(mode === 'split' ? 'view' : 'split');
$('#btn-edit').addEventListener('click', toggleEdit);
$('#btn-theme').addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  setPref('theme', theme);
  applyTheme();
  renderPreview();
});
$('#btn-toc').addEventListener('click', () => setTocVisible(!tocVisible));
$('#btn-open').addEventListener('click', pickFile);
$('#btn-save').addEventListener('click', saveFile);

// ---------- zoom (document content + editor) ----------

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 3;

function setZoom(z) {
  const ratio = previewPane.scrollTop / Math.max(1, previewPane.scrollHeight);
  zoom = Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)) * 10) / 10;
  document.documentElement.style.setProperty('--zoom', String(zoom));
  $('#zoom-level').textContent = `${Math.round(zoom * 100)}%`;
  setPref('zoom', String(zoom));
  previewPane.scrollTop = ratio * previewPane.scrollHeight; // keep reading position
  view.requestMeasure();
  sizePreviewInk();
}

$('#zoom-in').addEventListener('click', () => setZoom(zoom + 0.1));
$('#zoom-out').addEventListener('click', () => setZoom(zoom - 0.1));
$('#zoom-level').addEventListener('click', () => setZoom(1));
window.addEventListener(
  'wheel',
  (e) => {
    if (!(e.ctrlKey || e.metaKey) || presenting) return;
    e.preventDefault();
    setZoom(zoom + (e.deltaY < 0 ? 0.1 : -0.1));
  },
  { passive: false },
);

// ---------- presentation mode ----------

const presenter = $('#presenter');
const slideContent = $('#slide-content');
let presenting = false;
let slides = [];
let slideIndex = 0;

// Slides split on top-level `---`; without any, on each H1/H2.
function buildSlides() {
  const nodes = [...preview.children].filter(
    (n) => !n.matches('.footnotes, .footnotes-sep, .front-matter, .empty'),
  );
  const byRule = nodes.some((n) => n.tagName === 'HR');
  const result = [[]];
  for (const n of nodes) {
    if (byRule && n.tagName === 'HR') {
      result.push([]);
      continue;
    }
    if (!byRule && /^H[12]$/.test(n.tagName) && result.at(-1).length) result.push([]);
    result.at(-1).push(n);
  }
  return result.filter((s) => s.length);
}

// Long sections continue on extra slides instead of shrinking the text.
// Lists and tables are split by item/row; the section heading is repeated
// as "… (cont.)". Must run while the presenter is visible (it measures).
function paginateSlides(logical) {
  const box = $('#slide');
  box.classList.remove('title-slide');
  slideContent.style.zoom = '1';
  const fits = (nodes) => {
    slideContent.replaceChildren(...nodes.map((n) => n.cloneNode(true)));
    return box.scrollHeight <= box.clientHeight + 1;
  };
  const contHeading = (h) => {
    const c = document.createElement(h.tagName);
    c.className = 'slide-cont';
    c.textContent = `${h.textContent} (cont.)`;
    return c;
  };
  const isSplittable = (n) => n.tagName === 'UL' || n.tagName === 'OL' || (n.tagName === 'TABLE' && n.tBodies.length);
  const itemsOf = (n) => (n.tagName === 'TABLE' ? [...n.tBodies[0].rows] : [...n.children]);
  const shellOf = (n, offset) => {
    const s = n.cloneNode(false);
    if (n.tagName === 'OL') s.start = (n.start || 1) + offset;
    if (n.tagName === 'TABLE') {
      if (n.tHead) s.append(n.tHead.cloneNode(true));
      s.append(document.createElement('tbody'));
    }
    return s;
  };
  const bodyOf = (s) => (s.tagName === 'TABLE' ? s.tBodies[0] : s);

  const pages = [];
  for (const nodes of logical) {
    const heading = /^H[1-6]$/.test(nodes[0]?.tagName) ? nodes[0] : null;
    let page = [];
    const newPage = () => {
      pages.push(page);
      page = heading ? [contHeading(heading)] : [];
    };
    // True when the page holds nothing but a heading, so content must stay with it.
    const headingOnly = () => page.every((n) => /^H[1-6]$/.test(n.tagName));

    for (const n of nodes) {
      if (fits([...page, n])) {
        page.push(n);
      } else if (isSplittable(n)) {
        // Split a list/table across slides, item by item.
        const items = itemsOf(n);
        let shell = shellOf(n, 0);
        for (let i = 0; i < items.length; i++) {
          bodyOf(shell).append(items[i].cloneNode(true));
          if (fits([...page, shell])) continue;
          if (bodyOf(shell).children.length > 1) {
            bodyOf(shell).lastChild.remove();
            page.push(shell);
            newPage();
            shell = shellOf(n, i);
            bodyOf(shell).append(items[i].cloneNode(true));
          } else if (!headingOnly()) {
            newPage(); // start the list on a fresh slide
          } // else: one oversized item, fitSlide() shrinks it
        }
        page.push(shell);
      } else {
        // Oversized single block: give it its own slide (shrunk if needed).
        if (!headingOnly()) newPage();
        page.push(n);
      }
    }
    if (page.some((n) => !n.classList?.contains('slide-cont'))) pages.push(page);
  }
  slideContent.replaceChildren();
  return pages.filter((p) => p.length);
}

function fitStage() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  presenter.style.setProperty('--stage-scale', String(scale));
}

function fitSlide() {
  // Shrink content that does not fit the 16:9 stage.
  let z = 1;
  slideContent.style.zoom = '1';
  const box = $('#slide');
  // Only a single oversized block (big code, diagram, image) gets here.
  for (let i = 0; i < 12 && box.scrollHeight > box.clientHeight + 1 && z > 0.45; i++) {
    z *= 0.9;
    slideContent.style.zoom = String(z);
  }
}

function showSlide(i) {
  slideInk.set(slideIndex, stageInk.take());
  slideIndex = Math.max(0, Math.min(slides.length - 1, i));
  stageInk.put(slideInk.get(slideIndex));
  const nodes = slides[slideIndex];
  slideContent.replaceChildren(...nodes.map((n) => n.cloneNode(true)));
  for (const b of slideContent.querySelectorAll('.copy-btn')) b.remove();
  // Short slides made of headings/short text get the centered "title" layout.
  const titleLike =
    nodes.length <= 3 && nodes.every((n) => /^H[1-6]$/.test(n.tagName) || (n.tagName === 'P' && n.textContent.length < 140));
  $('#slide').classList.toggle('title-slide', titleLike);
  fitSlide();
  $('#slide-num').textContent = `${slideIndex + 1} / ${slides.length}`;
  $('#slide-progress').style.transform = `scaleX(${(slideIndex + 1) / slides.length})`;
}

async function startPresentation() {
  if (presenting) return;
  if (!currentPath && !getText().trim()) return;
  await renderPreview();
  const logical = buildSlides();
  if (!logical.length) return;
  presenting = true;
  document.body.classList.add('presenting');
  presenter.hidden = false;
  await appWindow.setFullscreen(true).catch(() => {});
  fitStage();
  slides = paginateSlides(logical);
  slideIndex = 0;
  slideInk.clear();
  stageInk.clear();
  showSlide(0);
}

async function stopPresentation() {
  if (!presenting) return;
  presenting = false;
  setInkActive(false);
  slideInk.clear();
  stageInk.clear();
  presenter.hidden = true;
  document.body.classList.remove('presenting');
  slideContent.replaceChildren();
  await appWindow.setFullscreen(false).catch(() => {});
}

window.addEventListener('resize', () => {
  sizePreviewInk();
  placeInkPalette();
  if (!presenting) return;
  fitStage();
  fitSlide();
});

presenter.addEventListener('click', (e) => {
  if (ink.active && !e.target.closest('#slide-exit')) return;
  const a = e.target.closest('a[href]');
  if (a) {
    e.preventDefault();
    const href = a.getAttribute('href');
    if (/^(https?|mailto):/i.test(href)) openUrl(href);
    return;
  }
  if (e.target.closest('#slide-exit')) return stopPresentation();
  // Left third goes back, the rest goes forward.
  showSlide(slideIndex + (e.clientX < window.innerWidth / 3 ? -1 : 1));
});

let wheelLock = 0;
presenter.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (Date.now() < wheelLock || Math.abs(e.deltaY) < 10) return;
  wheelLock = Date.now() + 350;
  showSlide(slideIndex + (e.deltaY > 0 ? 1 : -1));
});

// Hide the mouse cursor while presenting until it moves.
let cursorTimer = 0;
presenter.addEventListener('mousemove', () => {
  presenter.classList.remove('hide-cursor');
  clearTimeout(cursorTimer);
  cursorTimer = setTimeout(() => {
    if (!ink.active) presenter.classList.add('hide-cursor');
  }, 2000);
});

function handlePresenterKey(e) {
  if (handleInkKey(e)) return;
  const next = ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n'];
  const prev = ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p'];
  if (next.includes(e.key)) showSlide(slideIndex + 1);
  else if (prev.includes(e.key)) showSlide(slideIndex - 1);
  else if (e.key === 'Home') showSlide(0);
  else if (e.key === 'End') showSlide(slides.length - 1);
  else if (e.key === 'Escape' || e.key === 'F5') stopPresentation();
  e.preventDefault();
}

$('#btn-present').addEventListener('click', startPresentation);

// ---------- drawing on screen (annotations; never saved anywhere) ----------

const SVGNS = 'http://www.w3.org/2000/svg';
const ink = { active: false, tool: 'pen', color: '#ef4444' };

// An SVG layer over `host`; shapes live only in this DOM.
function createInkLayer(host) {
  const el = document.createElement('div');
  el.className = 'ink-layer';
  const svg = document.createElementNS(SVGNS, 'svg');
  el.append(svg);
  host.append(el);

  // Pointer position in layer coordinates (handles the presenter's scale).
  const pos = (e) => {
    const r = el.getBoundingClientRect();
    const k = r.width / (el.offsetWidth || r.width) || 1;
    return [(e.clientX - r.left) / k, (e.clientY - r.top) / k];
  };
  const make = (tag, attrs) => {
    const n = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  const stroke = (width, extra = {}) => ({
    fill: 'none',
    stroke: ink.color,
    'stroke-width': width,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    ...extra,
  });

  let shape = null;
  let start = null;
  let points = [];
  let erasing = false;

  const eraseAt = (e) => {
    for (const hit of document.elementsFromPoint(e.clientX, e.clientY)) {
      if (hit !== svg && svg.contains(hit)) {
        let top = hit;
        while (top.parentNode !== svg) top = top.parentNode;
        top.remove();
        return;
      }
    }
  };

  function update([x, y]) {
    const [x0, y0] = start;
    if (shape.tagName === 'path') {
      points.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
      shape.setAttribute('d', `M${points.join(' L')}`);
    } else if (shape.tagName === 'rect') {
      shape.setAttribute('x', Math.min(x, x0));
      shape.setAttribute('y', Math.min(y, y0));
      shape.setAttribute('width', Math.abs(x - x0));
      shape.setAttribute('height', Math.abs(y - y0));
    } else if (shape.tagName === 'ellipse') {
      shape.setAttribute('cx', (x + x0) / 2);
      shape.setAttribute('cy', (y + y0) / 2);
      shape.setAttribute('rx', Math.abs(x - x0) / 2);
      shape.setAttribute('ry', Math.abs(y - y0) / 2);
    } else {
      // arrow: shaft + head
      const a = Math.atan2(y - y0, x - x0);
      const h = 16;
      const p1 = [x - h * Math.cos(a - 0.45), y - h * Math.sin(a - 0.45)];
      const p2 = [x - h * Math.cos(a + 0.45), y - h * Math.sin(a + 0.45)];
      shape.firstChild.setAttribute('d', `M${x0} ${y0} L${x} ${y}`);
      shape.lastChild.setAttribute('d', `M${p1.join(' ')} L${x} ${y} L${p2.join(' ')}`);
    }
  }

  svg.addEventListener('pointerdown', (e) => {
    if (!ink.active || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    svg.setPointerCapture(e.pointerId);
    if (ink.tool === 'eraser') {
      erasing = true;
      eraseAt(e);
      return;
    }
    start = pos(e);
    points = [];
    if (ink.tool === 'pen') shape = make('path', stroke(3));
    else if (ink.tool === 'highlighter') shape = make('path', stroke(18, { opacity: 0.35 }));
    else if (ink.tool === 'rect') shape = make('rect', stroke(3, { rx: 6 }));
    else if (ink.tool === 'ellipse') shape = make('ellipse', stroke(3));
    else {
      shape = make('g', stroke(3));
      shape.append(make('path', {}), make('path', {}));
    }
    svg.append(shape);
    update(start);
  });
  svg.addEventListener('pointermove', (e) => {
    if (erasing) eraseAt(e);
    else if (shape) update(pos(e));
  });
  const finish = () => {
    erasing = false;
    // Drop accidental clicks that drew nothing.
    if (shape && shape.tagName === 'path' && points.length < 2) shape.remove();
    shape = null;
  };
  svg.addEventListener('pointerup', finish);
  svg.addEventListener('pointercancel', finish);

  return {
    el,
    undo: () => svg.lastElementChild?.remove(),
    clear: () => svg.replaceChildren(),
    take: () => {
      const nodes = [...svg.children];
      svg.replaceChildren();
      return nodes;
    },
    put: (nodes) => svg.replaceChildren(...(nodes || [])),
  };
}

const previewInk = createInkLayer(previewPane);
const stageInk = createInkLayer($('#stage'));
const slideInk = new Map(); // slide index -> drawings, while presenting
const activeInk = () => (presenting ? stageInk : previewInk);

// The preview layer spans the whole document so drawings scroll with it.
function sizePreviewInk() {
  previewInk.el.style.height = '0';
  previewInk.el.style.height = `${previewPane.scrollHeight}px`;
}

function setInkActive(on) {
  ink.active = on;
  document.body.classList.toggle('inking', on);
  $('#ink-palette').hidden = !on;
  $('#btn-draw').classList.toggle('active', on);
  $('#slide-draw').classList.toggle('active', on);
  if (on) {
    sizePreviewInk();
    placeInkPalette();
  }
}

// The palette can be dragged by its grip and minimized; both are remembered.
const inkPalette = $('#ink-palette');
let inkPos = null; // top-left corner as a fraction of the window, null = default spot
try {
  inkPos = JSON.parse(pref('inkPos', 'null'));
} catch {}
inkPalette.classList.toggle('collapsed', pref('inkMin', '0') === '1');

function placeInkPalette() {
  if (inkPalette.hidden) return;
  const s = inkPalette.style;
  if (!inkPos) {
    s.left = s.top = s.bottom = s.transform = '';
    return;
  }
  const r = inkPalette.getBoundingClientRect();
  const x = Math.max(4, Math.min(innerWidth - r.width - 4, inkPos.x * innerWidth));
  const y = Math.max(4, Math.min(innerHeight - r.height - 4, inkPos.y * innerHeight));
  Object.assign(s, { left: `${x}px`, top: `${y}px`, bottom: 'auto', transform: 'none' });
}

const inkGrip = $('#ink-grip');
inkGrip.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  e.preventDefault();
  e.stopPropagation();
  const r = inkPalette.getBoundingClientRect();
  const dx = e.clientX - r.left;
  const dy = e.clientY - r.top;
  inkGrip.setPointerCapture(e.pointerId);
  inkPalette.classList.add('dragging');
  const move = (ev) => {
    inkPos = { x: (ev.clientX - dx) / innerWidth, y: (ev.clientY - dy) / innerHeight };
    placeInkPalette();
  };
  const up = () => {
    inkGrip.removeEventListener('pointermove', move);
    inkGrip.removeEventListener('pointerup', up);
    inkGrip.removeEventListener('pointercancel', up);
    inkPalette.classList.remove('dragging');
    const b = inkPalette.getBoundingClientRect();
    inkPos = { x: b.left / innerWidth, y: b.top / innerHeight };
    setPref('inkPos', JSON.stringify(inkPos));
  };
  inkGrip.addEventListener('pointermove', move);
  inkGrip.addEventListener('pointerup', up);
  inkGrip.addEventListener('pointercancel', up);
});
inkGrip.addEventListener('dblclick', () => {
  inkPos = null;
  setPref('inkPos', 'null');
  placeInkPalette();
});
$('#ink-min').addEventListener('click', () => {
  const min = inkPalette.classList.toggle('collapsed');
  setPref('inkMin', min ? '1' : '0');
  placeInkPalette();
});

function selectInkTool(tool) {
  ink.tool = tool;
  for (const b of document.querySelectorAll('#ink-palette [data-tool]')) b.classList.toggle('active', b.dataset.tool === tool);
  document.body.dataset.inkTool = tool;
}

function selectInkColor(color) {
  ink.color = color;
  for (const b of document.querySelectorAll('#ink-palette .swatch')) b.classList.toggle('active', b.dataset.color === color);
  if (ink.tool === 'eraser') selectInkTool('pen');
}

for (const b of document.querySelectorAll('#ink-palette [data-tool]')) b.addEventListener('click', () => selectInkTool(b.dataset.tool));
for (const b of document.querySelectorAll('#ink-palette .swatch')) b.addEventListener('click', () => selectInkColor(b.dataset.color));
$('#ink-undo').addEventListener('click', () => activeInk().undo());
// Clear removes every drawing: the page and all slides.
function clearAllInk() {
  previewInk.clear();
  stageInk.clear();
  slideInk.clear();
}
$('#ink-clear').addEventListener('click', clearAllInk);
$('#ink-close').addEventListener('click', () => setInkActive(false));
$('#btn-draw').addEventListener('click', () => setInkActive(!ink.active));
$('#slide-draw').addEventListener('click', (e) => {
  e.stopPropagation(); // do not change slides
  setInkActive(!ink.active);
});
// Keep palette clicks from reaching the presenter (which would change slides).
$('#ink-palette').addEventListener('click', (e) => e.stopPropagation());
selectInkTool('pen');
selectInkColor('#ef4444');

// Ink keys while drawing; returns true when the key was handled.
function handleInkKey(e) {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.shiftKey && e.key.toLowerCase() === 'd') clearAllInk();
  else if (mod && e.key.toLowerCase() === 'd') setInkActive(!ink.active);
  else if (!ink.active) return false;
  else if (e.key === 'Escape') setInkActive(false);
  else if (mod && e.key.toLowerCase() === 'z') activeInk().undo();
  else if (e.key === 'Delete') clearAllInk();
  else return false;
  e.preventDefault();
  return true;
}

// ---------- export PDF / HTML ----------

// Ask where to export; null when there is nothing to export or the user cancels.
async function pickExportPath(ext, label) {
  if (!currentPath && !getText().trim()) return null;
  const base = currentPath ? currentPath.replace(/\.[^.\\/]+$/, '') : 'untitled';
  return saveDialog({
    defaultPath: `${base}.${ext}`,
    filters: [{ name: label, extensions: [ext] }],
  });
}

// Exports always use the light theme, whatever the app shows.
async function withLightTheme(fn) {
  const previousTheme = theme;
  try {
    if (theme === 'dark') {
      theme = 'light';
      applyTheme();
    }
    await renderPreview();
    return await fn();
  } finally {
    if (theme !== previousTheme) {
      theme = previousTheme;
      applyTheme();
      renderPreview();
    }
  }
}

async function exportPdf() {
  const path = await pickExportPath('pdf', 'PDF');
  if (!path) return;
  document.body.classList.add('exporting');
  try {
    await withLightTheme(() => invoke('export_pdf', { path }));
  } catch (e) {
    await message(`Could not export PDF:\n${e}`, { title: 'Error', kind: 'error' });
    return;
  } finally {
    document.body.classList.remove('exporting');
  }
  const open = await ask(`PDF saved:\n${path}`, { title: 'Export PDF', okLabel: 'Open PDF', cancelLabel: 'Close' });
  if (open) openPath(path).catch(() => {});
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function fetchDataUrl(url) {
  try {
    const res = await fetch(url);
    return res.ok ? await blobToDataUrl(await res.blob()) : null;
  } catch {
    return null;
  }
}

// Only the document's styles go into the HTML file, not the app's chrome.
const HTML_RULE = /markdown|mermaid|hljs|katex/;
const HTML_SKIP = /#|data-theme|copy-btn|\.empty|body\./;

// KaTeX fonts are embedded (woff2 only) so math renders offline.
async function inlineFontFace(rule, base) {
  const m = rule.style.getPropertyValue('src').match(/url\(\s*["']?([^"')]+)["']?\s*\)\s*format\(\s*["']?woff2/);
  if (!m) return '';
  const data = m[1].startsWith('data:') ? m[1] : await fetchDataUrl(new URL(m[1], base).href);
  if (!data) return '';
  const props = ['font-family', 'font-style', 'font-weight', 'font-display']
    .filter((p) => rule.style.getPropertyValue(p))
    .map((p) => `${p}: ${rule.style.getPropertyValue(p)};`)
    .join(' ');
  return `@font-face { ${props} src: url("${data.replace(/^data:[^;,]*/, 'data:font/woff2')}") format("woff2"); }`;
}

async function exportCss(withMath) {
  const out = [];
  for (const sheet of document.styleSheets) {
    let rules;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule) {
        const sel = rule.selectorText;
        if (sel === ':root' || (HTML_RULE.test(sel) && !HTML_SKIP.test(sel))) out.push(rule.cssText);
      } else if (withMath && rule instanceof CSSFontFaceRule && /KaTeX/.test(rule.style.getPropertyValue('font-family'))) {
        out.push(await inlineFontFace(rule, sheet.href || location.href));
      }
    }
  }
  return out.filter(Boolean).join('\n');
}

const HTML_PAGE_CSS = `* { box-sizing: border-box; }
html { background: var(--bg); color: var(--text); }
body { margin: 0; font-family: var(--font-ui); }
.markdown-body { padding: 48px 56px 96px; }
@media (max-width: 700px) { .markdown-body { padding: 24px 16px 64px; } }
@media print { .markdown-body { max-width: none; padding: 0; } }`;

// A single self-contained .html file: rendered content, styles, images and fonts inlined.
async function buildHtmlDocument() {
  const doc = preview.cloneNode(true);
  doc.querySelectorAll('.copy-btn').forEach((el) => el.remove());
  for (const el of doc.querySelectorAll('[data-line], [data-src]')) {
    el.removeAttribute('data-line');
    el.removeAttribute('data-src');
  }
  const assetPrefix = convertFileSrc('');
  for (const img of doc.querySelectorAll('img[src]')) {
    const src = img.getAttribute('src');
    if (!src.startsWith(assetPrefix)) continue;
    const data = await fetchDataUrl(src);
    const local = safeDecodeComponent(src.slice(assetPrefix.length));
    img.setAttribute('src', data || fileUrl(local));
  }
  const css = await exportCss(!!doc.querySelector('.katex'));
  const h1 = doc.querySelector('h1')?.textContent.trim();
  const title = h1 || fileName(currentPath).replace(/\.[^.]+$/, '');
  return `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Aime Markdown">
<title>${escapeHtml(title)}</title>
<style>
${css}
${HTML_PAGE_CSS}
</style>
</head>
<body>
<article class="markdown-body">
${doc.innerHTML}
</article>
</body>
</html>
`;
}

function safeDecodeComponent(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

async function exportHtml() {
  const path = await pickExportPath('html', 'HTML');
  if (!path) return;
  try {
    const html = await withLightTheme(buildHtmlDocument);
    await invoke('save_file', { path, content: html });
  } catch (e) {
    await message(`Could not export HTML:\n${e}`, { title: 'Error', kind: 'error' });
    return;
  }
  const open = await ask(`HTML saved:\n${path}`, { title: 'Export HTML', okLabel: 'Open HTML', cancelLabel: 'Close' });
  if (open) openPath(path).catch(() => {});
}

$('#btn-pdf').addEventListener('click', exportPdf);
$('#btn-html').addEventListener('click', exportHtml);

// ---------- writing help: format bar, syntax help, editor assist ----------

// Path of `to` relative to the folder `fromDir`, with / separators.
function relativePath(fromDir, to) {
  const a = fromDir.split(/[\\/]/).filter(Boolean);
  const b = to.split(/[\\/]/).filter(Boolean);
  const same = (x, y) => (IS_WIN ? x.toLowerCase() === y.toLowerCase() : x === y);
  if (!a.length || !b.length || !same(a[0], b[0])) return fileUrl(to);
  let i = 0;
  while (i < a.length && i < b.length && same(a[i], b[i])) i++;
  return [...a.slice(i).map(() => '..'), ...b.slice(i)].join('/');
}

// ![name](path) for an image file, relative to the open document when there is one.
function imageLink(path) {
  const rel = currentPath ? relativePath(dirname(currentPath), path) : fileUrl(path);
  return { name: fileName(path), path: rel.replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29') };
}

configureAssist({
  docPath: () => currentPath,
  resolveLocal,
  listDir: (path) => invoke('list_dir', { path }).catch(() => []),
  pathsExist: (paths) => invoke('paths_exist', { paths }).catch(() => paths.map(() => true)),
  pickImage: async () => {
    const path = await openDialog({
      multiple: false,
      defaultPath: currentPath ? dirname(currentPath) : undefined,
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp'] }],
    });
    return path ? imageLink(path) : null;
  },
  renderSample,
  onProblems: (errors, warnings) => {
    const btn = $('#fmt-problems');
    const total = errors + warnings;
    btn.hidden = !total;
    btn.className = `fmt wide ${errors ? 'error' : 'warning'}`;
    btn.textContent = `${total} ${total === 1 ? 'problem' : 'problems'}`;
  },
});

const fmtBar = $('#fmt-bar');
const fmtMenu = $('#fmt-menu');
// Keep the editor focused (and its selection) while using the bar.
fmtBar.addEventListener('mousedown', (e) => e.preventDefault());
fmtMenu.addEventListener('mousedown', (e) => e.preventDefault());
fmtBar.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.id === 'fmt-help') return toggleHelp();
  if (btn.dataset.menu) return toggleMenu(btn);
  closeMenu();
  formatCommands[btn.dataset.fmt]?.(view);
});

const MENUS = {
  heading: () => [
    { label: 'Heading 1', hint: '#', run: () => formatCommands.h1(view), cls: 'h1' },
    { label: 'Heading 2', hint: '##', run: () => formatCommands.h2(view), cls: 'h2' },
    { label: 'Heading 3', hint: '###', run: () => formatCommands.h3(view), cls: 'h3' },
    { label: 'Normal text', run: () => formatCommands.p(view) },
  ],
  alert: () => ALERT_TYPES.map((a) => ({ label: a.label[0] + a.label.slice(1).toLowerCase(), hint: a.detail, run: () => insertItem(view, byId(a.label.toLowerCase())) })),
  diagram: () => MERMAID_TYPES.map((d) => ({ label: d.label, hint: d.detail, run: () => insertItem(view, d) })),
};

function toggleMenu(btn) {
  if (!fmtMenu.hidden && fmtMenu.dataset.for === btn.dataset.menu) return closeMenu();
  fmtMenu.innerHTML = '';
  for (const item of MENUS[btn.dataset.menu]()) {
    const b = document.createElement('button');
    b.innerHTML = `<span class="${item.cls || ''}"></span>${item.hint ? '<small></small>' : ''}`;
    b.firstChild.textContent = item.label;
    if (item.hint) b.lastChild.textContent = item.hint;
    b.addEventListener('click', () => {
      closeMenu();
      item.run();
    });
    fmtMenu.append(b);
  }
  fmtMenu.dataset.for = btn.dataset.menu;
  fmtMenu.hidden = false;
  const pane = $('#editor-pane').getBoundingClientRect();
  const r = btn.getBoundingClientRect();
  fmtMenu.style.top = `${r.bottom - pane.top + 4}px`;
  fmtMenu.style.left = `${Math.max(4, Math.min(r.left - pane.left, pane.width - fmtMenu.offsetWidth - 4))}px`;
  btn.classList.add('open');
}

function closeMenu() {
  fmtMenu.hidden = true;
  fmtBar.querySelector('.open')?.classList.remove('open');
}
document.addEventListener('mousedown', (e) => {
  if (!fmtMenu.hidden && !fmtMenu.contains(e.target) && !e.target.closest('[data-menu]')) closeMenu();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !fmtMenu.hidden) {
    closeMenu();
    e.preventDefault();
  }
}, true);

const help = createHelpPanel({
  panel: $('#help'),
  renderSample,
  onInsert: (item) => {
    if (mode !== 'split') setMode('split');
    requestAnimationFrame(() => insertItem(view, item));
  },
});
$('#help .help-close').addEventListener('click', () => toggleHelp(false));

function toggleHelp(show = !help.open) {
  if (show) {
    document.documentElement.style.setProperty('--help-top', `${layout.getBoundingClientRect().top}px`);
    help.show();
  } else {
    help.hide();
    if (mode === 'split') view.focus();
  }
  $('#fmt-help').classList.toggle('active', show);
}

// ---------- keyboard shortcuts ----------

document.addEventListener('keydown', (e) => {
  if (presenting) return handlePresenterKey(e);
  if (handleInkKey(e)) return;
  if (e.key === 'F1') {
    e.preventDefault();
    toggleHelp();
    return;
  }
  if (e.key === 'Escape' && help.open && !e.defaultPrevented) {
    toggleHelp(false);
    return;
  }
  if (e.key === 'F5') {
    e.preventDefault(); // also stops the webview from reloading
    startPresentation();
    return;
  }
  if (!(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase();
  if (k === 'tab' || k === 'pagedown' || k === 'pageup') cycleTab(e.shiftKey || k === 'pageup' ? -1 : 1);
  else if (k === 'w') closeTab(activeTab);
  else if (k === 's') saveFile();
  else if (k === 'o') pickFile();
  else if (k === 'b') {
    // In the editor Ctrl+B is bold.
    if (!view.hasFocus) setTocVisible(!tocVisible);
  }
  else if (k === 'e') toggleEdit();
  else if (k === 'p') (e.shiftKey ? exportHtml : exportPdf)();
  else if (k === '=' || k === '+') setZoom(zoom + 0.1);
  else if (k === '-') setZoom(zoom - 0.1);
  else if (k === '0') setZoom(1);
  else if (k === 'r') e.preventDefault(); // no accidental reloads
  else return;
  e.preventDefault();
});

// ---------- about ----------

$('#btn-about').addEventListener('click', async () => {
  $('#about-version').textContent = `Version ${await getVersion().catch(() => '1.0.0')}`;
  $('#about').showModal();
});
$('#about-email').addEventListener('click', (e) => {
  e.preventDefault();
  openUrl('mailto:duylinh191@gmail.com');
});

// ---------- settings: file association ----------

const settings = $('#settings');
for (const el of document.querySelectorAll('[data-os]')) {
  if (!el.dataset.os.split(' ').includes(OS)) el.remove();
}
for (const el of document.querySelectorAll('[title]')) el.title = keyLabel(el.title);

async function refreshAssocStatus() {
  const s = await invoke('assoc_status');
  const el = $('#assoc-status');
  if (s.is_default) {
    el.textContent = 'Default app for .md files ✓';
    el.className = 'status ok';
  } else if (s.current) {
    el.textContent = IS_WIN
      ? 'Registered (right-click menu added), but not the default app yet.'
      : 'Registered, but not the default app yet.';
    el.className = 'status ok';
  } else if (s.registered) {
    el.textContent = 'Registered to an old location of the app. Click Register again.';
    el.className = 'status warn';
  } else {
    el.textContent = IS_MAC ? 'Move Aime Markdown to Applications and start it from there.' : 'Not registered.';
    el.className = 'status';
  }
}

$('#btn-settings').addEventListener('click', async () => {
  $('#assoc-manual').hidden = true;
  settings.showModal();
  await refreshAssocStatus();
});
$('#btn-register')?.addEventListener('click', async () => {
  try {
    await invoke('assoc_register');
  } catch (e) {
    await message(`Registration failed:\n${e}`, { title: 'Error', kind: 'error' });
  }
  await refreshAssocStatus();
});
$('#btn-unregister')?.addEventListener('click', async () => {
  try {
    await invoke('assoc_unregister');
  } catch (e) {
    await message(`Unregistration failed:\n${e}`, { title: 'Error', kind: 'error' });
  }
  await refreshAssocStatus();
});
$('#btn-default').addEventListener('click', async () => {
  let ok = false;
  try {
    ok = await invoke('assoc_make_default');
  } catch (e) {
    await message(`Could not set default app:\n${e}`, { title: 'Error', kind: 'error' });
  }
  // The direct route did not work: Windows can ask the user itself; elsewhere
  // the dialog explains the file manager's way.
  if (!ok && IS_WIN) await invoke('assoc_choose_default');
  else if (!ok) $('#assoc-manual').hidden = false;
  await refreshAssocStatus();
});

// ---------- window close ----------

appWindow.onCloseRequested(async (event) => {
  const dirty = tabs.filter(tabDirty);
  if (!dirty.length) return;
  const what = dirty.length === 1 ? `"${fileName(tabPath(dirty[0]))}" has` : `${dirty.length} files have`;
  const ok = await ask(`${what} unsaved changes. Close without saving?`, {
    title: 'Aime Markdown',
    kind: 'warning',
    okLabel: 'Close',
    cancelLabel: 'Cancel',
  });
  if (!ok) event.preventDefault();
});

// ---------- startup ----------

applyTheme();
applySplit();
setZoom(zoom);
setMode(mode);
setTocVisible(tocVisible);
updateTitle();

tabs.push(newTab());
await activateTab(tabs[0]);

// Files to open arrive through a per-window queue: from the command line,
// from a second launch (double-click in Explorer), from Finder (macOS) or
// from a tab dragged here.
async function openQueued() {
  const paths = await invoke('take_open_requests');
  if (!paths.length) return;
  await openFiles(paths);
  tabList.querySelector('.tab.active')?.classList.add('arrived');
}
const thisWindow = getCurrentWebviewWindow();
await thisWindow.listen('open-files', openQueued);
// A tab dragged from another window is over this one.
thisWindow.listen('tab-hover', (e) => document.body.classList.toggle('tab-drop-target', e.payload));
thisWindow.listen('tab-drag-over', (e) => tabDrag?.over(e.payload));
thisWindow.listen('tab-drag-drop', (e) => tabDrag?.drop(e.payload));
listen('windows-changed', (e) => {
  windowCount = e.payload;
  renderTabs();
});
windowCount = await invoke('window_count');

const startup = await invoke('startup_args');
if (startup.file) await openFile(startup.file);
await openQueued();

// `--pdf out.pdf`: export the opened file and quit.
if (startup.file && startup.pdf) {
  theme = 'light';
  applyTheme();
  await renderPreview();
  try {
    await invoke('export_pdf', { path: startup.pdf });
  } catch (e) {
    await message(`Could not export PDF:\n${e}`, { title: 'Error', kind: 'error' });
  }
  appWindow.destroy();
}
