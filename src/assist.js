// Writing help in the editor: "/" insert menu, context-aware suggestions
// (inside Mermaid blocks, links, alerts, code fences), formatting commands,
// smart paste, and live checks that underline mistakes with one-click fixes.

import { autocompletion, snippet, startCompletion, completionStatus } from '@codemirror/autocomplete';
import { linter, lintGutter, nextDiagnostic, forEachDiagnostic } from '@codemirror/lint';
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { EditorSelection, Prec } from '@codemirror/state';
import { EditorView, ViewPlugin, keymap, placeholder } from '@codemirror/view';
import katex from 'katex';
import mermaid from 'mermaid';
import {
  CATALOG, SECTIONS, MERMAID_TYPES, MERMAID_KEYWORDS, MERMAID_FIRST_WORDS, FLOW_DIRECTIONS, ALERT_TYPES,
  CODE_LANGUAGES, IMAGE_EXT, templateText, exampleText, mermaidKind, byId,
} from './snippets.js';
import { renderMarkdown } from './markdown.js';

// What the app provides: file system access, rendering, the current file.
let host = {
  docPath: () => null,
  resolveLocal: () => null,
  listDir: async () => [],
  pathsExist: async (paths) => paths.map(() => true),
  pickImage: async () => null,
  renderSample: async () => {},
  onProblems: () => {},
};
export function configureAssist(h) {
  host = { ...host, ...h };
}

// ---------- small helpers ----------

const LIST_PREFIX = /^(\s*)((?:[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+|>\s?)*)/;

function lineBefore(state, pos) {
  const line = state.doc.lineAt(pos);
  return { line, text: state.sliceDoc(line.from, pos) };
}

function distance(a, b) {
  a = a.toLowerCase();
  b = b.toLowerCase();
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[b.length];
}

function closest(word, candidates, max = 3, limit = 3) {
  return candidates
    .map((c) => ({ c, d: distance(word, c) }))
    .filter((x) => x.d <= Math.max(max, Math.floor(word.length / 3)))
    .sort((a, b) => a.d - b.d)
    .slice(0, limit)
    .map((x) => x.c);
}

// Fuzzy score of `query` against a label and its keywords; -1 = no match.
function score(query, item) {
  if (!query) return 0;
  const q = query.toLowerCase();
  const label = item.label.toLowerCase();
  if (label.startsWith(q)) return 100 - label.length;
  const words = `${label} ${item.keys || ''} ${item.section || ''}`.toLowerCase();
  if (words.split(/[\s&]+/).some((w) => w.startsWith(q))) return 60;
  if (label.includes(q)) return 40;
  let i = 0;
  for (const ch of label) if (ch === q[i]) i++;
  return i === q.length ? 20 : -1;
}

// Text that is inserted literally by a snippet: escape field syntax.
const literal = (s) => s.replace(/([$#])\{/g, '$1\\{').replace(/\}/g, '\\}');

const encodePath = (p) => p.replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29');

// ---------- code ranges (no markdown checks inside these) ----------

function scanDoc(state) {
  const tree = ensureSyntaxTree(state, state.doc.length, 400) || syntaxTree(state);
  const blocks = []; // whole lines: code blocks, HTML, $$ math
  const inline = []; // `code` spans
  const fences = [];
  tree.iterate({
    enter(n) {
      switch (n.name) {
        case 'FencedCode': {
          const open = state.doc.lineAt(n.from);
          const close = state.doc.lineAt(n.to);
          const info = /^\s*(`{3,}|~{3,})\s*([^\s`]*)/.exec(open.text) || ['', '```', ''];
          const marker = info[1];
          const closed =
            close.number > open.number &&
            new RegExp(`^\\s*${marker[0] === '`' ? '`' : '~'}{${marker.length},}\\s*$`).test(close.text);
          fences.push({ from: n.from, to: n.to, open, close, closed, lang: info[2].toLowerCase(), marker });
          blocks.push([n.from, n.to]);
          return false;
        }
        case 'CodeBlock':
        case 'HTMLBlock':
        case 'CommentBlock':
          blocks.push([n.from, n.to]);
          return false;
        case 'InlineCode':
        case 'Comment':
          inline.push([n.from, n.to]);
          return false;
      }
    },
  });
  // $$ math blocks: no markdown checks inside, KaTeX checks instead.
  const fenceRanges = blocks.slice();
  const math = [];
  let open = null;
  for (let i = 1; i <= state.doc.lines; i++) {
    const line = state.doc.line(i);
    if (inRanges(fenceRanges, line.from)) continue;
    const t = line.text.trim();
    if (open) {
      if (t.endsWith('$$')) {
        math.push({ open, close: line, closed: true });
        blocks.push([open.from, line.to]);
        open = null;
      }
    } else if (t.startsWith('$$')) {
      if (t.length > 4 && t.endsWith('$$')) {
        math.push({ open: line, close: line, closed: true });
        blocks.push([line.from, line.to]);
      } else open = line;
    }
  }
  if (open) math.push({ open, close: state.doc.line(state.doc.lines), closed: false });
  blocks.sort((a, b) => a[0] - b[0]);
  const code = [...blocks, ...inline].sort((a, b) => a[0] - b[0]);
  return { blocks, code, fences, math };
}

function inRanges(ranges, pos) {
  let lo = 0;
  let hi = ranges.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (pos < ranges[mid][0]) hi = mid - 1;
    else if (pos >= ranges[mid][1]) lo = mid + 1;
    else return true;
  }
  return false;
}

// The fenced code block around `pos`, if any.
function fenceAt(state, pos) {
  let node = syntaxTree(state).resolveInner(pos, -1);
  for (; node; node = node.parent) {
    if (node.name === 'FencedCode') {
      const open = state.doc.lineAt(node.from);
      const info = /^\s*(`{3,}|~{3,})\s*([^\s`]*)/.exec(open.text);
      return { from: node.from, to: node.to, open, lang: (info?.[2] || '').toLowerCase() };
    }
  }
  return null;
}

// ---------- inserting catalog items ----------

export function insertItem(view, item, from, to) {
  const { state } = view;
  if (from == null) ({ from, to } = state.selection.main);
  if (item.id === 'footnote') return insertFootnote(view, from, to);
  let text = templateText(item);
  if (item.block) {
    const line = state.doc.lineAt(from);
    const before = state.sliceDoc(line.from, from);
    const after = state.sliceDoc(to, line.to);
    const prefix = LIST_PREFIX.exec(before)[0];
    const indent = /^\s*/.exec(before)[0].length;
    const isList = item.section === 'Lists';
    if (before.length > prefix.length) {
      // Text before the cursor: put the block on its own line below.
      from = to = line.to;
      text = (isList ? '\n' : '\n\n') + text;
    } else if (isList && /[-*+\d]/.test(prefix)) {
      // A list typed into a list item replaces that item's marker.
      from = line.from + indent;
    } else {
      // Inside a list item or quote: continue its prefix on following lines.
      const cont = prefix.slice(indent).replace(/[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+/g, (m) => ' '.repeat(m.length));
      if (cont) text = text.replace(/\n/g, '\n' + cont);
      // Keep a blank line between a paragraph and the new block.
      const prev = line.number > 1 ? state.doc.line(line.number - 1).text : '';
      if (!prefix && !isList && prev.trim() && !/^\s*(#|[-*+] |\d+[.)] |>)/.test(prev) && item.section !== 'Text') text = '\n' + text;
    }
    if (from !== line.to && after.trim()) text += '\n';
  }
  snippet(text)(view, { label: item.label }, from, to);
  view.focus();
  return true;
}

function insertFootnote(view, from, to) {
  const { state } = view;
  const text = state.doc.toString();
  let n = 1;
  for (const m of text.matchAll(/\[\^(\d+)\]/g)) n = Math.max(n, Number(m[1]) + 1);
  const end = state.doc.length;
  const sep = text.endsWith('\n\n') ? '' : text.endsWith('\n') ? '\n' : '\n\n';
  const def = `${sep}[^${n}]: `;
  const placeholderText = 'Footnote text';
  const at = end + (to - from === 0 ? 0 : -(to - from)) + `[^${n}]`.length + def.length;
  view.dispatch({
    changes: [
      { from, to, insert: `[^${n}]` },
      { from: end, insert: def + placeholderText },
    ],
    selection: { anchor: at, head: at + placeholderText.length },
    scrollIntoView: true,
  });
  view.focus();
  return true;
}

// ---------- completions ----------

const SECTION_RANK = Object.fromEntries(SECTIONS.map((s, i) => [s, i]));
const ICON = {
  Text: 'text', Lists: 'list', Blocks: 'block', 'Links & media': 'link', Tables: 'table', Alerts: 'alert', Math: 'math', Diagrams: 'diagram',
};

function itemInfo(item) {
  return () => {
    const dom = document.createElement('div');
    dom.className = 'assist-info';
    const head = document.createElement('div');
    head.className = 'assist-info-head';
    head.textContent = item.detail || item.label;
    if (item.shortcut) {
      const k = document.createElement('kbd');
      k.textContent = item.shortcut;
      head.append(' ', k);
    }
    const pre = document.createElement('pre');
    pre.textContent = exampleText(item);
    const sample = document.createElement('div');
    sample.className = 'assist-sample markdown-body';
    dom.append(head, pre, sample);
    host.renderSample(exampleText(item), sample).catch(() => sample.remove());
    return dom;
  };
}

function catalogOption(item, query) {
  return {
    label: item.label,
    detail: item.shortcut || '',
    type: ICON[item.section],
    // Grouped by section while browsing; ranked by match once the user types.
    section: query ? undefined : { name: item.section, rank: SECTION_RANK[item.section] },
    boost: Math.max(-99, Math.min(99, score(query, item) - 50)),
    info: itemInfo(item),
    apply: (view, _c, from, to) => insertItem(view, item, from, to),
  };
}

function slashMenu(context) {
  const { text } = lineBefore(context.state, context.pos);
  const m = /(^|\s)\/([\p{L}\d-]*)$/u.exec(text);
  if (!m) return null;
  const query = m[2];
  const from = context.pos - query.length - 1;
  const options = CATALOG.filter((i) => score(query, i) >= 0).map((i) => catalogOption(i, query));
  if (!options.length) return null;
  return { from, options, filter: false };
}

function fenceLanguage(context) {
  const { line, text } = lineBefore(context.state, context.pos);
  const m = /^(\s*)(`{3,}|~{3,})([\w+-]*)$/.exec(text);
  if (!m) return null;
  // Not on a closing fence.
  const f = fenceAt(context.state, context.pos);
  if (f && f.open.number !== line.number) return null;
  const from = context.pos - m[3].length;
  const options = CODE_LANGUAGES.map((l) => ({ label: l, type: 'type', detail: l === 'mermaid' ? 'diagram' : '' }));
  // "mermaid · Flowchart" etc. insert a whole ready-made diagram.
  for (const [i, item] of MERMAID_TYPES.entries()) {
    options.push({
      label: `mermaid ${item.label}`,
      boost: -i,
      detail: item.detail,
      type: 'diagram',
      info: itemInfo(item),
      apply: (view, _c, applyFrom) => {
        const end = view.state.doc.lineAt(applyFrom);
        // Replace the fence line (and a closing fence right below, if empty block).
        const next = end.number < view.state.doc.lines ? view.state.doc.line(end.number + 1) : null;
        const to = next && /^\s*(`{3,}|~{3,})\s*$/.test(next.text) ? next.to : end.to;
        snippet(templateText(item))(view, { label: item.label }, end.from + m[1].length, to);
      },
    });
  }
  return { from, options, validFor: /^[\w+-]*$/ };
}

