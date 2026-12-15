// Everything the editor can insert: the "/" menu, the format bar's menus and
// the syntax help panel (F1) all read from this one catalog.
//
// `template` uses CodeMirror snippet fields: ${1:placeholder}, Tab jumps to
// the next one. `block` items go on a line of their own; the others are
// inserted at the cursor.

import { keyLabel } from './platform.js';

const today = () => new Date().toISOString().slice(0, 10);

export const SECTIONS = ['Text', 'Lists', 'Blocks', 'Links & media', 'Tables', 'Alerts', 'Math', 'Diagrams'];

export const CATALOG = [
  // ---------- text ----------
  { id: 'h1', section: 'Text', label: 'Heading 1', keys: 'title h1 #', template: '# ${1:Heading}', block: true },
  { id: 'h2', section: 'Text', label: 'Heading 2', keys: 'subtitle h2 ##', template: '## ${1:Heading}', block: true },
  { id: 'h3', section: 'Text', label: 'Heading 3', keys: 'h3 ###', template: '### ${1:Heading}', block: true },
  { id: 'bold', section: 'Text', label: 'Bold', keys: 'strong b', shortcut: 'Ctrl+B', template: '**${1:bold text}**' },
  { id: 'italic', section: 'Text', label: 'Italic', keys: 'emphasis i', shortcut: 'Ctrl+I', template: '*${1:italic text}*' },
  { id: 'strike', section: 'Text', label: 'Strikethrough', keys: 'delete s', shortcut: 'Ctrl+Shift+X', template: '~~${1:text}~~' },
  { id: 'mark', section: 'Text', label: 'Highlight', keys: 'mark yellow', template: '==${1:text}==' },
  { id: 'code', section: 'Text', label: 'Inline code', keys: 'monospace backtick', shortcut: 'Ctrl+`', template: '`${1:code}`' },
  { id: 'sub', section: 'Text', label: 'Subscript', keys: 'h2o', template: 'H~${1:2}~O' },
  { id: 'sup', section: 'Text', label: 'Superscript', keys: 'power', template: 'x^${1:2}^' },
  { id: 'kbd', section: 'Text', label: 'Keyboard key', keys: 'kbd shortcut', template: '<kbd>${1:Ctrl}</kbd> + <kbd>${2:C}</kbd>' },
  { id: 'comment', section: 'Text', label: 'Hidden comment', keys: 'note todo', template: '<!-- ${1:only visible in the editor} -->' },

  // ---------- lists ----------
  { id: 'ul', section: 'Lists', label: 'Bullet list', keys: 'unordered dash', template: '- ${1:First item}\n- ${2:Second item}', block: true },
  { id: 'ol', section: 'Lists', label: 'Numbered list', keys: 'ordered 1.', template: '1. ${1:First step}\n2. ${2:Second step}', block: true },
  { id: 'task', section: 'Lists', label: 'Checklist', keys: 'todo task checkbox', template: '- [ ] ${1:To do}\n- [x] ${2:Done}', block: true },
  { id: 'nested', section: 'Lists', label: 'Nested list', keys: 'indent sub', template: '- ${1:Item}\n  - ${2:Sub item}\n  - ${3:Sub item}', block: true },
  { id: 'deflist', section: 'Lists', label: 'Definition list', keys: 'term glossary', template: '${1:Term}\n: ${2:Definition}', block: true },

  // ---------- blocks ----------
  { id: 'quote', section: 'Blocks', label: 'Quote', keys: 'blockquote >', template: '> ${1:Quote}', block: true },
  { id: 'codeblock', section: 'Blocks', label: 'Code block', keys: 'fence pre snippet ```', template: '```${1:js}\n${2:code}\n```', block: true },
  { id: 'hr', section: 'Blocks', label: 'Divider / new slide', keys: 'horizontal rule line --- slide', template: '---\n', block: true, detail: 'Also starts a new slide in Present mode' },
  { id: 'details', section: 'Blocks', label: 'Collapsible section', keys: 'details summary toggle spoiler', template: '<details>\n<summary>${1:Click to expand}</summary>\n\n${2:Hidden content}\n\n</details>', block: true },
  { id: 'frontmatter', section: 'Blocks', label: 'Front matter', keys: 'yaml metadata title author', template: '---\ntitle: ${1:Title}\nauthor: ${2:Name}\ndate: ' + '${3:DATE}' + '\n---', block: true },
  { id: 'footnote', section: 'Blocks', label: 'Footnote', keys: 'reference cite', template: '[^${1:1}]', detail: 'Adds the note text at the end of the document' },

  // ---------- links & media ----------
  { id: 'link', section: 'Links & media', label: 'Link', keys: 'url href web', shortcut: 'Ctrl+K', template: '[${1:text}](${2:https://})' },
  { id: 'image', section: 'Links & media', label: 'Image', keys: 'picture photo img', template: '![${1:description}](${2:image.png})' },
  { id: 'anchor', section: 'Links & media', label: 'Link to a heading', keys: 'anchor section jump #', template: '[${1:text}](#${2:heading})' },
  { id: 'mdlink', section: 'Links & media', label: 'Link to another file', keys: 'md document page', template: '[${1:text}](${2:other.md})' },

  // ---------- tables ----------
  { id: 'table', section: 'Tables', label: 'Table', keys: 'grid columns rows', template: '| ${1:Column 1} | ${2:Column 2} | ${3:Column 3} |\n| --- | --- | --- |\n| ${4} | ${5} | ${6} |', block: true },
  { id: 'table-align', section: 'Tables', label: 'Table with alignment', keys: 'left center right', template: '| ${1:Left} | ${2:Center} | ${3:Right} |\n| :--- | :---: | ---: |\n| a | b | c |', block: true },

  // ---------- alerts ----------
  { id: 'note', section: 'Alerts', label: 'Note', keys: 'alert info callout', template: '> [!NOTE]\n> ${1:Useful information.}', block: true },
  { id: 'tip', section: 'Alerts', label: 'Tip', keys: 'alert hint callout', template: '> [!TIP]\n> ${1:Helpful advice.}', block: true },
  { id: 'important', section: 'Alerts', label: 'Important', keys: 'alert callout', template: '> [!IMPORTANT]\n> ${1:Key information.}', block: true },
  { id: 'warning', section: 'Alerts', label: 'Warning', keys: 'alert caution callout', template: '> [!WARNING]\n> ${1:Needs attention.}', block: true },
  { id: 'caution', section: 'Alerts', label: 'Caution', keys: 'alert danger callout', template: '> [!CAUTION]\n> ${1:Risk of a bad outcome.}', block: true },

  // ---------- math ----------
  { id: 'math', section: 'Math', label: 'Inline formula', keys: 'latex katex equation $', template: '$${1:E = mc^2}$' },
  { id: 'mathblock', section: 'Math', label: 'Formula block', keys: 'latex katex equation $$', template: '$$\n${1:\\sum_{i=1}^{n} x_i = \\frac{a}{b}}\n$$', block: true },

  // ---------- diagrams (mermaid) ----------
  {
    id: 'flowchart', section: 'Diagrams', label: 'Flowchart', keys: 'mermaid process flow graph steps decision', mermaid: 'flowchart',
    detail: 'Steps, decisions and arrows',
    template: '```mermaid\nflowchart TD\n    A[${1:Start}] --> B{${2:Is it OK?}}\n    B -- Yes --> C[${3:Continue}]\n    B -- No --> D[${4:Fix it}]\n    D --> B\n```', block: true,
  },
  {
    id: 'sequence', section: 'Diagrams', label: 'Sequence diagram', keys: 'mermaid messages api calls interaction', mermaid: 'sequenceDiagram',
    detail: 'Who sends what to whom, in order',
    template: '```mermaid\nsequenceDiagram\n    actor User\n    participant App\n    participant API\n    User->>App: ${1:Click Save}\n    App->>API: ${2:POST /save}\n    API-->>App: ${3:200 OK}\n    App-->>User: ${4:Show "Saved"}\n```', block: true,
  },
  {
    id: 'classdiagram', section: 'Diagrams', label: 'Class diagram', keys: 'mermaid uml oop object model', mermaid: 'classDiagram',
    detail: 'Classes, fields and relations',
    template: '```mermaid\nclassDiagram\n    class ${1:Animal} {\n        +String name\n        +eat()\n    }\n    class ${2:Dog} {\n        +bark()\n    }\n    ${1:Animal} <|-- ${2:Dog}\n```', block: true,
  },
  {
    id: 'state', section: 'Diagrams', label: 'State diagram', keys: 'mermaid status workflow lifecycle', mermaid: 'stateDiagram-v2',
    detail: 'States and transitions',
    template: '```mermaid\nstateDiagram-v2\n    [*] --> ${1:Draft}\n    ${1:Draft} --> ${2:Review}: submit\n    ${2:Review} --> ${3:Approved}: approve\n    ${2:Review} --> ${1:Draft}: reject\n    ${3:Approved} --> [*]\n```', block: true,
  },
  {
    id: 'er', section: 'Diagrams', label: 'ER diagram', keys: 'mermaid database entity relationship tables schema', mermaid: 'erDiagram',
    detail: 'Database tables and relations',
    template: '```mermaid\nerDiagram\n    ${1:CUSTOMER} ||--o{ ${2:ORDER} : places\n    ${2:ORDER} ||--|{ LINE_ITEM : contains\n    ${1:CUSTOMER} {\n        string name\n        string email\n    }\n```', block: true,
  },
  {
    id: 'gantt', section: 'Diagrams', label: 'Gantt chart', keys: 'mermaid timeline schedule plan project tasks', mermaid: 'gantt',
    detail: 'Project plan on a timeline',
    template: () => '```mermaid\ngantt\n    title ${1:Project plan}\n    dateFormat YYYY-MM-DD\n    section ${2:Design}\n    Requirements :done, a1, ' + today() + ', 5d\n    Mockups      :active, a2, after a1, 7d\n    section ${3:Build}\n    Development  :a3, after a2, 14d\n    Testing      :a4, after a3, 5d\n```', block: true,
  },
  {
    id: 'pie', section: 'Diagrams', label: 'Pie chart', keys: 'mermaid percent share chart', mermaid: 'pie',
    detail: 'Shares of a whole',
    template: '```mermaid\npie title ${1:Budget}\n    "${2:Design}" : 30\n    "${3:Development}" : 50\n    "${4:Testing}" : 20\n```', block: true,
  },
  {
    id: 'mindmap', section: 'Diagrams', label: 'Mind map', keys: 'mermaid brainstorm ideas tree', mermaid: 'mindmap',
    detail: 'Ideas around a central topic (indent = child)',
    template: '```mermaid\nmindmap\n  root((${1:Project}))\n    ${2:Goals}\n      Faster delivery\n      Lower cost\n    ${3:Risks}\n      Scope creep\n```', block: true,
  },
  {
    id: 'timeline', section: 'Diagrams', label: 'Timeline', keys: 'mermaid roadmap history milestones', mermaid: 'timeline',
    detail: 'Events by period',
    template: '```mermaid\ntimeline\n    title ${1:Roadmap}\n    2026 Q1 : Research\n    2026 Q2 : Build : Beta\n    2026 Q3 : Launch\n```', block: true,
  },
  {
    id: 'journey', section: 'Diagrams', label: 'User journey', keys: 'mermaid ux experience steps score', mermaid: 'journey',
    detail: 'Steps a user takes, scored 1–5',
    template: '```mermaid\njourney\n    title ${1:Checkout}\n    section Browse\n      Find product: 5: Customer\n      Add to cart: 4: Customer\n    section Pay\n      Enter card: 2: Customer\n```', block: true,
  },
  {
    id: 'gitgraph', section: 'Diagrams', label: 'Git graph', keys: 'mermaid branch commit merge', mermaid: 'gitGraph',
    detail: 'Branches, commits and merges',
    template: '```mermaid\ngitGraph\n    commit\n    branch ${1:feature}\n    checkout ${1:feature}\n    commit\n    checkout main\n    merge ${1:feature}\n```', block: true,
  },
  {
    id: 'quadrant', section: 'Diagrams', label: 'Quadrant chart', keys: 'mermaid priority matrix 2x2 effort impact', mermaid: 'quadrantChart',
    detail: 'Items placed on two axes',
    template: '```mermaid\nquadrantChart\n    title ${1:Priorities}\n    x-axis Low effort --> High effort\n    y-axis Low impact --> High impact\n    quadrant-1 Plan\n    quadrant-2 Do first\n    quadrant-3 Skip\n    quadrant-4 Delegate\n    Task A: [0.3, 0.8]\n    Task B: [0.7, 0.4]\n```', block: true,
  },
];

