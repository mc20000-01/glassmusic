/* HTML Elements workbench: author plain HTML <element> tags, render them with
   the dependency-light runtime, browse every supported type and copy examples. */
import { useEffect, useRef, useState } from 'https://esm.sh/preact@10.26.4/hooks';
import {
  html, Icon, Link, Button, PillButton, Card, PageHead, SectionTitle,
  CodeBlock, EmptyState, useIcons, refreshIcons, SPINNER_PATTERNS
} from './shared.js';
import { sanitizeNode, sanitizeFragment, escapeText } from '../element-sanitizer.js';

const el = (type, attrs, text) => {
  const pairs = Object.keys(attrs || {}).map(key => ' ' + key + '="' + escapeText(attrs[key]) + '"').join('');
  return '<element data="' + type + '"' + pairs + '>' + escapeText(text || '') + '</element>';
};

const PRESETS = [
  {
    label: 'Starter',
    markup: [
      '<div class="space-y-5 p-1">',
      '  <div class="flex flex-wrap items-center gap-3">',
      '    ' + el('button', { variant: 'primary', icon: 'arrow-right' }, 'Continue'),
      '    ' + el('pill', { active: 'true' }, 'List view'),
      '    ' + el('badge', {}, 'Implemented'),
      '  </div>',
      '  ' + el('card', { title: 'Drop-in surface', body: 'This entire card is one element tag with two attributes.' }, ''),
      '  ' + el('progress', { value: '74', label: 'Build progress', interactive: 'true' }, ''),
      '</div>'
    ].join('\n')
  },
  {
    label: 'Form kit',
    markup: [
      '<div class="grid gap-4 sm:grid-cols-2 p-1">',
      '  ' + el('input', { label: 'Display name', value: 'sand UI', placeholder: 'Enter a name' }, ''),
      '  ' + el('combobox', { label: 'Runtime', options: 'Preact,React,Vanilla JS,Vue' }, ''),
      '  ' + el('select', { label: 'Palette', options: 'Petal,Mint,Sky,Butter', value: 'Petal' }, ''),
      '  ' + el('textarea', { label: 'Short note', rows: '2' }, ''),
      '  ' + el('switch', { label: 'Auto sync', checked: 'true' }, ''),
      '  ' + el('checkbox', { label: 'Notify me', checked: 'true' }, ''),
      '</div>'
    ].join('\n')
  },
  {
    label: 'Feedback',
    markup: [
      '<div class="grid gap-4 sm:grid-cols-2 p-1">',
      '  ' + el('alert', { tone: 'success', title: 'Theme saved', body: 'The palette is active across every page.' }, ''),
      '  ' + el('alert', { tone: 'warning', title: 'Review needed', body: 'One token still uses a fallback color.' }, ''),
      '  ' + el('spinner', { pattern: 'comet', label: 'Syncing workspace' }, ''),
      '  ' + el('ring', { value: '68' }, ''),
      '  ' + el('skeleton', {}, ''),
      '  ' + el('notification-dot', { label: 'New activity' }, ''),
      '</div>'
    ].join('\n')
  },
  {
    label: 'Spinner lab',
    markup: [
      '<div class="grid gap-6 sm:grid-cols-2 xl:grid-cols-3 p-2">',
      ...SPINNER_PATTERNS.map((item, index) => '  ' + el('spinner', {
        pattern: item.value,
        size: 'lg',
        speed: index % 2 ? 'fast' : 'normal',
        reverse: index % 3 === 0 ? 'true' : 'false',
        color: ['#efbcd5', '#bcefd5', '#bcd5ef', '#efdfbc', '#d7aace', '#a27cc4', '#8661c1', '#c22887', '#efbcd5', '#bcefd5'][index]
      }, item.label)),
      '</div>'
    ].join('\n')
  },
  {
    label: 'Data grid',
    markup: [
      '<div class="grid gap-4 lg:grid-cols-2 p-1">',
      '  ' + el('stat', { label: 'Elements', value: '48', hint: 'Ready to drop in' }, ''),
      '  ' + el('stat', { label: 'Routes', value: '80+', hint: 'Smoke tested' }, ''),
      '  <div class="lg:col-span-2">' + el('table', { rows: 'Atlas|online|core,Nova|building|dev,Orbit|paused|ops' }, '') + '</div>',
      '  ' + el('list', { title: 'Mint Kit', body: 'Component review', meta: 'Now', initials: 'MK' }, ''),
      '  ' + el('file', { label: 'app.js', body: 'SPA entry point' }, ''),
      '</div>'
    ].join('\n')
  },
  {
    label: 'Overlays',
    markup: [
      '<div class="flex flex-wrap items-center gap-3 p-1">',
      '  ' + el('tooltip', { content: 'Opens on hover or focus.' }, 'Target'),
      '  ' + el('popover', { label: 'Menu', content: 'Anchored panel content.' }, ''),
      '  ' + el('dialog', { title: 'Dialog surface', body: 'Close with the button, backdrop or Escape.' }, 'Open dialog'),
      '  ' + el('toast', { message: 'Saved without leaving the page', accent: 'mint' }, 'Show toast'),
      '</div>'
    ].join('\n')
  },
  {
    label: 'Everything',
    markup: [
      '<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 p-1">',
      '  ' + el('button', { variant: 'primary' }, 'Button'),
      '  ' + el('pill', { active: 'true' }, 'Pill'),
      '  ' + el('switch', { label: 'Switch', checked: 'true' }, ''),
      '  ' + el('progress', { value: '64', label: 'Progress' }, ''),
      '  ' + el('avatar', { label: 'SU', presence: 'true' }, ''),
      '  ' + el('badge', {}, 'Badge'),
      '  ' + el('chip', {}, 'Chip'),
      '  ' + el('alert', { tone: 'info', title: 'Alert', body: 'A compact status message.' }, ''),
      '  ' + el('stat', { label: 'Stat', value: '12' }, ''),
      '  ' + el('tabs', { items: 'One,Two,Three' }, ''),
      '  ' + el('divider', {}, ''),
      '  ' + el('spinner', { label: 'Loading' }, ''),
      '  ' + el('ring', { value: '72' }, ''),
      '  ' + el('icon', { icon: 'sparkles' }, ''),
      '  ' + el('link', { href: '/demo/elements' }, 'Element library'),
      '  ' + el('code', { filename: 'example.js', code: 'const value = "sandUI";' }, ''),
      '  ' + el('empty', { title: 'No items', body: 'Nothing to show yet.' }, ''),
      '  ' + el('pagination', { page: '2', total: '4' }, ''),
      '</div>'
    ].join('\n')
  }
];