function alertType(context) {
  const { text } = lineBefore(context.state, context.pos);
  const m = /^\s*>\s*\[!(\w*)$/.exec(text);
  if (!m) return null;
  const close = context.state.sliceDoc(context.pos, context.pos + 1) === ']' ? '' : ']';
  return {
    from: context.pos - m[1].length,
    options: ALERT_TYPES.map((a) => ({ label: a.label, detail: a.detail, type: 'alert', apply: a.label + close })),
    validFor: /^\w*$/,
  };
}

function headingAnchor(context) {
  const { text } = lineBefore(context.state, context.pos);
  const m = /\]\(#([^)\s]*)$/.exec(text);
  if (!m) return null;
  const { toc } = renderMarkdown(context.state.doc.toString());
  return {
    from: context.pos - m[1].length,
    options: toc.map((h) => ({
      label: h.id,
      detail: `${'#'.repeat(h.level)} ${h.text}`,
      type: 'anchor',
    })),
    validFor: /^[^)\s]*$/,
  };
}

async function linkPath(context) {
  const { text } = lineBefore(context.state, context.pos);
  const m = /(!?)\[[^\]]*\]\(([^)\s#]*)$/.exec(text);
  if (!m || /^[a-z][a-z0-9+.-]*:|^\/\//i.test(m[2])) return null;
  const docPath = host.docPath();
  if (!docPath) return null;
  const typed = m[2];
  const slash = typed.lastIndexOf('/');
  const dirPart = slash >= 0 ? typed.slice(0, slash + 1) : '';
  let decoded = dirPart || '.';
  try {
    decoded = decodeURIComponent(decoded);
  } catch {}
  const dir = host.resolveLocal(decoded);
  if (!dir) return null;
  const image = m[1] === '!';
  const entries = await host.listDir(dir);
  const options = entries
    .filter((e) => e.dir || !image || IMAGE_EXT.test(e.name))
    .map((e) => ({
      label: e.dir ? e.name + '/' : e.name,
      type: e.dir ? 'folder' : IMAGE_EXT.test(e.name) ? 'image' : 'file',
      boost: e.dir ? 1 : /\.(md|markdown)$/i.test(e.name) ? 2 : 0,
      apply: (view, c, from, to) => {
        const insert = encodePath(e.name) + (e.dir ? '/' : '');
        view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + insert.length } });
        if (e.dir) setTimeout(() => startCompletion(view), 0);
      },
    }));
  return { from: context.pos - (typed.length - dirPart.length), options, validFor: /^[^)\s/]*$/ };
}