for (const item of CATALOG) if (item.shortcut) item.shortcut = keyLabel(item.shortcut);

export const byId = (id) => CATALOG.find((i) => i.id === id);

// The template with today's date and its placeholders filled in: what the
// inserted text looks like before the user edits it.
export function templateText(item) {
  const t = typeof item.template === 'function' ? item.template() : item.template;
  return t.replace('${3:DATE}', `\${3:${today()}}`);
}

export function exampleText(item) {
  return templateText(item).replace(/\$\{\d+(?::([^}]*))?\}/g, (_, p) => p ?? '');
}

// ---------- mermaid: per diagram type ----------

export const MERMAID_TYPES = CATALOG.filter((i) => i.mermaid);

// Words that start a diagram, and what to suggest inside each kind.
const arrow = (label, detail) => ({ label, detail, type: 'arrow' });
const kw = (label, detail, template) => ({ label, detail, template, type: 'keyword' });

export const MERMAID_KEYWORDS = {
  flowchart: [
    kw('subgraph', 'group nodes in a box', 'subgraph ${1:id} [${2:Title}]\n    ${3}\nend'),
    kw('end', 'close a subgraph'),
    kw('direction', 'TB / LR inside a subgraph', 'direction ${1:LR}'),
    kw('classDef', 'define a style', 'classDef ${1:green} fill:${2:#d1fae5},stroke:${3:#10b981}'),
    kw('class', 'apply a style to nodes', 'class ${1:A,B} ${2:green}'),
    kw('style', 'style one node', 'style ${1:A} fill:${2:#dbeafe},stroke:${3:#2563eb}'),
    kw('click', 'make a node a link', 'click ${1:A} "${2:https://}"'),
    kw('linkStyle', 'style an arrow by index', 'linkStyle ${1:0} stroke:${2:red}'),
    kw('Rectangle', 'node shape: id[Text]', '${1:id}[${2:Text}]'),
    kw('Rounded', 'node shape: id(Text)', '${1:id}(${2:Text})'),
    kw('Stadium', 'node shape: id([Text])', '${1:id}([${2:Text}])'),
    kw('Decision', 'node shape: id{Question?}', '${1:id}{${2:Question?}}'),
    kw('Circle', 'node shape: id((Text))', '${1:id}((${2:Text}))'),
    kw('Database', 'node shape: id[(Text)]', '${1:id}[(${2:Database})]'),
    kw('Subroutine', 'node shape: id[[Text]]', '${1:id}[[${2:Text}]]'),
    kw('Hexagon', 'node shape: id{{Text}}', '${1:id}{{${2:Text}}}'),
    kw('Parallelogram', 'node shape: id[/Text/]', '${1:id}[/${2:Input}/]'),
    kw('Text with symbols', 'use quotes for ( ) [ ] { } in text', '${1:id}["${2:Text (with) symbols}"]'),
    arrow('-->', 'arrow'),
    arrow('---', 'line, no arrow head'),
    arrow('-.->', 'dotted arrow'),
    arrow('==>', 'thick arrow'),
    arrow('-- text -->', 'arrow with a label'),
    arrow('-->|text|', 'arrow with a label'),
    arrow('<-->', 'two-way arrow'),
    arrow('--o', 'circle end'),
    arrow('--x', 'cross end'),
  ],
  sequenceDiagram: [
    kw('participant', 'declare a box', 'participant ${1:A} as ${2:Alice}'),
    kw('actor', 'declare a person', 'actor ${1:User}'),
    kw('message', 'A sends to B', '${1:A}->>${2:B}: ${3:message}'),
    kw('reply', 'dashed reply', '${1:B}-->>${2:A}: ${3:reply}'),
    kw('Note right of', 'note beside a participant', 'Note right of ${1:A}: ${2:text}'),
    kw('Note over', 'note across participants', 'Note over ${1:A},${2:B}: ${3:text}'),
    kw('loop', 'repeat', 'loop ${1:Every minute}\n    ${2}\nend'),
    kw('alt', 'if / else', 'alt ${1:success}\n    ${2}\nelse ${3:failure}\n    ${4}\nend'),
    kw('opt', 'optional step', 'opt ${1:condition}\n    ${2}\nend'),
    kw('par', 'in parallel', 'par ${1:first}\n    ${2}\nand ${3:second}\n    ${4}\nend'),
    kw('rect', 'highlight a region', 'rect rgb(${1:240, 245, 255})\n    ${2}\nend'),
    kw('activate', 'show a participant is busy', 'activate ${1:A}'),
    kw('deactivate', 'end a busy period', 'deactivate ${1:A}'),
    kw('autonumber', 'number the messages'),
    kw('end', 'close loop / alt / opt / par'),
    arrow('->>', 'message'),
    arrow('-->>', 'reply (dashed)'),
    arrow('->', 'line without arrow head'),
    arrow('-x', 'lost message (cross)'),
    arrow('-)', 'async message'),
  ],
  classDiagram: [
    kw('class', 'declare a class', 'class ${1:Name} {\n    +${2:String} ${3:field}\n    +${4:method}()\n}'),
    kw('<<interface>>', 'mark as interface', '<<interface>> ${1:Name}'),
    arrow('<|--', 'inheritance'),
    arrow('*--', 'composition'),
    arrow('o--', 'aggregation'),
    arrow('-->', 'association'),
    arrow('..>', 'dependency'),
    arrow('..|>', 'realization'),
    arrow('"1" --> "*"', 'with cardinality'),
  ],
  'stateDiagram-v2': [
    kw('[*]', 'start / end'),
    kw('state', 'composite state', 'state ${1:Name} {\n    ${2}\n}'),
    kw('choice', 'decision point', 'state ${1:check} <<choice>>'),
    kw('note', 'note beside a state', 'note right of ${1:State}\n    ${2:text}\nend note'),
    kw('direction', 'layout direction', 'direction ${1:LR}'),
    arrow('-->', 'transition'),
    arrow('--> B: event', 'transition with a label'),
  ],
  erDiagram: [
    kw('entity', 'table with columns', '${1:ENTITY} {\n    ${2:string} ${3:name}\n    ${4:int} ${5:id} PK\n}'),
    arrow('||--o{', 'one to zero-or-many'),
    arrow('||--|{', 'one to one-or-many'),
    arrow('||--||', 'one to one'),
    arrow('}o--o{', 'many to many'),
    arrow('|o--o|', 'zero-or-one to zero-or-one'),
    kw('PK', 'primary key'),
    kw('FK', 'foreign key'),
  ],
  gantt: [
    kw('title', 'chart title', 'title ${1:Title}'),
    kw('dateFormat', 'how dates are written', 'dateFormat YYYY-MM-DD'),
    kw('axisFormat', 'how the axis shows dates', 'axisFormat %d/%m'),
    kw('section', 'group of tasks', 'section ${1:Name}'),
    kw('task', 'task with start and length', '${1:Task} :${2:t1}, ${3:2026-01-01}, ${4:3d}'),
    kw('after', 'task after another', '${1:Task} :${2:t2}, after ${3:t1}, ${4:5d}'),
    kw('milestone', 'zero-length marker', '${1:Release} :milestone, ${2:m1}, ${3:2026-02-01}, 0d'),
    kw('excludes', 'skip days', 'excludes weekends'),
    kw('done', 'task status'),
    kw('active', 'task status'),
    kw('crit', 'critical (red)'),
  ],
  pie: [kw('title', 'chart title', 'title ${1:Title}'), kw('slice', 'label and value', '"${1:Label}" : ${2:10}'), kw('showData', 'show values')],
  mindmap: [
    kw('root', 'central topic', 'root((${1:Topic}))'),
    kw('Square', 'node shape', '[${1:Text}]'),
    kw('Rounded', 'node shape', '(${1:Text})'),
    kw('Cloud', 'node shape', ')${1:Text}('),
    kw('Bang', 'node shape', '))${1:Text}(('),
  ],
  timeline: [kw('title', 'chart title', 'title ${1:Title}'), kw('section', 'group of periods', 'section ${1:Name}'), kw('event', 'period : event', '${1:2026} : ${2:Event}')],
  journey: [kw('title', 'chart title', 'title ${1:Title}'), kw('section', 'stage', 'section ${1:Stage}'), kw('task', 'task: score 1-5: who', '${1:Task}: ${2:5}: ${3:Me}')],
  gitGraph: [
    kw('commit', 'add a commit'),
    kw('branch', 'new branch', 'branch ${1:name}'),
    kw('checkout', 'switch branch', 'checkout ${1:main}'),
    kw('merge', 'merge a branch', 'merge ${1:name}'),
    kw('cherry-pick', 'copy a commit', 'cherry-pick id: "${1:id}"'),
    kw('commit tag', 'tagged commit', 'commit tag: "${1:v1.0}"'),
  ],
  quadrantChart: [
    kw('title', 'chart title', 'title ${1:Title}'),
    kw('x-axis', 'horizontal axis', 'x-axis ${1:Low} --> ${2:High}'),
    kw('y-axis', 'vertical axis', 'y-axis ${1:Low} --> ${2:High}'),
    kw('quadrant-1', 'top right label', 'quadrant-1 ${1:Label}'),
    kw('quadrant-2', 'top left label', 'quadrant-2 ${1:Label}'),
    kw('quadrant-3', 'bottom left label', 'quadrant-3 ${1:Label}'),
    kw('quadrant-4', 'bottom right label', 'quadrant-4 ${1:Label}'),
    kw('point', 'item at x, y (0–1)', '${1:Item}: [${2:0.5}, ${3:0.5}]'),
  ],
};