const CATALOG = [
  { name: 'Button', type: 'button', category: 'Actions', note: 'Primary, secondary, outline, ghost, danger or success action.', markup: el('button', { variant: 'primary', icon: 'arrow-right' }, 'Continue') },
  { name: 'Pill button', type: 'pill', category: 'Actions', note: 'Compact selected state with aria-pressed.', markup: el('pill', { active: 'true' }, 'List view') },
  { name: 'Tabs', type: 'tabs', category: 'Actions', note: 'Keyboard-accessible tab strip with a live panel.', markup: el('tabs', { items: 'Overview,Activity,Settings' }, '') },
  { name: 'Pagination', type: 'pagination', category: 'Actions', note: 'Previous and next controls with disabled end states.', markup: el('pagination', { page: '2', total: '4' }, '') },
  { name: 'Steps', type: 'steps', category: 'Actions', note: 'Ordered progress through a short workflow.', markup: el('steps', { current: '2' }, '') },
  { name: 'Rating', type: 'rating', category: 'Actions', note: 'Star selection with split steps and live accent feedback.', markup: el('rating', { value: '3.5', splits: '2', label: 'Rating' }, '') },
  { name: 'Toast trigger', type: 'toast', category: 'Actions', note: 'Non-blocking notice through the shared toast host.', markup: el('toast', { message: 'Saved without leaving the page' }, 'Show toast') },

  { name: 'Text input', type: 'input', category: 'Forms', note: 'Single-line field with label and placeholder.', markup: el('input', { label: 'Display name', value: 'sand UI' }, '') },
  { name: 'Textarea', type: 'textarea', category: 'Forms', note: 'Multi-line field with rows and maxlength.', markup: el('textarea', { label: 'Message', rows: '3' }, '') },
  { name: 'Select', type: 'select', category: 'Forms', note: 'Choice from a comma-separated option list.', markup: el('select', { label: 'Palette', options: 'Petal,Mint,Sky,Butter', value: 'Mint' }, '') },
  { name: 'Checkbox', type: 'checkbox', category: 'Forms', note: 'Independent boolean choice.', markup: el('checkbox', { label: 'Notify me', checked: 'true' }, '') },
  { name: 'Switch', type: 'switch', category: 'Forms', note: 'Role=switch toggle with a live status caption.', markup: el('switch', { label: 'Auto sync', checked: 'true' }, '') },
  { name: 'Range', type: 'range', category: 'Forms', note: 'Continuous value control.', markup: el('range', { label: 'Volume', value: '60' }, '') },
  { name: 'Combobox', type: 'combobox', category: 'Forms', note: 'Filterable option list exposed as role=combobox.', markup: el('combobox', { label: 'Runtime', options: 'Preact,React,Vanilla JS,Vue' }, '') },
  { name: 'Color picker', type: 'color-picker', category: 'Forms', note: 'Hex field and native color input kept in sync.', markup: el('color-picker', { value: '#efbcd5' }, '') },
  { name: 'Date picker', type: 'date-picker', category: 'Forms', note: 'Themed native date field.', markup: el('date-picker', { label: 'Due date' }, '') },

  { name: 'Progress', type: 'progress', category: 'Feedback', note: 'Determinate bar with optional interactive slider.', markup: el('progress', { value: '72', label: 'Completion', interactive: 'true' }, '') },
  { name: 'Alert', type: 'alert', category: 'Feedback', note: 'Success, warning, error or info status banner.', markup: el('alert', { tone: 'success', title: 'Theme saved', body: 'The palette is now active.' }, '') },
  { name: 'Badge', type: 'badge', category: 'Feedback', note: 'Small accent label for status and counts.', markup: el('badge', {}, 'Implemented') },
  { name: 'Chip', type: 'chip', category: 'Feedback', note: 'Removable label with a toast on removal.', markup: el('chip', {}, 'Petal') },
  { name: 'Skeleton', type: 'skeleton', category: 'Feedback', note: 'Loading placeholder with matching radii.', markup: el('skeleton', {}, '') },
  { name: 'Spinner', type: 'spinner', category: 'Feedback', note: 'Ten selectable motion patterns with size, speed, direction and accent control.', markup: el('spinner', { pattern: 'spiral', size: 'lg', speed: 'fast', label: 'Loading' }, '') },
  { name: 'Progress ring', type: 'ring', category: 'Feedback', note: 'Circular metric driven by a single value.', markup: el('ring', { value: '68' }, '') },
  { name: 'Empty state', type: 'empty', category: 'Feedback', note: 'No-content placeholder with icon and action space.', markup: el('empty', { title: 'No items', body: 'Nothing to show yet.' }, '') },
  { name: 'Notification dot', type: 'notification-dot', category: 'Feedback', note: 'Unread indicator for feeds and menus.', markup: el('notification-dot', { label: 'New activity' }, '') },

  { name: 'Card', type: 'card', category: 'Data', note: 'Bordered surface with icon, title and body.', markup: el('card', { title: 'Reusable surface', body: 'Every card shares the same radius and spacing.', icon: 'layers' }, '') },
  { name: 'Stat tile', type: 'stat', category: 'Data', note: 'Compact metric with optional hint.', markup: el('stat', { label: 'Elements', value: '48', hint: 'Ready to drop in' }, '') },
  { name: 'Avatar', type: 'avatar', category: 'Data', note: 'Identity marker with optional presence dot.', markup: el('avatar', { label: 'SU', presence: 'true' }, '') },
  { name: 'Data table', type: 'table', category: 'Data', note: 'Rows written as name|status|owner, comma-separated.', markup: el('table', { rows: 'Atlas|online|core,Nova|building|dev' }, '') },
  { name: 'List row', type: 'list', category: 'Data', note: 'Compact record for dense feeds.', markup: el('list', { title: 'Mint Kit', body: 'Component review', meta: 'Now', initials: 'MK' }, '') },
  { name: 'File tile', type: 'file', category: 'Data', note: 'File name with icon and source label.', markup: el('file', { label: 'app.js', body: 'SPA entry point' }, '') },
  { name: 'Swatch', type: 'swatch', category: 'Data', note: 'Theme token preview.', markup: el('swatch', {}, '--theme-primary') },
  { name: 'Timeline', type: 'timeline', category: 'Data', note: 'Ordered events with status dots.', markup: el('timeline', { items: 'Submitted,Under review,Implemented' }, '') },
  { name: 'Media tile', type: 'media', category: 'Data', note: 'Gradient image placeholder for media grids.', markup: el('media', {}, '') },

  { name: 'Divider', type: 'divider', category: 'Layout', note: 'Horizontal separator between groups.', markup: el('divider', {}, '') },
  { name: 'Icon', type: 'icon', category: 'Layout', note: 'Lucide glyph inside the shared icon surface.', markup: el('icon', { icon: 'sparkles' }, '') },
  { name: 'Code block', type: 'code', category: 'Layout', note: 'Copyable source text with action row.', markup: el('code', { filename: 'example.js', code: 'const value = "sandUI";' }, '') },
  { name: 'Split panels', type: 'split-panels', category: 'Layout', note: 'Draggable divider with arrow-key resizing.', markup: el('split-panels', { start: 'Workspace', end: 'Preview' }, '') },
  { name: 'Accordion', type: 'accordion', category: 'Layout', note: 'Expandable detail panel.', markup: el('accordion', { label: 'Details', body: 'Accordion body content.' }, '') },

  { name: 'Link', type: 'link', category: 'Navigation', note: 'Styled anchor that keeps the OLED palette.', markup: el('link', { href: '/demo/elements' }, 'Element library') },
  { name: 'Breadcrumb', type: 'breadcrumb', category: 'Navigation', note: 'Hierarchy path with a current-page marker.', markup: el('breadcrumb', { items: 'Overview/Element Index' }, '') },
  { name: 'Command palette', type: 'command-palette', category: 'Navigation', note: 'Filterable command list for keyboard-first actions.', markup: el('command-palette', { items: 'Open overview,Open toolkit,Switch theme' }, '') },
  { name: 'Tree view', type: 'tree-view', category: 'Navigation', note: 'File tree with keyboard-focusable rows.', markup: el('tree-view', { items: 'assets,components,shared.js,ui-kit.js' }, '') },
  { name: 'Keyboard keys', type: 'kbd', category: 'Navigation', note: 'Shortcut labels for documented hotkeys.', markup: el('kbd', { keys: 'Ctrl,K' }, '') },

  { name: 'Tooltip', type: 'tooltip', category: 'Overlays', note: 'Hover and focus hint attached to a target.', markup: el('tooltip', { content: 'Opens on hover or focus.' }, 'Target') },
  { name: 'Popover', type: 'popover', category: 'Overlays', note: 'Small anchored panel toggled in local state.', markup: el('popover', { label: 'Menu', content: 'Anchored panel content.' }, '') },
  { name: 'Dialog', type: 'dialog', category: 'Overlays', note: 'Modal surface with backdrop close and focus.', markup: el('dialog', { title: 'Dialog surface', body: 'A reusable modal surface.' }, 'Open dialog') },
  { name: 'Search field', type: 'search-field', category: 'Overlays', note: 'Search input with a clear control.', markup: el('search-field', { placeholder: 'Search elements' }, '') },
  { name: 'File uploader', type: 'file-uploader', category: 'Overlays', note: 'Click, keyboard and drag-drop file selection.', markup: el('file-uploader', { label: 'Drop files here' }, '') }
];

