/* Full component demo for the Preact SPA. */
import { useState } from 'https://esm.sh/preact@10.26.4/hooks';
import { html, Icon, Card, Button, PillButton, Switch, Progress, StatusBadge, CodeBlock, Link, PageHead, SectionTitle, EmptyState, useIcons } from './shared.js';

const BLUEPRINT = [
  'function ExampleCard({ title, children }) {',
  '  return html`',
  '    <div class="sand-card p-5 space-y-3 filterable-item">',
  '      <div class="text-sm font-semibold text-white">${title}</div>',
  '      ${children}',
  '    </div>',
  '  `;',
  '}'
].join('\n');

const TABLE_ROWS = [
  { node: 'originOS-01', region: 'Local', status: 'implemented', latency: '11.4ms' },
  { node: 'originOS-02', region: 'Edge', status: 'demo', latency: '18.2ms' },
  { node: 'originOS-03', region: 'Remote', status: 'submitted', latency: '34.8ms' },
  { node: 'originOS-04', region: 'Edge', status: 'implemented', latency: '9.6ms' }
];

function DemoCard({ title, tag, children }) {
  return html`
    <${Card} class="space-y-4">
      <div class="flex items-center justify-between gap-3">
        <span class="text-xs font-semibold text-white flex items-center gap-2"><${Icon} name="component" class="w-4 h-4 theme-text-primary" />${title}</span>
        <span class="text-[10px] font-mono text-sand-muted">${tag}</span>
      </div>
      ${children}
    <//>
  `;
}

function Section({ id, title, hint, icon, children }) {
  return html`
    <section id=${id} class="ui-section space-y-5 scroll-mt-24">
      <${SectionTitle} title=${title} hint=${hint} icon=${icon} />
      ${children}
    </section>
  `;
}

