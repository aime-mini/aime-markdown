// Syntax help panel (F1): every catalog item with its source and how it
// looks, searchable; clicking Insert puts it into the editor.

import { CATALOG, SECTIONS, exampleText } from './snippets.js';

export function createHelpPanel({ panel, onInsert, renderSample }) {
  const list = panel.querySelector('.help-list');
  const search = panel.querySelector('.help-search');
  const cards = [];

  for (const section of SECTIONS) {
    const items = CATALOG.filter((i) => i.section === section);
    const group = document.createElement('section');
    group.className = 'help-group';
    const h = document.createElement('h3');
    h.textContent = section;
    group.append(h);
    for (const item of items) {
      const card = document.createElement('div');
      card.className = 'help-card';
      const head = document.createElement('div');
      head.className = 'help-card-head';
      const title = document.createElement('span');
      title.className = 'help-title';
      title.textContent = item.label;
      head.append(title);
      if (item.shortcut) {
        const k = document.createElement('kbd');
        k.textContent = item.shortcut;
        head.append(k);
      }
      const insert = document.createElement('button');
      insert.className = 'help-insert';
      insert.textContent = 'Insert';
      insert.title = 'Insert at the cursor';
      insert.addEventListener('click', () => onInsert(item));
      head.append(insert);
      card.append(head);
      if (item.detail) {
        const d = document.createElement('div');
        d.className = 'help-detail';
        d.textContent = item.detail;
        card.append(d);
      }
      const pre = document.createElement('pre');
      pre.className = 'help-code';
      pre.textContent = exampleText(item);
      const sample = document.createElement('div');
      sample.className = 'help-sample markdown-body';
      card.append(pre, sample);
      group.append(card);
      cards.push({ item, card, group, sample, rendered: false });
    }
    list.append(group);
  }

  // Samples are rendered when they scroll into view (diagrams take a moment).
  const observer = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const c = cards.find((x) => x.card === e.target);
        if (c && !c.rendered) {
          c.rendered = true;
          renderSample(exampleText(c.item), c.sample).catch(() => {});
        }
      }
    },
    { root: list, rootMargin: '200px' },
  );
  for (const c of cards) observer.observe(c.card);

  search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    for (const c of cards) {
      const hay = `${c.item.label} ${c.item.keys || ''} ${c.item.section} ${c.item.detail || ''}`.toLowerCase();
      c.card.hidden = q && !q.split(/\s+/).every((w) => hay.includes(w));
    }
    for (const g of list.querySelectorAll('.help-group')) {
      g.hidden = ![...g.querySelectorAll('.help-card')].some((c) => !c.hidden);
    }
  });
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const first = cards.find((c) => !c.card.hidden);
      if (first) onInsert(first.item);
    }
  });

  return {
    get open() {
      return !panel.hidden;
    },
    show() {
      panel.hidden = false;
      document.body.classList.add('help-open');
      // Re-render with the current theme.
      for (const c of cards) c.rendered = false;
      for (const c of cards) {
        observer.unobserve(c.card);
        observer.observe(c.card);
      }
      search.focus();
      search.select();
    },
    hide() {
      panel.hidden = true;
      document.body.classList.remove('help-open');
    },
  };
}