const ALIASES = [
  ['primary-button / action', 'button'],
  ['pill-button', 'pill'],
  ['toggle', 'switch'],
  ['text-input', 'input'],
  ['status-badge', 'badge'],
  ['stat-tile', 'stat'],
  ['progress-ring', 'ring'],
  ['code-block', 'code'],
  ['empty-state', 'empty'],
  ['search-field', 'search'],
  ['data-table', 'table'],
  ['file-uploader', 'upload'],
  ['color-picker', 'color'],
  ['split-panels', 'split'],
  ['command-palette', 'command'],
  ['date-picker', 'date'],
  ['tree-view', 'tree'],
  ['file-tile', 'file'],
  ['list-row', 'list'],
  ['kbd', 'keyboard']
];

const SETUP_CODE = [
  '<!-- 1. Add the shared styles and runtime once. -->',
  '<link rel="stylesheet" href="/assets/styles.css">',
  '<script src="/assets/core.js"></script>',
  '<script src="/assets/element-runtime.js"></script>',
  '',
  '<!-- 2. Define elements inline with data="type". -->',
  '<element data="button" variant="primary" icon="arrow-right">Continue</element>',
  '<element data="card" title="Drop-in surface" body="No framework needed."></element>',
  '<element data="progress" value="72" label="Completion" interactive="true"></element>',
  '<element data="spinner" pattern="comet" size="lg" speed="fast" label="Syncing"></element>',
  '',
  '<!-- Also supported: <sand-button>Continue</sand-button> and',
  '     <div data-sand-element="switch" label="Auto sync"></div> -->',
  '',
  '<!-- 3. For content added later, upgrade it after insertion. -->',
  '<script>window.SandElements.upgrade(document.getElementById("feed"));</script>'
].join('\n');