export function ComponentsPage() {
  const [query, setQuery] = useState('');
  const [segment, setSegment] = useState('metrics');
  const [switchOn, setSwitchOn] = useState(true);
  const [rangeValue, setRangeValue] = useState(8);
  const [tab, setTab] = useState('overview');
  const [step, setStep] = useState(2);
  const [page, setPage] = useState(1);
  const [tableQuery, setTableQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [skeleton, setSkeleton] = useState(false);
  const [selected, setSelected] = useState('mesh');

  useIcons([query, segment, tab, modalOpen, dropdownOpen, skeleton]);

  const visible = title => title.toLowerCase().includes(query.toLowerCase());
  const demo = (key, title, tag, content) => visible(title) ? html`<${DemoCard} key=${key} title=${title} tag=${tag}>${content}<//>` : null;
  const rows = TABLE_ROWS.filter(row => (row.node + row.region + row.status).toLowerCase().includes(tableQuery.toLowerCase()));
  const toast = (message, accent) => window.showToast && window.showToast(message, accent);

  return html`
    <div class="spa-page space-y-12">
      <${PageHead} eyebrow="Full demo" title="Component Library" description="Every sandUI building block in one Preact page: buttons, inputs, data, feedback, navigation, cards and overlays. Search narrows the grid instantly." icon="blocks" />

      <section class="ui-section space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex flex-wrap gap-2 text-[11px] text-sand-muted">
            ${['buttons', 'inputs', 'data', 'feedback', 'navigation', 'cards', 'overlays'].map(id => html`<a key=${id} href=${'#' + id} class="px-2.5 py-1 rounded-lg bg-sand-surface border border-sand-border hover:text-white transition">${id}</a>`)}
          </div>
          <input value=${query} onInput=${event => setQuery(event.currentTarget.value)} placeholder="Filter components..." aria-label="Filter components" class="w-full sm:w-64 bg-black border border-sand-border rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover transition" />
        </div>
      </section>

      <${Section} id="buttons" title="Buttons & controls" hint="Primary, ghost, icon, loading, disabled and grouped controls." icon="mouse-pointer-click">
        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          ${demo('button-basic', 'Button variants', 'actions', html`
            <div class="flex flex-wrap gap-2">
              <${Button} accent=${true} onClick=${() => toast('Primary action triggered', 'petal')}>Primary</${Button}>
              <${Button} onClick=${() => toast('Secondary action triggered', 'lavender')}>Secondary</${Button}>
              <${Button} class="border border-dashed" onClick=${() => toast('Ghost action triggered', 'sky')}>Ghost</${Button}>
              <button disabled class="px-3.5 py-2 rounded-xl text-xs font-semibold bg-sand-surface border border-sand-border text-sand-muted cursor-not-allowed">Disabled</button>
            </div>
          `)}
          ${demo('button-icon', 'Icon buttons', 'icons', html`
            <div class="flex flex-wrap gap-2">
              ${['plus', 'pencil', 'trash-2', 'download', 'settings-2'].map(icon => html`
                <button key=${icon} onClick=${() => toast(icon + ' pressed', 'mint')} aria-label=${icon + ' icon button'} class="w-9 h-9 rounded-xl bg-black border border-sand-border hover:border-sand-borderHover flex items-center justify-center text-sand-secondary hover:text-white transition cursor-pointer"><${Icon} name=${icon} class="w-4 h-4" /></button>
              `)}
            </div>
          `)}
          ${demo('button-segment', 'Segmented control', 'tabs', html`
            <div class="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black border border-sand-border">
              ${['metrics', 'logs', 'env'].map(key => html`<${PillButton} key=${key} active=${segment === key} onClick=${() => { setSegment(key); toast('View: ' + key, 'sky'); }}>${key}<//>`)}
            </div>
            <div class="p-3 rounded-xl bg-black border border-sand-border font-mono text-[11px] text-sand-secondary">${segment === 'metrics' ? 'latency: 11.4ms / p99: 1.2ms' : segment === 'logs' ? '[14:40:02] mesh sync complete' : 'SAND_UI_RADIUS=12px'}</div>
          `)}
          ${demo('button-pill', 'Pill group', 'chips', html`
            <div class="flex flex-wrap gap-2">
              ${['All', 'Online', 'Offline', 'Edge'].map((label, index) => html`<button key=${label} onClick=${() => toast(label + ' filter selected', 'petal')} class=${'px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ' + (index === 0 ? 'theme-bg-primary border-transparent text-white' : 'bg-sand-pill border border-sand-border text-sand-secondary hover:text-white')}>${label}</button>`)}
            </div>
          `)}
          ${demo('button-state', 'Loading state', 'feedback', html`
            <button class="px-4 py-2 rounded-xl theme-bg-primary text-xs font-semibold text-white flex items-center gap-2 cursor-pointer" onClick=${() => toast('Sync finished', 'mint')}>
              <span class="w-3.5 h-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin"></span><span>Syncing</span>
            </button>
          `)}
          ${demo('button-switch', 'Switch control', 'toggle', html`
            <div class="flex items-center justify-between">
              <span class="text-xs text-sand-secondary">Mesh auto-sync</span>
              <${Switch} checked=${switchOn} label="Mesh auto-sync" onChange=${value => { setSwitchOn(value); toast('Auto-sync ' + (value ? 'enabled' : 'disabled'), value ? 'mint' : 'lavender'); }} />
            </div>
          `)}
        </div>
      </${Section}>

      <${Section} id="inputs" title="Inputs & forms" hint="Text, search, select, textarea, checkbox, radio, range and switch." icon="text-cursor-input">
        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          ${demo('input-text', 'Text fields', 'forms', html`
            <div class="space-y-3">
              <label class="block space-y-1.5"><span class="text-[11px] text-sand-muted">Display name</span><input placeholder="sandUser" class="w-full bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover transition" /></label>
              <label class="block space-y-1.5"><span class="text-[11px] text-sand-muted">Search nodes</span><div class="relative"><${Icon} name="search" class="w-4 h-4 absolute left-3 top-3 text-sand-muted" /><input placeholder="originOS..." class="w-full bg-black border border-sand-border rounded-xl pl-9 pr-3 py-2.5 text-sm text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover transition" /></div></label>
            </div>
          `)}
          ${demo('input-select', 'Select and textarea', 'forms', html`
            <div class="space-y-3">
              <label class="block space-y-1.5"><span class="text-[11px] text-sand-muted">Region</span><select class="w-full bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sand-borderHover transition"><option>Local</option><option>Edge</option><option>Remote</option></select></label>
              <label class="block space-y-1.5"><span class="text-[11px] text-sand-muted">Notes</span><textarea rows="2" placeholder="Short description..." class="w-full bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover transition resize-none"></textarea></label>
            </div>
          `)}
          ${demo('input-choice', 'Checkbox and radio', 'choice', html`
            <div class="space-y-3">
              <label class="flex items-center gap-2.5 text-xs text-sand-secondary cursor-pointer"><input type="checkbox" checked class="w-4 h-4 accent-[#efbcd5]" /> Enable telemetry</label>
              <div class="space-y-2">
                ${['mesh', 'standalone', 'relay'].map(key => html`<label key=${key} class="flex items-center gap-2.5 text-xs text-sand-secondary cursor-pointer"><input type="radio" name="mode" checked=${selected === key} onChange=${() => setSelected(key)} class="w-4 h-4 accent-[#efbcd5]" /> ${key}</label>`)}
              </div>
            </div>
          `)}
          ${demo('input-range', 'Range slider', 'value', html`
            <div class="space-y-3">
              <div class="flex justify-between text-xs"><span class="text-sand-secondary">Worker threads</span><span class="font-mono text-white">${rangeValue} cores</span></div>
              <input type="range" min="1" max="32" value=${rangeValue} onInput=${event => setRangeValue(Number(event.currentTarget.value))} aria-label="Slider value" class="w-full accent-[#efbcd5] cursor-pointer" />
              <${Progress} value=${Math.round(rangeValue / 32 * 100)} label="Capacity" />
            </div>
          `)}
          ${demo('input-submit', 'Form actions', 'actions', html`
            <div class="flex flex-wrap gap-2">
              <${Button} accent=${true} onClick=${() => toast('Form submitted', 'mint')}>Save form</${Button}>
              <${Button} onClick=${() => toast('Form reset', 'sky')}>Reset</${Button}>
            </div>
          `)}
          ${demo('input-file', 'File input', 'upload', html`
            <label class="block p-4 rounded-xl bg-black border border-dashed border-sand-border hover:border-sand-borderHover text-center cursor-pointer transition">
              <${Icon} name="upload-cloud" class="w-5 h-5 mx-auto mb-2 theme-text-primary" />
              <span class="block text-xs font-semibold text-white">Drop files here</span>
              <span class="block text-[11px] text-sand-muted">or click to browse</span>
              <input type="file" class="hidden" />
            </label>
          `)}
        </div>
      </${Section}>

      <${Section} id="data" title="Data display" hint="Tables, badges, stat tiles, progress and avatar stacks." icon="table-2">
        <div class="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4">
          ${visible('Data table') ? html`
            <${Card} class="space-y-4">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="text-xs font-semibold text-white">Data table</div>
                <input value=${tableQuery} onInput=${event => setTableQuery(event.currentTarget.value)} placeholder="Filter rows..." aria-label="Filter table rows" class="w-full sm:w-48 bg-black border border-sand-border rounded-lg px-3 py-2 text-xs text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover transition" />
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs">
                  <thead class="text-[10px] uppercase tracking-wide text-sand-muted"><tr><th class="py-2">Node</th><th>Region</th><th>Status</th><th>Latency</th></tr></thead>
                  <tbody>
                    ${rows.map(row => html`<tr key=${row.node} class="border-t border-sand-border"><td class="py-2.5 font-mono text-white">${row.node}</td><td class="text-sand-secondary">${row.region}</td><td><${StatusBadge} status=${row.status} /></td><td class="font-mono text-sand-secondary">${row.latency}</td></tr>`)}
                  </tbody>
                </table>
                ${rows.length === 0 ? html`<div class="py-4 text-center text-[11px] text-sand-muted">No rows match the filter.</div>` : null}
              </div>
            <//>
          ` : null}

          <div class="space-y-4">
            ${visible('Badges') ? html`
              <${DemoCard} title="Badges" tag="status">
                <div class="flex flex-wrap gap-2"><${StatusBadge} status="submitted" /><${StatusBadge} status="demo" /><${StatusBadge} status="implemented" /></div>
              <//>
            ` : null}
            ${visible('Progress') ? html`
              <${DemoCard} title="Progress" tag="meters">
                <div class="space-y-3"><${Progress} value=${72} label="NVMe pool" /><${Progress} value=${44} label="Bandwidth" color="bg-[#bcefd5]" /></div>
              <//>
            ` : null}
            ${visible('Avatar stack') ? html`
              <${DemoCard} title="Avatar stack" tag="people">
                <div class="flex -space-x-2">
                  ${[
                    { src: 'https://picsum.photos/200?random=501', alt: 'Team member 1 avatar' },
                    { src: 'https://picsum.photos/200?random=502', alt: 'Team member 2 avatar' },
                    { src: 'https://picsum.photos/200?random=503', alt: 'Team member 3 avatar' },
                    { src: 'https://picsum.photos/200?random=504', alt: 'Team member 4 avatar' },
                    { src: 'https://picsum.photos/200?random=505', alt: 'Team member 5 avatar' }
                  ].map(avatar => html`<img key=${avatar.src} src=${avatar.src} alt=${avatar.alt} loading="lazy" width="36" height="36" class="w-9 h-9 rounded-full border-2 border-black object-cover" />`)}
                </div>
              <//>
            ` : null}
          </div>
        </div>
      </${Section}>

      <${Section} id="feedback" title="Feedback states" hint="Alerts, toasts, skeletons and empty states." icon="bell-ring">
        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          ${demo('alert-info', 'Info alert', 'callout', html`
            <div class="p-3.5 rounded-xl bg-black border border-sand-border flex items-start gap-3">
              <div class="sand-icon-box sky w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"><${Icon} name="info" class="w-4 h-4" /></div>
              <div><div class="text-xs font-semibold text-white">Mesh sync complete</div><p class="text-[11px] text-sand-secondary">6 nodes verified, no warnings.</p></div>
            </div>
          `)}
          ${demo('toast-trigger', 'Toast trigger', 'notify', html`
            <div class="flex flex-wrap gap-2">
              ${['petal', 'mint', 'sky', 'magenta'].map(accent => html`<${Button} key=${accent} onClick=${() => toast(accent + ' toast fired', accent)}>${accent}<//>`)}
            </div>
          `)}
          ${demo('skeleton', 'Skeleton loader', 'loading', html`
            <div class="space-y-3">
              <${Switch} checked=${skeleton} label="Toggle skeleton" onChange=${setSkeleton} />
              ${skeleton ? html`<div class="space-y-2"><div class="h-3 rounded bg-sand-surface animate-pulse"></div><div class="h-3 w-4/5 rounded bg-sand-surface animate-pulse"></div><div class="h-3 w-2/3 rounded bg-sand-surface animate-pulse"></div></div>` : html`<p class="text-xs text-sand-secondary">Content loaded. Toggle the switch to simulate loading.</p>`}
            </div>
          `)}
          ${demo('empty-state', 'Empty state', 'empty', html`<${EmptyState} title="Nothing here yet" description="This block appears when a list has no items." />`)}
        </div>
      </${Section}>

      <${Section} id="navigation" title="Navigation" hint="Breadcrumbs, tabs, steppers and pagination." icon="git-branch">
        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          ${demo('nav-breadcrumb', 'Breadcrumb', 'path', html`
            <div class="flex flex-wrap items-center gap-2 text-[11px] text-sand-muted"><${Link} to="/">Overview</${Link}><span>/</span><span>Components</span><span>/</span><span class="theme-text-primary">Navigation</span></div>
          `)}
          ${demo('nav-tabs', 'Tabs', 'tabs', html`
            <div class="space-y-3">
              <div class="flex gap-1 p-1 rounded-xl bg-black border border-sand-border">
                ${['overview', 'logs', 'env'].map(key => html`<${PillButton} key=${key} active=${tab === key} onClick=${() => setTab(key)}>${key}<//>`)}
              </div>
              <div class="text-xs text-sand-secondary font-mono">${tab === 'overview' ? 'Cluster latency: 11.4ms' : tab === 'logs' ? '[14:40:02] Mesh sync complete' : 'SAND_UI_RADIUS=12px'}</div>
            </div>
          `)}
          ${demo('nav-stepper', 'Stepper', 'flow', html`
            <div class="flex items-center justify-between gap-2">
              <button onClick=${() => setStep(Math.max(1, step - 1))} aria-label="Previous step" class="w-8 h-8 rounded-lg bg-black border border-sand-border flex items-center justify-center cursor-pointer"><${Icon} name="minus" class="w-4 h-4" /></button>
              <div class="flex items-center gap-2">
                ${[1, 2, 3, 4].map(value => html`<span key=${value} class=${'w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-mono ' + (value <= step ? 'theme-bg-primary text-black' : 'bg-sand-surface text-sand-muted')}>${value}</span>`)}
              </div>
              <button onClick=${() => setStep(Math.min(4, step + 1))} aria-label="Next step" class="w-8 h-8 rounded-lg bg-black border border-sand-border flex items-center justify-center cursor-pointer"><${Icon} name="plus" class="w-4 h-4" /></button>
            </div>
          `)}
          ${demo('nav-pagination', 'Pagination', 'pages', html`
            <div class="flex items-center gap-2">
              ${[1, 2, 3].map(value => html`<${PillButton} key=${value} active=${page === value} onClick=${() => setPage(value)}>${value}<//>`)}
              <span class="text-[11px] text-sand-muted font-mono">page ${page} / 3</span>
            </div>
          `)}
        </div>
      </${Section}>

      <${Section} id="cards" title="Cards & containers" hint="Basic, stat, gradient and icon box patterns." icon="layout-panel-top">
        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          ${demo('card-basic', 'Basic card', 'surface', html`<p class="text-xs text-sand-secondary leading-relaxed">A rounded OLED surface with a thin border and generous padding.</p>`)}
          ${demo('card-stat', 'Stat card', 'metric', html`<div><div class="text-2xl font-bold font-mono text-white">11.4ms</div><div class="text-[11px] text-sand-muted">cluster latency</div></div>`)}
          ${visible('Gradient card') ? html`
            <div class="sand-card theme-card-gradient p-5 space-y-2 filterable-item">
              <div class="text-xs font-semibold text-white">Gradient card</div>
              <p class="text-[11px] text-sand-secondary">Uses the active palette without hard-coded accents.</p>
            </div>
          ` : null}
          ${demo('card-icons', 'Icon boxes', 'palette', html`
            <div class="flex flex-wrap gap-2">
              ${['petal', 'mint', 'sky', 'butter', 'lavender'].map(accent => html`<div key=${accent} class=${'sand-icon-box ' + accent + ' w-9 h-9 rounded-xl flex items-center justify-center'}><${Icon} name="sparkles" class="w-4 h-4" /></div>`)}
            </div>
          `)}
        </div>
      </${Section}>

      <${Section} id="overlays" title="Overlays" hint="Modal panel, dropdown menu and tooltip." icon="panel-top">
        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          ${demo('overlay-modal', 'Modal panel', 'dialog', html`
            <div class="space-y-3">
              <${Button} accent=${true} onClick=${() => setModalOpen(true)}>Open panel</${Button}>
              ${modalOpen ? html`
                <div class="p-4 rounded-xl bg-black border border-sand-border space-y-3">
                  <div class="flex items-center justify-between"><span class="text-xs font-semibold text-white">Panel title</span><button onClick=${() => setModalOpen(false)} class="text-sand-secondary hover:text-white cursor-pointer"><${Icon} name="x" class="w-4 h-4" /></button></div>
                  <p class="text-[11px] text-sand-secondary">This is an inline modal preview rendered by Preact state.</p>
                </div>
              ` : null}
            </div>
          `)}
          ${demo('overlay-dropdown', 'Dropdown menu', 'menu', html`
            <div class="relative">
              <${Button} onClick=${() => setDropdownOpen(!dropdownOpen)}>Toggle menu</${Button}>
              ${dropdownOpen ? html`
                <div class="absolute left-0 top-11 w-44 p-1.5 rounded-xl bg-[#0c0c0e] border border-sand-border z-20 shadow-xl">
                  ${['Edit', 'Duplicate', 'Archive'].map(label => html`<button key=${label} onClick=${() => { setDropdownOpen(false); toast(label + ' selected', 'sky'); }} class="w-full text-left px-3 py-2 rounded-lg text-xs text-sand-secondary hover:text-white hover:bg-sand-surface transition cursor-pointer">${label}</button>`)}
                </div>
              ` : null}
            </div>
          `)}
          ${demo('overlay-tooltip', 'Tooltip', 'hint', html`
            <div class="group relative inline-flex">
              <button aria-label="Show help" class="w-9 h-9 rounded-xl bg-black border border-sand-border flex items-center justify-center cursor-pointer"><${Icon} name="circle-help" class="w-4 h-4 text-sand-secondary" /></button>
              <span class="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-1 rounded-lg bg-sand-surface border border-sand-border text-[10px] text-white opacity-0 group-hover:opacity-100 transition">Helpful hint</span>
            </div>
          `)}
        </div>
      </${Section}>

      <${Section} id="guide" title="Authoring guide" hint="Copy the blueprint, then keep every new component linked to the system." icon="book-open">
        <div class="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-4">
          <${Card} class="space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div class="p-4 rounded-xl bg-black border border-sand-border space-y-2"><div class="font-mono text-[11px] theme-text-primary">STEP 01</div><div class="font-semibold text-white">Use shared tokens</div><p class="text-sand-secondary leading-relaxed">Bind active states to theme-bg-primary, theme-text-primary and theme-dot-primary.</p></div>
              <div class="p-4 rounded-xl bg-black border border-sand-border space-y-2"><div class="font-mono text-[11px] theme-text-primary">STEP 02</div><div class="font-semibold text-white">Keep radii concentric</div><p class="text-sand-secondary leading-relaxed">Card rounded-2xl, inner box rounded-xl, button rounded-lg.</p></div>
              <div class="p-4 rounded-xl bg-black border border-sand-border space-y-2"><div class="font-mono text-[11px] theme-text-primary">STEP 03</div><div class="font-semibold text-white">Use Preact state</div><p class="text-sand-secondary leading-relaxed">No inline handlers. Prefer useState and onClick props.</p></div>
              <div class="p-4 rounded-xl bg-black border border-sand-border space-y-2"><div class="font-mono text-[11px] theme-text-primary">STEP 04</div><div class="font-semibold text-white">Link the new page</div><p class="text-sand-secondary leading-relaxed">Add it to the route map so the sidebar and footer find it.</p></div>
            </div>
            <div class="flex flex-wrap gap-3 text-xs">
              <${Link} to="/demo/examples">Focused examples &rarr;</${Link}>
              <${Link} to="/demo/ideas" class="text-sand-secondary hover:text-white">Submit an idea &rarr;</${Link}>
              <${Link} to="/demo/more-demos" class="text-sand-secondary hover:text-white">More demos &rarr;</${Link}>
            </div>
          <//>
          <${CodeBlock} code=${BLUEPRINT} id="preact-blueprint" />
        </div>
      </${Section}>
    </div>
  `;
}