// Inside ```mermaid: diagram types on the first line, then keywords,
// arrows and the names already used in this diagram.
function mermaidCompletions(context) {
  const f = fenceAt(context.state, context.pos);
  if (!f || f.lang !== 'mermaid') return null;
  const { state, pos } = context;
  const cur = state.doc.lineAt(pos);
  if (cur.number === f.open.number) return null;
  let first = null;
  for (let n = f.open.number + 1; n < cur.number; n++) {
    const l = state.doc.line(n);
    if (l.text.trim() && !l.text.trim().startsWith('%%')) {
      first = l;
      break;
    }
  }
  const before = state.sliceDoc(cur.from, pos);

  if (!first) {
    // First line: pick the diagram.
    const word = /[\w-]*$/.exec(before)[0];
    if (before.trim() !== word) return null;
    const options = MERMAID_TYPES.map((item, i) => ({
      label: item.mermaid,
      boost: 20 - i,
      displayLabel: `${item.label}`,
      detail: item.mermaid,
      type: 'diagram',
      info: itemInfo(item),
      apply: (view, _c, from, to) => {
        // The template without its ``` lines.
        const body = templateText(item).split('\n').slice(1, -1).join('\n');
        snippet(body)(view, { label: item.label }, view.state.doc.lineAt(from).from, to);
      },
    }));
    for (const w of MERMAID_FIRST_WORDS) {
      if (!MERMAID_TYPES.some((t) => t.mermaid === w)) options.push({ label: w, type: 'keyword', boost: -10 });
    }
    return { from: pos - word.length, options, validFor: /^[\w-]*$/ };
  }

  const kind = mermaidKind(first.text);
  if (cur.number === first.number) {
    if (kind === 'flowchart' && /^\s*(flowchart|graph)\s+\w*$/.test(before)) {
      const word = /\w*$/.exec(before)[0];
      return { from: pos - word.length, options: FLOW_DIRECTIONS.map((d) => ({ ...d, type: 'keyword' })), validFor: /^\w*$/ };
    }
    return null;
  }
  const list = MERMAID_KEYWORDS[kind] || [];

  const arrowTok = /[-=.<>|*o{}x)"\d ]*$/.exec(before)[0].trimStart();
  if (/^[-=.<|*}]/.test(arrowTok) && !/\s/.test(arrowTok.replace(/^"\d+" /, ''))) {
    const options = list
      .filter((k) => k.type === 'arrow')
      .map((k) => ({ label: k.label, detail: k.detail, type: 'arrow', apply: k.label + ' ' }));
    return options.length ? { from: pos - arrowTok.length, options, validFor: /^[-=.<>|*o{}x)]*$/ } : null;
  }

  const word = /[\w-]*$/.exec(before)[0];
  if (!word && !context.explicit) return null;
  const options = list
    .filter((k) => k.type === 'keyword')
    .map((k) => ({
      label: k.label,
      detail: k.detail,
      type: 'keyword',
      apply: k.template ? (view, _c, from, to) => snippet(k.template)(view, { label: k.label }, from, to) : k.label,
    }));
  // Names already used in this diagram (nodes, participants, entities...).
  const body = state.sliceDoc(first.to, f.to);
  const known = new Set();
  for (const raw of body.split('\n')) {
    const t = raw
      .replace(/%%.*$/, '')
      .replace(/"[^"]*"/g, ' ')
      .replace(/\|[^|]*\|/g, ' ')
      .replace(/\[[^\]]*\]|\([^)]*\)|\{[^}]*\}/g, ' ')
      .replace(/:.*$/, ' ');
    for (const w of t.match(/[A-Za-z_][\w]*/g) || []) {
      if (w !== word && w.length > 1 && !list.some((k) => k.label === w)) known.add(w);
    }
  }
  const keywordNames = new Set(['end', 'subgraph', 'participant', 'actor', 'class', 'state', 'note', 'title', 'section', 'as', 'of', 'over', 'right', 'left', 'loop', 'alt', 'else', 'opt', 'par', 'and', 'rect', 'direction', 'style', 'classDef', 'click', 'TD', 'TB', 'LR', 'RL', 'BT']);
  for (const w of known) if (!keywordNames.has(w)) options.push({ label: w, type: 'variable', boost: 5, detail: 'used in this diagram' });
  return { from: pos - word.length, options, validFor: /^[\w-]*$/ };
}

async function completions(context) {
  const f = fenceAt(context.state, context.pos);
  if (f) {
    if (f.lang === 'mermaid') return mermaidCompletions(context);
    return fenceLanguage(context);
  }
  return (
    fenceLanguage(context) ||
    alertType(context) ||
    headingAnchor(context) ||
    (await linkPath(context)) ||
    slashMenu(context)
  );
}

// ---------- formatting commands ----------

function wrapInline(view, mark) {
  const { state } = view;
  const m = mark.length;
  const tx = state.changeByRange((range) => {
    let { from, to } = range;
    if (from === to) {
      const word = state.wordAt(from);
      if (word) ({ from, to } = word);
    }
    const text = state.sliceDoc(from, to);
    const isMark = (a, b) => state.sliceDoc(a, b) === mark;
    // For *italic*, don't mistake the inner star of **bold** for ours.
    const lone = (a, b) => mark !== '*' || state.sliceDoc(a, b) !== '*';
    if (isMark(from - m, from) && isMark(to, to + m) && lone(from - m - 1, from - m) && lone(to + m, to + m + 1)) {
      return {
        changes: [{ from: from - m, to: from }, { from: to, to: to + m }],
        range: EditorSelection.range(from - m, to - m),
      };
    }
    if (text.length >= 2 * m && text.startsWith(mark) && text.endsWith(mark)) {
      return {
        changes: [{ from, to: from + m }, { from: to - m, to }],
        range: EditorSelection.range(from, to - 2 * m),
      };
    }
    return {
      changes: [{ from, insert: mark }, { from: to, insert: mark }],
      range: EditorSelection.range(from + m, to + m),
    };
  });
  view.dispatch(state.update(tx, { scrollIntoView: true, userEvent: 'input.format' }));
  view.focus();
  return true;
}

function selectedLines(state) {
  const lines = [];
  const seen = new Set();
  for (const r of state.selection.ranges) {
    const a = state.doc.lineAt(r.from).number;
    const b = state.doc.lineAt(r.to).number;
    for (let n = a; n <= b; n++) {
      if (!seen.has(n)) {
        seen.add(n);
        lines.push(state.doc.line(n));
      }
    }
  }
  return lines.sort((x, y) => x.number - y.number);
}