const DOM_API = {
  createElement: tag => document.createElement(tag),
  createTextNode: text => document.createTextNode(text),
  createDocumentFragment: () => document.createDocumentFragment()
};

function renderMarkup(container, source) {
  if (!container) return;
  container.replaceChildren();
  const parsed = new DOMParser().parseFromString(String(source || ''), 'text/html');
  const fragment = sanitizeFragment(parsed.body.childNodes, DOM_API);
  container.appendChild(fragment);
  if (window.SandElements && typeof window.SandElements.upgrade === 'function') {
    window.SandElements.upgrade(container);
  }
  refreshIcons();
}

let runtimeLoad = null;
function loadRuntime(done) {
  if (window.SandElements) {
    done();
    return;
  }
  if (!runtimeLoad) {
    runtimeLoad = new Promise((resolve, reject) => {
      let script = document.getElementById('sand-element-runtime-loader');
      if (script && script.dataset.sanduiFailed === '1') {
        script.remove();
        script = null;
      }
      if (!script) {
        script = document.createElement('script');
        script.id = 'sand-element-runtime-loader';
        script.src = '/assets/element-runtime.js';
        document.head.appendChild(script);
      }
      script.addEventListener('load', () => {
        if (window.SandElements) resolve();
        else {
          script.dataset.sanduiFailed = '1';
          reject(new Error('Runtime loaded without SandElements'));
        }
      }, { once: true });
      script.addEventListener('error', () => {
        script.dataset.sanduiFailed = '1';
        reject(new Error('Runtime script failed to load'));
      }, { once: true });
    });
  }
  runtimeLoad.then(done, err => {
    runtimeLoad = null;
    toast('Element runtime could not be loaded: ' + err.message, 'magenta');
  });
}

