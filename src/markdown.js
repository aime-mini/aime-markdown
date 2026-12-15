import MarkdownIt from 'markdown-it';
import taskLists from 'markdown-it-task-lists';
import footnote from 'markdown-it-footnote';
import deflist from 'markdown-it-deflist';
import sub from 'markdown-it-sub';
import sup from 'markdown-it-sup';
import mark from 'markdown-it-mark';
import ins from 'markdown-it-ins';
import abbr from 'markdown-it-abbr';
import { full as emoji } from 'markdown-it-emoji';
import frontMatter from 'markdown-it-front-matter';
import githubAlerts from 'markdown-it-github-alerts';
import katex from '@vscode/markdown-it-katex';
import hljs from 'highlight.js';
import DOMPurify from 'dompurify';
import 'katex/dist/katex.min.css';

const md = new MarkdownIt({
  html: true,
  linkify: true,
  highlight(code, lang) {
    if (lang && hljs.getLanguage(lang)) {
      try {
        return hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
      } catch {}
    }
    return '';
  },
});

md.use(taskLists)
  .use(footnote)
  .use(deflist)
  .use(sub)
  .use(sup)
  .use(mark)
  .use(ins)
  .use(abbr)
  .use(emoji)
  .use(githubAlerts)
  .use(katex, { throwOnError: false })
  .use(frontMatter, () => {});

function escapeHtml(s) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

// YAML front matter: simple "key: value" pairs as a table, anything else verbatim.
md.renderer.rules.front_matter = (tokens, idx) => {
  const yaml = tokens[idx].meta || '';
  const rows = yaml.split(/\r?\n/).filter((l) => l.trim());
  const simple = rows.every((l) => /^[\w.-]+\s*:/.test(l));
  if (!rows.length) return '';
  if (!simple) return `<pre class="front-matter"><code>${escapeHtml(yaml)}</code></pre>\n`;
  const cells = rows
    .map((l) => {
      const i = l.indexOf(':');
      const value = l.slice(i + 1).trim().replace(/^["']|["']$/g, '');
      return `<tr><th>${escapeHtml(l.slice(0, i).trim())}</th><td>${escapeHtml(value)}</td></tr>`;
    })
    .join('');
  return `<table class="front-matter">${cells}</table>\n`;
};

// ```mermaid blocks become placeholders; main.js renders them to SVG.
const defaultFence = md.renderer.rules.fence;
md.renderer.rules.fence = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  const lang = token.info.trim().split(/\s+/)[0].toLowerCase();
  if (lang === 'mermaid') {
    const line = token.map ? token.map[0] : 0;
    return `<div class="mermaid-block" data-line="${line}" data-src="${encodeURIComponent(token.content)}"></div>\n`;
  }
  return defaultFence(tokens, idx, options, env, self);
};

// Source line numbers on block elements, used for editor -> preview scroll sync.
md.core.ruler.push('source_lines', (state) => {
  for (const token of state.tokens) {
    if (token.map && (token.nesting === 1 || token.type === 'fence' || token.type === 'hr' || token.type === 'code_block')) {
      token.attrSet('data-line', String(token.map[0]));
    }
  }
});

function slugify(text) {
  const slug = text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s+/g, '-');
  return slug || 'section';
}

// Heading ids + table of contents.
md.core.ruler.push('heading_ids', (state) => {
  const used = new Map();
  const toc = [];
  const tokens = state.tokens;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type !== 'heading_open') continue;
    const inline = tokens[i + 1];
    const text = (inline.children || [])
      .filter((c) => c.type === 'text' || c.type === 'code_inline' || c.type === 'emoji')
      .map((c) => c.content)
      .join('');
    let id = slugify(text);
    const n = used.get(id) || 0;
    used.set(id, n + 1);
    if (n) id += `-${n}`;
    token.attrSet('id', id);
    toc.push({ level: Number(token.tag.slice(1)), text, id, line: token.map ? token.map[0] : 0 });
  }
  state.env.toc = toc;
});

export function renderMarkdown(source) {
  const env = {};
  const html = md.render(source, env);
  return {
    html: DOMPurify.sanitize(html, { ADD_ATTR: ['target'], SANITIZE_DOM: false }),
    toc: env.toc || [],
  };
}