const LINE_KINDS = {
  ul: { re: /^(\s*)[-*+]\s+(?!\[[ xX]\])/, make: () => '- ' },
  ol: { re: /^(\s*)\d+[.)]\s+/, make: (i) => `${i + 1}. ` },
  task: { re: /^(\s*)[-*+]\s+\[[ xX]\]\s+/, make: () => '- [ ] ' },
  quote: { re: /^(\s*)>\s?/, make: () => '> ' },
};
const ANY_LIST = /^(\s*)(?:[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)/;

function toggleLines(view, kind) {
  const { state } = view;
  const { re, make } = LINE_KINDS[kind];
  let lines = selectedLines(state);
  if (lines.length > 1) lines = lines.filter((l) => l.text.trim());
  const all = lines.length && lines.every((l) => re.test(l.text));
  const changes = lines.map((l, i) => {
    if (all) {
      const m = re.exec(l.text);
      return { from: l.from + m[1].length, to: l.from + m[0].length };
    }
    const existing = kind === 'quote' ? null : ANY_LIST.exec(l.text);
    const indent = /^\s*/.exec(l.text)[0].length;
    return existing
      ? { from: l.from + existing[1].length, to: l.from + existing[0].length, insert: make(i) }
      : { from: l.from + indent, insert: make(i) };
  });
  view.dispatch({ changes, scrollIntoView: true, userEvent: 'input.format' });
  view.focus();
  return true;
}

function setHeading(view, level) {
  const { state } = view;
  const lines = selectedLines(state);
  const changes = lines.map((l) => {
    const m = /^(\s{0,3})(#{1,6})\s*/.exec(l.text);
    const current = m ? m[2].length : 0;
    const want = current === level ? 0 : level;
    const from = l.from + (m ? m[1].length : 0);
    const to = m ? l.from + m[0].length : from;
    return { from, to, insert: want ? '#'.repeat(want) + ' ' : '' };
  });
  view.dispatch({ changes, scrollIntoView: true, userEvent: 'input.format' });
  view.focus();
  return true;
}

function insertLink(view) {
  const { state } = view;
  const r = state.selection.main;
  const sel = state.sliceDoc(r.from, r.to);
  if (/\n/.test(sel)) return false;
  if (/^(https?:\/\/|www\.)\S+$/i.test(sel)) {
    snippet(`[\${1:link text}](${literal(sel)})`)(view, { label: 'Link' }, r.from, r.to);
  } else if (sel) {
    snippet(`[${literal(sel)}](\${1:https://})`)(view, { label: 'Link' }, r.from, r.to);
  } else {
    snippet('[${1:link text}](${2:https://})')(view, { label: 'Link' }, r.from, r.to);
  }
  view.focus();
  return true;
}

async function insertImage(view) {
  const picked = await host.pickImage();
  if (!picked) return view.focus();
  const { state } = view;
  const r = state.selection.main;
  const alt = picked.name.replace(/\.[^.]+$/, '');
  const insert = `![${alt}](${picked.path})`;
  view.dispatch({
    changes: { from: r.from, to: r.to, insert },
    selection: { anchor: r.from + 2, head: r.from + 2 + alt.length },
    scrollIntoView: true,
  });
  view.focus();
}

function insertCodeBlock(view) {
  const { state } = view;
  const r = state.selection.main;
  if (r.empty) return insertItem(view, byId('codeblock'));
  const a = state.doc.lineAt(r.from);
  const b = state.doc.lineAt(r.to);
  const body = state.sliceDoc(a.from, b.to);
  snippet('```${1:lang}\n' + literal(body) + '\n```')(view, { label: 'Code block' }, a.from, b.to);
  view.focus();
  return true;
}

function insertMath(view) {
  const { state } = view;
  const r = state.selection.main;
  const line = state.doc.lineAt(r.from);
  const blank = !line.text.trim();
  if (!r.empty && !state.sliceDoc(r.from, r.to).includes('\n')) {
    snippet(`$${literal(state.sliceDoc(r.from, r.to))}$`)(view, { label: 'Math' }, r.from, r.to);
    return true;
  }
  return insertItem(view, byId(blank ? 'mathblock' : 'math'));
}

// ---------- tables ----------

const DELIM = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

function splitRow(text) {
  let t = text.trim();
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1);
  const cells = [];
  let cur = '';
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '\\' && t[i + 1] === '|') {
      cur += '\\|';
      i++;
    } else if (t[i] === '|') {
      cells.push(cur.trim());
      cur = '';
    } else cur += t[i];
  }
  cells.push(cur.trim());
  return cells;
}