function toast(message, accent) {
  if (window.showToast) window.showToast(message, accent || 'mint');
}

export function WebElementsPage() {
  const [tab, setTab] = useState('Playground');
  const [markup, setMarkup] = useState(PRESETS[0].markup);
  const [preset, setPreset] = useState('Starter');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const previewRef = useRef(null);

  useIcons([tab, query, category, preset]);

  useEffect(() => {
    let active = true;
    loadRuntime(() => {
      if (active && tab === 'Playground') renderMarkup(previewRef.current, markup);
    });
    return () => { active = false; };
  }, [markup, tab]);

  useEffect(() => {
    if (tab !== 'Catalog') return;
    if (window.SandElements) window.SandElements.upgrade(document);
    refreshIcons();
  }, [tab, query, category]);

  const categories = ['All'].concat(Array.from(new Set(CATALOG.map(item => item.category))));
  const needle = query.trim().toLowerCase();
  const visible = CATALOG.filter(item => {
    const matches = category === 'All' || item.category === category;
    const haystack = [item.name, item.type, item.note, item.category].join(' ').toLowerCase();
    return matches && (!needle || haystack.indexOf(needle) >= 0);
  });

  const applyPreset = item => {
    setPreset(item.label);
    setMarkup(item.markup);
    toast('Loaded ' + item.label + ' markup', 'sky');
  };

  const copy = (value, label) => {
    const ok = window.safeCopy ? window.safeCopy(value) : false;
    toast(ok ? 'Copied ' + (label || 'markup') : 'Copy failed. Select the text manually.', ok ? 'mint' : 'magenta');
  };

  return html`
    <div class="spa-page space-y-7">
      <${PageHead}
        eyebrow="Plain HTML toolkit"
        title="HTML Elements"
        description="Define interface pieces directly in HTML with <element data=\"button\">text</element>. Add one script, and the shared runtime turns tags into styled, accessible, interactive sandUI components."
        icon="code-xml"
        breadcrumb=${[{ label: 'Overview', to: '/' }, { label: 'Build', to: '/demo/components' }, { label: 'HTML Elements' }]}
      />

      <div class="flex flex-wrap gap-2" role="group" aria-label="HTML Elements sections">
        ${['Playground', 'Catalog', 'Usage'].map(item => html`<${PillButton} key=${item} active=${tab === item} onClick=${() => setTab(item)}>${item}</${PillButton}>`)}
      </div>

      ${tab === 'Playground' ? html`
        <div class="sand-element-workbench">
          <${Card} class="sand-element-editor space-y-4 p-5">
            <${SectionTitle} title="Markup editor" hint="Edit the HTML. The preview re-renders after each change." icon="square-pen" />
            <div class="flex flex-wrap gap-2" role="group" aria-label="Markup presets">
              ${PRESETS.map(item => html`<${PillButton} key=${item.label} active=${preset === item.label} onClick=${() => applyPreset(item)}>${item.label}</${PillButton}>`)}
            </div>
            <label class="block space-y-2">
              <span class="sand-field-label">HTML source</span>
              <textarea
                class="sand-element-textarea"
                spellcheck="false"
                value=${markup}
                onInput=${event => { setMarkup(event.currentTarget.value); setPreset('Custom'); }}
                aria-label="Element markup source"
              ></textarea>
            </label>
            <div class="flex flex-wrap items-center justify-between gap-3">
              <span class="text-[11px] text-sand-muted">${markup.length} characters · untrusted tags are removed before render</span>
              <div class="flex flex-wrap gap-2">
                <${Button} size="sm" onClick=${() => { setMarkup(PRESETS[0].markup); setPreset('Starter'); }}>Reset</${Button}>
                <${Button} size="sm" onClick=${() => copy(markup, 'HTML markup')}><${Icon} name="copy" class="w-3.5 h-3.5" />Copy HTML</${Button}>
              </div>
            </div>
          </${Card}>

          <${Card} class="sand-element-preview-card space-y-4 p-5">
            <${SectionTitle} title="Live preview" hint="Real runtime output, not a static screenshot." icon="eye" />
            <div class="sand-element-preview-stage">
              <div ref=${previewRef} class="sand-element-preview-content"></div>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-3 text-[11px] text-sand-secondary">
              <span>Runtime: <code class="font-mono text-white">${window.SandElements ? window.SandElements.types.length + ' types' : 'loading...'}</code></span>
              <span>Keyboard, pointer and theme states are active.</span>
            </div>
          </${Card}>
        </div>

        <${CodeBlock} code=${markup} filename="elements.html" language="html" />
      ` : null}

      ${tab === 'Catalog' ? html`
        <${Card} class="space-y-4 p-4 sm:p-5">
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <label class="relative block w-full lg:max-w-sm">
              <${Icon} name="search" class="w-4 h-4 absolute left-3 top-3 text-sand-muted" />
              <input value=${query} onInput=${event => setQuery(event.currentTarget.value)} placeholder="Search element types..." class="sand-input pl-9" aria-label="Search HTML element types" />
            </label>
            <div class="flex flex-wrap gap-2" role="group" aria-label="Element categories">
              ${categories.map(item => html`<${PillButton} key=${item} active=${category === item} onClick=${() => setCategory(item)}>${item}</${PillButton}>`)}
            </div>
          </div>
          <p class="text-[11px] text-sand-secondary"><span class="font-mono text-white">${visible.length}</span> of ${CATALOG.length} canonical types. Aliases are listed in the Usage section.</p>
        </${Card}>

        ${visible.length === 0 ? html`<${Card}><${EmptyState} title="No elements found" description="Try a different name or category." icon="search-x" /></${Card}>` : null}

        <div class="sand-element-catalog">
          ${visible.map(item => html`
            <${Card} key=${item.type} class="sand-element-catalog-card space-y-3 p-4">
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0 space-y-1">
                  <div class="flex items-center gap-2"><${Icon} name="code-xml" class="w-3.5 h-3.5 theme-text-primary" /><span class="text-xs font-bold text-white">${item.name}</span></div>
                  <p class="text-[11px] text-sand-secondary leading-relaxed">${item.note}</p>
                </div>
                <span class="text-[9.5px] uppercase tracking-wide font-mono text-sand-muted flex-shrink-0">${item.category}</span>
              </div>
              <div class="sand-element-catalog-preview" dangerouslySetInnerHTML=${{ __html: item.markup }}></div>
              <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-sand-border/70">
                <code class="text-[10px] font-mono text-sand-muted">&lt;element data="${item.type}"&gt;</code>
                <div class="flex gap-2">
                  <button type="button" class="sand-code-action" onClick=${() => { setMarkup(item.markup); setPreset('Custom'); setTab('Playground'); toast('Loaded ' + item.name, 'sky'); }}>Open</button>
                  <button type="button" class="sand-code-action" onClick=${() => copy(item.markup, item.name + ' markup')}><${Icon} name="copy" class="w-3 h-3" />Copy</button>
                </div>
              </div>
            </${Card}>
          `)}
        </div>
      ` : null}

      ${tab === 'Usage' ? html`
        <${Card} class="space-y-4 p-5">
          <${SectionTitle} title="Add the runtime once" hint="Works on any static or legacy HTML page." icon="book-open" />
          <${CodeBlock} code=${SETUP_CODE} filename="element-page.html" language="html" download=${true} />
        </${Card}>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <${Card} class="space-y-3 p-5">
            <${SectionTitle} title="Three equivalent forms" hint="Use whichever fits your markup style." icon="braces" />
            <div class="space-y-3 text-xs text-sand-secondary">
              <div class="p-3 rounded-xl bg-black border border-sand-border"><code class="font-mono text-white">&lt;element data="button"&gt;Continue&lt;/element&gt;</code></div>
              <div class="p-3 rounded-xl bg-black border border-sand-border"><code class="font-mono text-white">&lt;sand-button&gt;Continue&lt;/sand-button&gt;</code></div>
              <div class="p-3 rounded-xl bg-black border border-sand-border"><code class="font-mono text-white">&lt;div data-sand-element="button"&gt;Continue&lt;/div&gt;</code></div>
            </div>
          </${Card}>

          <${Card} class="space-y-3 p-5">
            <${SectionTitle} title="Runtime API" hint="Small surface for dynamic content." icon="terminal" />
            <div class="space-y-2 text-xs text-sand-secondary">
              <div><code class="font-mono text-white">SandElements.upgrade(root)</code> — upgrade new markup in a container.</div>
              <div><code class="font-mono text-white">SandElements.render(node)</code> — upgrade one element.</div>
              <div><code class="font-mono text-white">SandElements.types</code> — sorted list of registered type names.</div>
              <div><code class="font-mono text-white">SandElements.toast(message)</code> — shared non-blocking notice.</div>
            </div>
          </${Card}>
        </div>

        <${Card} class="space-y-4 p-5">
          <${SectionTitle} title="Spinner patterns" hint="Pick a motion style and tune it without writing CSS." icon="loader-circle" />
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div class="flex flex-wrap gap-2">
              ${SPINNER_PATTERNS.map(item => html`<span key=${item.value} class="sand-chip">${item.value}</span>`)}
            </div>
            <${CodeBlock}
              code=${[
                '<element data="spinner" pattern="orbit" size="lg" speed="fast"></element>',
                '<element data="spinner" pattern="spiral" size="xl" reverse="true"></element>',
                '<element data="button" loading="true" spinner-pattern="comet">Working</element>',
                '',
                '// window.SandElements.spinner({ pattern: "grid", size: 40 })'
              ].join('\n')}
              filename="spinner-patterns.html"
              language="html"
            />
          </div>
          <p class="text-[11px] text-sand-secondary">Patterns: ${SPINNER_PATTERNS.map(item => item.label).join(', ')}. Size accepts xs/sm/md/lg/xl or a pixel number; speed accepts slow/normal/fast or seconds.</p>
        </${Card}>

        <${Card} class="space-y-4 p-5">
          <${SectionTitle} title="Supported aliases" hint="Every alias resolves to the same renderer and styles." icon="shuffle" />
          <div class="sand-alias-grid">
            ${ALIASES.map(pair => html`<div key=${pair[0]} class="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-black border border-sand-border text-[11px]"><code class="font-mono text-white">${pair[0]}</code><span class="text-sand-muted">&rarr;</span><code class="font-mono theme-text-primary">${pair[1]}</code></div>`)}
          </div>
        </${Card}>

        <${Card} class="space-y-3 p-5">
          <${SectionTitle} title="Related pages" icon="arrow-up-right" />
          <div class="flex flex-wrap gap-4 text-xs">
            <${Link} to="/demo/studio">Component Studio &rarr;</${Link}>
            <${Link} to="/demo/everything">Every Element gallery &rarr;</${Link}>
            <${Link} to="/demo/toolkit">Developer Toolkit &rarr;</${Link}>
            <${Link} to="/demo/components">Preact component reference &rarr;</${Link}>
          </div>
        </${Card}>
      ` : null}
    </div>
  `;
}