// First word of a diagram -> its keyword list.
export function mermaidKind(firstLine) {
  const w = (firstLine.trim().split(/\s+/)[0] || '').toLowerCase();
  if (w === 'graph' || w === 'flowchart') return 'flowchart';
  if (w === 'statediagram' || w === 'statediagram-v2') return 'stateDiagram-v2';
  return Object.keys(MERMAID_KEYWORDS).find((k) => k.toLowerCase() === w) || null;
}

export const MERMAID_FIRST_WORDS = [
  'flowchart', 'graph', 'sequenceDiagram', 'classDiagram', 'stateDiagram-v2', 'stateDiagram', 'erDiagram', 'gantt', 'pie',
  'mindmap', 'timeline', 'journey', 'gitGraph', 'quadrantChart', 'xychart-beta', 'sankey-beta', 'block-beta', 'C4Context',
  'requirementDiagram', 'packet-beta', 'architecture-beta', 'kanban', 'radar-beta', 'treemap-beta',
];

export const FLOW_DIRECTIONS = [
  { label: 'TD', detail: 'top → down' },
  { label: 'LR', detail: 'left → right' },
  { label: 'BT', detail: 'bottom → top' },
  { label: 'RL', detail: 'right → left' },
];

// ---------- markdown helpers ----------

export const ALERT_TYPES = [
  { label: 'NOTE', detail: 'Useful information' },
  { label: 'TIP', detail: 'Helpful advice' },
  { label: 'IMPORTANT', detail: 'Key information' },
  { label: 'WARNING', detail: 'Needs attention' },
  { label: 'CAUTION', detail: 'Risk of a bad outcome' },
];

export const CODE_LANGUAGES = [
  'mermaid', 'js', 'ts', 'json', 'python', 'java', 'csharp', 'sql', 'bash', 'powershell', 'yaml', 'html', 'css', 'xml',
  'go', 'rust', 'php', 'ruby', 'kotlin', 'swift', 'c', 'cpp', 'diff', 'markdown', 'dockerfile', 'ini', 'text',
];

export const IMAGE_EXT = /\.(png|jpe?g|gif|svg|webp|bmp|ico|avif)$/i;