// The table (header line number .. last row) around line `n`, if any.
function tableAt(state, n) {
  const doc = state.doc;
  const isRow = (k) => k >= 1 && k <= doc.lines && doc.line(k).text.includes('|') && doc.line(k).text.trim();
  if (!isRow(n)) return null;
  let start = n;
  while (isRow(start - 1)) start--;
  // The header is the line above the delimiter row.
  for (let h = start; h < n + 1 && h < doc.lines; h++) {
    if (DELIM.test(doc.line(h + 1).text) && doc.line(h).text.includes('|')) {
      let end = h + 1;
      while (end + 1 <= doc.lines && doc.line(end + 1).text.trim() && !/^\s*(#|```|~~~|>)/.test(doc.line(end + 1).text)) end++;
      if (n >= h && n <= end) return { header: h, end };
    }
  }
  return null;
}

function formatTableText(lines) {
  const rows = lines.map(splitRow);
  const delim = rows[1];
  const cols = Math.max(...rows.filter((_, i) => i !== 1).map((r) => r.length));
  const align = Array.from({ length: cols }, (_, i) => {
    const d = delim[i] || '';
    return d.startsWith(':') && d.endsWith(':') ? 'c' : d.endsWith(':') ? 'r' : d.startsWith(':') ? 'l' : '';
  });
  const body = rows.filter((_, i) => i !== 1).map((r) => Array.from({ length: cols }, (_, i) => r[i] ?? ''));
  const width = Array.from({ length: cols }, (_, i) => Math.max(3, ...body.map((r) => r[i].length)));
  const pad = (s, w, a) => {
    const gap = w - s.length;
    if (a === 'r') return ' '.repeat(gap) + s;
    if (a === 'c') return ' '.repeat(gap >> 1) + s + ' '.repeat(gap - (gap >> 1));
    return s + ' '.repeat(gap);
  };
  const line = (r) => '| ' + r.map((c, i) => pad(c, width[i], align[i])).join(' | ') + ' |';
  const delimLine =
    '| ' +
    width
      .map((w, i) => {
        const a = align[i];
        if (a === 'c') return ':' + '-'.repeat(w - 2) + ':';
        if (a === 'r') return '-'.repeat(w - 1) + ':';
        if (a === 'l') return ':' + '-'.repeat(w - 1);
        return '-'.repeat(w);
      })
      .join(' | ') +
    ' |';
  return [line(body[0]), delimLine, ...body.slice(1).map(line)].join('\n');
}

function formatTableAt(view, header, end) {
  const { doc } = view.state;
  const from = doc.line(header).from;
  const to = doc.line(end).to;
  const lines = [];
  for (let n = header; n <= end; n++) lines.push(doc.line(n).text);
  view.dispatch({ changes: { from, to, insert: formatTableText(lines) }, userEvent: 'input.format' });
}

function tableCommand(view) {
  const { state } = view;
  const t = tableAt(state, state.doc.lineAt(state.selection.main.head).number);
  if (t) {
    formatTableAt(view, t.header, t.end);
    view.focus();
    return true;
  }
  const r = state.selection.main;
  const sel = state.sliceDoc(r.from, r.to);
  const table = !r.empty && tsvToTable(sel);
  if (table) {
    view.dispatch({ changes: { from: r.from, to: r.to, insert: table } });
    view.focus();
    return true;
  }
  return insertItem(view, byId('table'));
}

// Rows of tab-separated cells (copied from Excel / Sheets) -> markdown table.
function tsvToTable(text) {
  const rows = text.replace(/\r/g, '').replace(/\n+$/, '').split('\n');
  if (rows.length < 2) return null;
  const counts = rows.map((r) => r.split('\t').length);
  if (counts[0] < 2 || counts.some((c) => c !== counts[0])) return null;
  const cells = rows.map((r) => r.split('\t').map((c) => c.trim().replace(/\|/g, '\\|')));
  const lines = [cells[0], cells[0].map(() => '---'), ...cells.slice(1)].map((r) => '| ' + r.join(' | ') + ' |');
  return formatTableText(lines);
}

// ---------- commands for the format bar ----------

export const formatCommands = {
  bold: (v) => wrapInline(v, '**'),
  italic: (v) => wrapInline(v, '*'),
  strike: (v) => wrapInline(v, '~~'),
  mark: (v) => wrapInline(v, '=='),
  code: (v) => wrapInline(v, '`'),
  h1: (v) => setHeading(v, 1),
  h2: (v) => setHeading(v, 2),
  h3: (v) => setHeading(v, 3),
  p: (v) => setHeading(v, 0),
  ul: (v) => toggleLines(v, 'ul'),
  ol: (v) => toggleLines(v, 'ol'),
  task: (v) => toggleLines(v, 'task'),
  quote: (v) => toggleLines(v, 'quote'),
  link: insertLink,
  image: insertImage,
  table: tableCommand,
  codeblock: insertCodeBlock,
  math: insertMath,
  problems: (v) => {
    nextDiagnostic(v);
    v.focus();
    return true;
  },
};

// Enter after an opening ``` adds the closing fence and puts the cursor inside.
function closeFence(view) {
  const { state } = view;
  const r = state.selection.main;
  if (!r.empty || completionStatus(state) === 'active') return false;
  const line = state.doc.lineAt(r.head);
  if (r.head !== line.to) return false;
  const m = /^(\s*)(`{3,}|~{3,})([\w+-]*)\s*$/.exec(line.text);
  if (!m) return false;
  // Only for an opening fence (an even number of fences above it)...
  let fences = 0;
  for (let n = 1; n < line.number; n++) if (/^\s*(`{3,}|~{3,})/.test(state.doc.line(n).text)) fences++;
  if (fences % 2) return false;
  // ...that starts a new block rather than re-opening existing content.
  if (line.number < state.doc.lines && state.doc.line(line.number + 1).text.trim()) return false;
  const insert = `\n${m[1]}\n${m[1]}${m[2]}`;
  view.dispatch({
    changes: { from: r.head, insert },
    selection: { anchor: r.head + m[1].length + 1 },
    scrollIntoView: true,
    userEvent: 'input',
  });
  if (m[3].toLowerCase() === 'mermaid') setTimeout(() => startCompletion(view), 0);
  return true;
}

const assistKeymap = Prec.high(
  keymap.of([
    { key: 'Mod-b', run: formatCommands.bold },
    { key: 'Mod-i', run: formatCommands.italic },
    { key: 'Mod-k', run: insertLink },
    { key: 'Mod-Shift-x', run: formatCommands.strike },
    { key: 'Mod-`', run: formatCommands.code },
    { key: 'Enter', run: closeFence },
  ]),
);

// ---------- smart paste ----------

const smartPaste = EditorView.domEventHandlers({
  paste(event, view) {
    const text = event.clipboardData?.getData('text/plain');
    if (!text) return false;
    const { state } = view;
    const r = state.selection.main;
    if (fenceAt(state, r.from)) return false;
    // URL over selected text -> [text](url)
    const sel = state.sliceDoc(r.from, r.to);
    if (sel && !sel.includes('\n') && /^https?:\/\/\S+$/.test(text.trim()) && !/^https?:\/\//.test(sel)) {
      event.preventDefault();
      const insert = `[${sel}](${text.trim()})`;
      view.dispatch({ changes: { from: r.from, to: r.to, insert }, selection: { anchor: r.from + insert.length }, userEvent: 'input.paste' });
      return true;
    }
    // Cells copied from Excel / Google Sheets -> a markdown table.
    const table = tsvToTable(text);
    if (table) {
      event.preventDefault();
      const line = state.doc.lineAt(r.from);
      const prev = line.number > 1 ? state.doc.line(line.number - 1).text : '';
      const lead = state.sliceDoc(line.from, r.from).trim() ? '\n\n' : prev.trim() ? '\n' : '';
      const insert = lead + table + '\n';
      view.dispatch({ changes: { from: r.from, to: r.to, insert }, selection: { anchor: r.from + insert.length }, userEvent: 'input.paste' });
      return true;
    }
    return false;
  },
});

// ---------- live checks ----------

const mermaidCache = new Map();

function mermaidProblem(src) {
  if (!mermaidCache.has(src)) {
    if (mermaidCache.size > 200) mermaidCache.clear();
    mermaidCache.set(
      src,
      mermaid.parse(src).then(
        () => null,
        (e) => e || new Error('Unknown error'),
      ),
    );
  }
  return mermaidCache.get(src);
}

const QUOTE_FIXES = [
  // id[text (x)] -> id["text (x)"]
  [/(\b[\w-]+)\[(?!["(\[/\\])([^\]\n"]*[(){}<>#&;][^\]\n"]*)\]/g, '$1["$2"]'],
  [/(\b[\w-]+)\{(?![{"])([^}\n"]*[()\[\]<>#&;][^}\n"]*)\}/g, '$1{"$2"}'],
  [/(\b[\w-]+)\((?![("\[])([^)\n"]*[\[\]{}<>#&;][^)\n"]*)\)/g, '$1("$2")'],
  [/\|(?!")([^|\n"]*[(){}\[\]<>#&;][^|\n"]*)\|/g, '|"$1"|'],
];

function quoteFix(text) {
  let out = text;
  for (const [re, rep] of QUOTE_FIXES) out = out.replace(re, rep);
  return out !== text ? out : null;
}

function openers(kind) {
  if (kind === 'flowchart') return /^\s*subgraph\b/;
  if (kind === 'sequenceDiagram') return /^\s*(loop|alt|opt|par|critical|break|rect|box)\b/;
  if (kind === 'stateDiagram-v2') return null;
  return null;
}

async function checkMermaid(state, fence, out) {
  const { doc } = state;
  const startLine = fence.open.number + 1;
  const endLine = fence.closed ? fence.close.number - 1 : fence.close.number;
  if (endLine < startLine || !doc.sliceString(doc.line(startLine).from, doc.line(endLine).to).trim()) {
    out.push({
      from: fence.open.from,
      to: fence.open.to,
      severity: 'info',
      message: 'Empty diagram. Press Enter on the next line, or Ctrl+Space, to choose a diagram type.',
    });
    return;
  }
  const src = doc.sliceString(doc.line(startLine).from, doc.line(endLine).to);
  const err = await mermaidProblem(src);
  if (!err) return;
  const raw = String(err.message || err.str || err);
  const lines = src.split('\n');
  const firstIdx = lines.findIndex((l) => l.trim() && !l.trim().startsWith('%%'));
  const kind = mermaidKind(lines[firstIdx] || '');

  // Unknown diagram type on the first line.
  if (err.name === 'UnknownDiagramError' || /No diagram type detected/i.test(raw)) {
    const line = doc.line(startLine + Math.max(0, firstIdx));
    const word = line.text.trim().split(/\s+/)[0] || '';
    const guesses = closest(word, MERMAID_FIRST_WORDS, 4, 3);
    out.push({
      from: line.from,
      to: line.to,
      severity: 'error',
      source: 'Mermaid',
      message: `"${word}" is not a diagram type. The first line must name the diagram, e.g. "flowchart TD", "sequenceDiagram" or "gantt".`,
      actions: guesses.map((g) => ({
        name: `Use ${g}`,
        apply: (view, from) => {
          const l = view.state.doc.lineAt(from);
          const i = l.text.indexOf(word);
          view.dispatch({ changes: { from: l.from + i, to: l.from + i + word.length, insert: g } });
        },
      })),
    });
    return;
  }

  // Where: jison errors carry hash.loc, others mention "line N".
  let lineNo = null;
  let col = null;
  let colEnd = null;
  const loc = err.hash?.loc;
  if (loc?.first_line) {
    lineNo = loc.first_line;
    if (loc.last_line === loc.first_line) {
      col = loc.first_column;
      colEnd = loc.last_column;
    }
  } else {
    const m = /line[:\s]+(\d+)(?:[,\s]+column[:\s]+(\d+))?/i.exec(raw);
    if (m) {
      lineNo = Number(m[1]);
      if (m[2]) col = Number(m[2]) - 1;
    }
  }
  if (!lineNo || lineNo > lines.length) {
    // Reported past the end: blame the last non-empty line.
    lineNo = lines.length;
    while (lineNo > 1 && !lines[lineNo - 1].trim()) lineNo--;
    col = null;
  }
  const line = doc.line(startLine + lineNo - 1);
  let from = line.from;
  let to = line.to;
  if (col != null && col < line.length) {
    from = line.from + col;
    to = colEnd != null && colEnd > col ? Math.min(line.to, line.from + colEnd) : Math.min(line.to, from + 1);
    if (to <= from) to = line.to;
  }

  const actions = [];
  const hints = [];
  const text = line.text;
  const fixed = quoteFix(text);
  if (fixed && (kind === 'flowchart' || kind === null)) {
    hints.push('Text containing ( ) [ ] { } or other symbols must be in quotes, e.g. A["Text (note)"].');
    actions.push({
      name: 'Add quotes',
      apply: (view) => {
        const l = view.state.doc.line(line.number);
        view.dispatch({ changes: { from: l.from, to: l.to, insert: quoteFix(l.text) ?? l.text } });
      },
    });
  }
  if (kind === 'flowchart' && /(^|[\s>-])end(\s|$|-|\[|\()/.test(text) && !/^\s*end\s*$/.test(text)) {
    hints.push('"end" is a reserved word in flowcharts. Write "End" or "finish" instead.');
  }
  if (kind === 'sequenceDiagram' && /(-{1,2}>>?|-x|-\))/.test(text) && !text.includes(':')) {
    hints.push('A message needs text after a colon, e.g. "A->>B: Hello".');
    actions.push({
      name: 'Add ": message"',
      apply: (view) => {
        const l = view.state.doc.line(line.number);
        view.dispatch({ changes: { from: l.to, insert: ': message' } });
      },
    });
  }
  const open = openers(kind);
  if (open) {
    const opens = lines.filter((l) => open.test(l)).length;
    const ends = lines.filter((l) => /^\s*end\s*$/.test(l)).length;
    if (opens > ends) {
      hints.push(`${opens - ends} block(s) (${kind === 'flowchart' ? 'subgraph' : 'loop / alt / opt…'}) are missing their "end".`);
      actions.push({
        name: 'Add "end"',
        apply: (view) => {
          const l = view.state.doc.line(startLine + lines.length - 1);
          view.dispatch({ changes: { from: l.to, insert: '\n' + /^\s*/.exec(lines[firstIdx + 1] || '    ')[0].replace(/ {4}$/, '') + 'end' } });
        },
      });
    }
  }
  const pairs = { '[': ']', '(': ')', '{': '}' };
  for (const [o, c] of Object.entries(pairs)) {
    const a = text.split(o).length - 1;
    const b = text.split(c).length - 1;
    if (a !== b && !text.includes('"')) {
      hints.push(`Brackets don't match on this line: ${a} "${o}" but ${b} "${c}".`);
      break;
    }
  }
  if (/got 'EOF'|end of input/i.test(raw) && !hints.length) hints.push('The diagram looks unfinished, for example an arrow without a target.');

  // A short version of the parser's own words.
  const expecting = /Expecting (.+?), got '([^']+)'/.exec(raw);
  const detail = expecting
    ? `Found "${(expecting[2] || '').toLowerCase()}" where Mermaid expected something else.`
    : raw.split('\n').filter((l) => l.trim() && !/^[-.]*\^$/.test(l.trim()))[0]?.slice(0, 160) || raw.slice(0, 160);
  out.push({
    from,
    to,
    severity: 'error',
    source: 'Mermaid',
    message: [`Mermaid can't read this line.`, ...hints, hints.length ? '' : detail].filter(Boolean).join('\n'),
    actions,
  });
}

function katexError(tex, display) {
  try {
    katex.renderToString(tex, { displayMode: display, throwOnError: true, strict: false });
    return null;
  } catch (e) {
    return e;
  }
}

function mathMessage(e) {
  const msg = String(e.rawMessage || e.message || e);
  const cmd = /Undefined control sequence: (\\\w+)/.exec(msg);
  if (cmd) return `Unknown formula command ${cmd[1]}. Check the spelling (e.g. \\frac, \\sqrt, \\alpha).`;
  if (/Expected '}'|Expected group|Unexpected end of input/.test(msg)) return `The formula is missing a closing "}".`;
  return `Formula error: ${msg}`;
}

function checkMath(state, block, out) {
  const { open, close, closed } = block;
  if (!closed) {
    out.push({
      from: open.from,
      to: open.to,
      severity: 'error',
      source: 'Math',
      message: 'This $$ formula block is never closed. Add a line with $$ after the formula.',
      actions: [
        {
          name: 'Close it here',
          apply: (view) => {
            const l = view.state.doc.line(open.number);
            view.dispatch({ changes: { from: l.to, insert: '\n\n$$' } });
          },
        },
      ],
    });
    return;
  }
  const from = open.from + open.text.indexOf('$$') + 2;
  const to = close.from + close.text.lastIndexOf('$$');
  if (to <= from) return;
  const tex = state.sliceDoc(from, to);
  const e = katexError(tex, true);
  if (!e) return;
  const at = typeof e.position === 'number' ? from + e.position : open.from;
  out.push({ from: at, to: Math.min(to, at + (e.length || 1)), severity: 'error', source: 'Math', message: mathMessage(e) });
}

const INLINE_MATH = /(?<![\\$])\$(?=[^\s$])((?:\\.|[^\\$\n])*?[^\s\\])\$(?![\d$])/g;
const LINK = /(!?)\[((?:[^[\]\n]|\[[^\]\n]*\])*)\](\s*)\(([^)\n]*)\)/g;

async function lintDoc(view) {
  const { state } = view;
  const { doc } = state;
  const out = [];
  const { blocks, code, fences, math } = scanDoc(state);
  const masked = (pos) => inRanges(code, pos);
  const inBlock = (pos) => inRanges(blocks, pos);

  // Code blocks: unclosed fences, then Mermaid.
  const mermaidJobs = [];
  for (const f of fences) {
    if (!f.closed) {
      out.push({
        from: f.open.from,
        to: f.open.to,
        severity: 'error',
        source: 'Code block',
        message: `This code block is never closed, so everything below it shows as code. Add a line with ${f.marker} where it should end.`,
        actions: [
          {
            name: `Add ${f.marker} at the end`,
            apply: (v) => v.dispatch({ changes: { from: v.state.doc.length, insert: (v.state.doc.toString().endsWith('\n') ? '' : '\n') + f.marker + '\n' } }),
          },
        ],
      });
    }
    if (f.lang === 'mermaid') mermaidJobs.push(checkMermaid(state, f, out));
  }
  for (const m of math) checkMath(state, m, out);

  const text = doc.toString();
  const toc = renderMarkdown(text).toc;
  const ids = new Set(toc.map((h) => h.id));
  const footRefs = [];
  const footDefs = new Set();
  const localLinks = [];

  for (let n = 1; n <= doc.lines; n++) {
    const line = doc.line(n);
    const t = line.text;
    if (!t.trim() || inBlock(line.from)) continue;

    // "#Title" -> "# Title"
    let m = /^(\s{0,3})(#{1,6})(?=[^\s#!])/.exec(t);
    if (m) {
      const at = line.from + m[0].length;
      out.push({
        from: line.from,
        to: line.to,
        severity: 'warning',
        source: 'Heading',
        message: `Add a space after "${m[2]}" to make this a heading.`,
        actions: [{ name: 'Add space', apply: (v) => v.dispatch({ changes: { from: at, insert: ' ' } }) }],
      });
    }
    // "-item" / "1.item"
    m = /^(\s*)(-|\d+\.)(?=\p{L})/u.exec(t);
    if (m && !/^\s*-{2,}/.test(t)) {
      const at = line.from + m[0].length;
      out.push({
        from: line.from + m[1].length,
        to: at,
        severity: 'info',
        source: 'List',
        message: `Add a space after "${m[2]}" to make this a list item.`,
        actions: [{ name: 'Add space', apply: (v) => v.dispatch({ changes: { from: at, insert: ' ' } }) }],
      });
    }
    // Checkbox typos: "-[ ]", "- []", "-[x]"
    m = /^(\s*)([-*+])(\s*)\[( ?|x|X)\](\s*)/.exec(t);
    if (m && !/^\s*[-*+] \[[ xX]\] /.test(t)) {
      const done = m[4].toLowerCase() === 'x';
      const from = line.from + m[1].length;
      const to = line.from + m[0].length;
      out.push({
        from,
        to,
        severity: 'info',
        source: 'Checklist',
        message: 'A checklist item is written "- [ ] task" (or "- [x] task" when done).',
        actions: [
          {
            name: 'Fix',
            apply: (v) => v.dispatch({ changes: { from, to, insert: done ? '- [x] ' : '- [ ] ' } }),
          },
        ],
      });
    }
    // Alerts: > [!NOTE]
    m = /^\s*>\s*\[!(\w*)\]/.exec(t);
    if (m && !ALERT_TYPES.some((a) => a.label === m[1].toUpperCase())) {
      const at = line.from + t.indexOf('[!') + 2;
      const typed = m[1];
      const guesses = closest(typed || 'NOTE', ALERT_TYPES.map((a) => a.label), 9, 2);
      out.push({
        from: at,
        to: at + typed.length,
        severity: 'warning',
        source: 'Alert',
        message: `Unknown alert type "${typed}". Use NOTE, TIP, IMPORTANT, WARNING or CAUTION.`,
        actions: guesses.map((g) => ({ name: g, apply: (v) => v.dispatch({ changes: { from: at, to: at + typed.length, insert: g } }) })),
      });
    }
    // Footnote definitions
    m = /^\s{0,3}\[\^([^\]]+)\]:/.exec(t);
    if (m) footDefs.add(m[1]);

    // Inline checks, skipping `code`.
    const ok = (i) => !masked(line.from + i);
    for (const b of t.matchAll(/\*\*([^*\n]+?)\*\*/g)) {
      if (!ok(b.index) || !b[1].trim() || b[1] === b[1].trim()) continue;
      const from = line.from + b.index;
      const fixed = `**${b[1].trim()}**`;
      out.push({
        from,
        to: from + b[0].length,
        severity: 'warning',
        source: 'Bold',
        message: 'Bold only works without spaces just inside the ** **.',
        actions: [{ name: 'Remove the spaces', apply: (v) => v.dispatch({ changes: { from, to: from + b[0].length, insert: fixed } }) }],
      });
    }
    for (const f of t.matchAll(/\[\^([^\]\s]+)\](?!:)/g)) if (ok(f.index)) footRefs.push({ id: f[1], from: line.from + f.index, to: line.from + f.index + f[0].length });
    for (const mm of t.matchAll(INLINE_MATH)) {
      if (!ok(mm.index)) continue;
      const e = katexError(mm[1], false);
      if (e) {
        const at = line.from + mm.index + 1 + (typeof e.position === 'number' ? e.position : 0);
        out.push({ from: at, to: Math.min(line.from + mm.index + mm[0].length, at + (e.length || 1)), severity: 'error', source: 'Math', message: mathMessage(e) });
      }
    }
    for (const l of t.matchAll(LINK)) {
      if (!ok(l.index)) continue;
      const from = line.from + l.index;
      const to = from + l[0].length;
      const kind = l[1] ? 'Image' : 'Link';
      if (l[3]) {
        const spaceFrom = from + l[1].length + l[2].length + 2;
        out.push({
          from,
          to,
          severity: 'warning',
          source: kind,
          message: `Remove the space between ] and ( or the ${kind.toLowerCase()} won't work.`,
          actions: [{ name: 'Remove space', apply: (v) => v.dispatch({ changes: { from: spaceFrom, to: spaceFrom + l[3].length } }) }],
        });
        continue;
      }
      let dest = l[4].trim();
      const destFrom = from + l[0].lastIndexOf('(') + 1;
      if (!dest) {
        out.push({ from, to, severity: 'info', source: kind, message: `Empty ${kind.toLowerCase()}: put the ${l[1] ? 'image path' : 'address'} between ( ).` });
        continue;
      }
      if (dest.startsWith('<')) dest = dest.slice(1, dest.indexOf('>') > 0 ? dest.indexOf('>') : undefined);
      else {
        const parts = /^(\S+)(?:\s+("[^"]*"|'[^']*'|\([^)]*\)))?$/.exec(dest);
        if (!parts) {
          const raw = l[4];
          out.push({
            from,
            to,
            severity: 'warning',
            source: kind,
            message: `${kind} addresses can't contain spaces. Write them as %20.`,
            actions: [
              {
                name: 'Replace spaces with %20',
                apply: (v) => v.dispatch({ changes: { from: destFrom, to: destFrom + raw.length, insert: raw.trim().replace(/ /g, '%20') } }),
              },
            ],
          });
          continue;
        }
        dest = parts[1];
      }
      if (dest.startsWith('#')) {
        let anchor = dest.slice(1);
        try {
          anchor = decodeURIComponent(anchor);
        } catch {}
        if (anchor && !ids.has(anchor) && !text.includes(`id="${anchor}"`) && !/^fn/.test(anchor)) {
          const guesses = closest(anchor, [...ids], 6, 3);
          const at = from + l[0].lastIndexOf('(#') + 2;
          out.push({
            from,
            to,
            severity: 'warning',
            source: 'Link',
            message: `No heading "#${anchor}" in this document.${guesses.length ? '' : ' Type ](# to pick from the headings.'}`,
            actions: guesses.map((g) => ({ name: `#${g}`, apply: (v) => v.dispatch({ changes: { from: at, to: at + dest.length - 1, insert: g } }) })),
          });
        }
        continue;
      }
      if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(dest)) continue;
      const path = host.resolveLocal(dest);
      if (path) localLinks.push({ path, from, to, kind, dest, destFrom });
    }
  }

  // Footnotes without text.
  for (const r of footRefs) {
    if (footDefs.has(r.id)) continue;
    out.push({
      from: r.from,
      to: r.to,
      severity: 'warning',
      source: 'Footnote',
      message: `Footnote [^${r.id}] has no text. Add "[^${r.id}]: ..." anywhere in the document.`,
      actions: [
        {
          name: 'Add it at the end',
          apply: (v) => {
            const end = v.state.doc.length;
            const sep = v.state.doc.toString().endsWith('\n') ? '\n' : '\n\n';
            const insert = `${sep}[^${r.id}]: `;
            v.dispatch({ changes: { from: end, insert }, selection: { anchor: end + insert.length }, scrollIntoView: true });
            v.focus();
          },
        },
      ],
    });
  }

  lintTables(state, inBlock, out);

  // Links and images to missing files.
  if (localLinks.length) {
    const exists = await host.pathsExist(localLinks.map((l) => l.path));
    const missing = localLinks.filter((_, i) => !exists[i]).slice(0, 20);
    for (const l of missing) {
      const slash = Math.max(l.path.lastIndexOf('\\'), l.path.lastIndexOf('/'));
      const name = l.path.slice(slash + 1);
      const entries = await host.listDir(l.path.slice(0, slash)).catch(() => []);
      const guesses = closest(name, entries.filter((e) => !e.dir).map((e) => e.name), 4, 3);
      const relDir = l.dest.includes('/') ? l.dest.slice(0, l.dest.lastIndexOf('/') + 1) : '';
      out.push({
        from: l.from,
        to: l.to,
        severity: 'warning',
        source: l.kind,
        message: `File not found: ${decodeURIComponent(l.dest)}`,
        actions: guesses.map((g) => ({
          name: g,
          apply: (v) => v.dispatch({ changes: { from: l.destFrom, to: l.destFrom + l.dest.length, insert: relDir + encodePath(g) } }),
        })),
      });
    }
  }

  await Promise.all(mermaidJobs);
  // The document may have changed while we waited; CodeMirror drops stale results.
  return out.filter((d) => d.from <= doc.length && d.to <= doc.length).sort((a, b) => a.from - b.from);
}

function lintTables(state, masked, out) {
  const { doc } = state;
  for (let n = 1; n < doc.lines; n++) {
    const line = doc.line(n);
    if (masked(line.from) || !line.text.includes('|')) continue;
    const next = doc.line(n + 1);
    const prev = n > 1 ? doc.line(n - 1).text : '';
    if (prev.includes('|') && prev.trim() && !masked(doc.line(n - 1).from)) continue; // not the first row
    if (DELIM.test(next.text) && next.text.includes('-')) {
      const header = splitRow(line.text);
      const delim = splitRow(next.text);
      let end = n + 1;
      while (end + 1 <= doc.lines && doc.line(end + 1).text.trim() && !/^\s*(#|```|~~~|>|[-*+] |\d+\. )/.test(doc.line(end + 1).text)) end++;
      const first = n;
      // "Fix table" covers the rows with pipes; a glued text line gets its own fix.
      let last = n + 1;
      while (last < end && doc.line(last + 1).text.includes('|')) last++;
      const fix = { name: 'Fix table', apply: (v) => formatTableAt(v, first, last) };
      if (delim.length !== header.length) {
        out.push({
          from: next.from,
          to: next.to,
          severity: 'error',
          source: 'Table',
          message: `This table won't show: the header has ${header.length} columns but the | --- | line has ${delim.length}.`,
          actions: [fix],
        });
      }
      for (let k = n + 2; k <= end; k++) {
        const row = doc.line(k);
        if (!row.text.includes('|')) {
          out.push({
            from: row.from,
            to: row.to,
            severity: 'warning',
            source: 'Table',
            message: 'This line becomes part of the table above. Add an empty line before it.',
            actions: [{ name: 'Add empty line', apply: (v) => v.dispatch({ changes: { from: v.state.doc.line(k).from, insert: '\n' } }) }],
          });
          break;
        }
        const cells = splitRow(row.text).length;
        if (cells !== header.length) {
          out.push({
            from: row.from,
            to: row.to,
            severity: 'warning',
            source: 'Table',
            message:
              cells < header.length
                ? `This row has ${cells} of ${header.length} cells; the rest will be empty.`
                : `This row has ${cells} cells but the header only ${header.length}; the extra cells are hidden.`,
            actions: [fix],
          });
        }
      }
      n = end;
      continue;
    }
    // Rows like | a | b | without the | --- | line: not a table.
    const looksLikeRow = (s) => /^\s*\|.*\|\s*$/.test(s);
    if (looksLikeRow(line.text) && looksLikeRow(next.text) && !DELIM.test(next.text)) {
      const cols = splitRow(line.text).length;
      const headerLine = n;
      out.push({
        from: line.from,
        to: line.to,
        severity: 'warning',
        source: 'Table',
        message: 'This looks like a table, but the line under the header (| --- | --- |) is missing, so it shows as plain text.',
        actions: [
          {
            name: 'Add the line',
            apply: (v) => v.dispatch({ changes: { from: v.state.doc.line(headerLine).to, insert: '\n|' + ' --- |'.repeat(cols) } }),
          },
        ],
      });
      while (n + 1 < doc.lines && looksLikeRow(doc.line(n + 1).text)) n++;
    }
  }
}

// Reports the number of problems to the format bar.
const problemCounter = ViewPlugin.fromClass(
  class {
    constructor(view) {
      this.report(view);
    }
    update(u) {
      if (u.transactions.length || u.docChanged) this.report(u.view);
    }
    report(view) {
      let errors = 0;
      let warnings = 0;
      forEachDiagnostic(view.state, (d) => {
        if (d.severity === 'error') errors++;
        else if (d.severity === 'warning') warnings++;
      });
      if (errors !== this.errors || warnings !== this.warnings) {
        this.errors = errors;
        this.warnings = warnings;
        host.onProblems(errors, warnings);
      }
    }
  },
);

// ---------- everything for one editor state ----------

export function assistExtensions() {
  return [
    assistKeymap,
    autocompletion({
      override: [completions],
      icons: true,
      closeOnBlur: true,
      maxRenderedOptions: 60,
    }),
    linter(lintDoc, { delay: 600 }),
    lintGutter(),
    problemCounter,
    smartPaste,
    placeholder('Type / to insert a heading, table, checklist or diagram…   F1: syntax help'),
  ];
}

// Image dropped on the editor: insert ![name](relative path) where it landed.
export function insertImagesAt(view, pos, images) {
  const insert = images.map((i) => `![${i.name.replace(/\.[^.]+$/, '')}](${i.path})`).join('\n');
  view.dispatch({ changes: { from: pos, insert }, selection: { anchor: pos + insert.length }, scrollIntoView: true });
  view.focus();
}

export { CATALOG, SECTIONS, exampleText };
