/* Focused example pages: one pattern family per route. */
import { useState } from 'https://esm.sh/preact@10.26.4/hooks';
import { html, Icon, Card, Button, PillButton, Switch, Progress, StatusBadge, CodeBlock, Link, PageHead, SectionTitle, EmptyState, useIcons } from './shared.js';

const EXAMPLE_ORDER = [
  { key: 'example-buttons', label: 'Buttons & Controls' },
  { key: 'example-cards', label: 'Cards & Containers' },
  { key: 'example-forms', label: 'Forms & Inputs' },
  { key: 'example-data', label: 'Data Display' },
  { key: 'example-feedback', label: 'Feedback States' }
];

function ExampleShell({ index, title, description, icon, children }) {
  const current = EXAMPLE_ORDER[index].key;
  const prev = EXAMPLE_ORDER[(index - 1 + EXAMPLE_ORDER.length) % EXAMPLE_ORDER.length];
  const next = EXAMPLE_ORDER[(index + 1) % EXAMPLE_ORDER.length];
  return html`
    <div class="spa-page space-y-8">
      <${PageHead} eyebrow=${'Example 0' + (index + 1)} title=${title} description=${description} icon=${icon} />
      <section class="ui-section space-y-6">${children}</section>
      <div class="sand-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <${Link} to=${'/demo/' + prev.key} class="text-xs text-sand-secondary hover:text-white">&larr; ${prev.label}</${Link}>
        <${Link} to="/demo/examples" class="text-xs theme-text-primary hover:underline">All examples</${Link}>
        <${Link} to=${'/demo/' + next.key} class="text-xs text-sand-secondary hover:text-white">${next.label} &rarr;</${Link}>
      </div>
      <section class="ui-section flex flex-wrap gap-4 text-xs">
        <${Link} to="/demo/components">Full components &rarr;</${Link}>
        <${Link} to="/demo/more-demos" class="text-sand-secondary hover:text-white">More demos &rarr;</${Link}>
        <${Link} to="/demo/ideas" class="text-sand-secondary hover:text-white">Ideas &rarr;</${Link}>
      </section>
    </div>
  `;
}

export function ButtonsExample() {
  const [selected, setSelected] = useState('primary');
  const [on, setOn] = useState(true);
  const toast = (message, accent) => window.showToast && window.showToast(message, accent);
  useIcons([selected]);
  return html`
    <${ExampleShell} index=${0} title="Buttons & Controls" description="Primary, secondary, icon, segmented, pill and switch controls with live feedback." icon="mouse-pointer-click">
      <${Card} class="space-y-4">
        <${SectionTitle} title="Button variants" hint="Click any button to fire a toast." icon="mouse-pointer-click" />
        <div class="flex flex-wrap gap-2">
          <${Button} accent=${true} onClick=${() => toast('Primary saved', 'petal')}>Primary</${Button}>
          <${Button} onClick=${() => toast('Secondary opened', 'lavender')}>Secondary</${Button}>
          <${Button} class="border border-dashed" onClick=${() => toast('Ghost clicked', 'sky')}>Ghost</${Button}>
          <button disabled class="px-3.5 py-2 rounded-xl text-xs font-semibold bg-sand-surface border border-sand-border text-sand-muted cursor-not-allowed">Disabled</button>
        </div>
      <//>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <${Card} class="space-y-4">
          <${SectionTitle} title="Icon actions" hint="Square buttons keep the same 12px radius as inputs." icon="grid-2x2" />
          <div class="flex flex-wrap gap-2">
            ${['plus', 'pencil', 'trash-2', 'download', 'settings-2', 'share-2'].map(icon => html`
              <button key=${icon} onClick=${() => toast(icon + ' pressed', 'mint')} title=${icon} class="w-9 h-9 rounded-xl bg-black border border-sand-border hover:border-sand-borderHover flex items-center justify-center text-sand-secondary hover:text-white transition cursor-pointer"><${Icon} name=${icon} class="w-4 h-4" /></button>
            `)}
          </div>
        <//>
        <${Card} class="space-y-4">
          <${SectionTitle} title="Segmented control" hint="Active state follows the theme." icon="toggle-left" />
          <div class="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black border border-sand-border">
            ${['primary', 'secondary', 'ghost'].map(key => html`<${PillButton} key=${key} active=${selected === key} onClick=${() => { setSelected(key); toast('Selected ' + key, 'sky'); }}>${key}<//>`)}
          </div>
          <div class="text-[11px] font-mono text-sand-secondary">mode: ${selected}</div>
        <//>
      </div>

      <${Card} class="space-y-4">
        <${SectionTitle} title="Switches and pills" hint="Toggles work with Preact state, not inline handlers." icon="sliders-horizontal" />
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div class="flex items-center gap-3"><span class="text-xs text-sand-secondary">Auto apply</span><${Switch} checked=${on} label="Auto apply" onChange=${value => { setOn(value); toast('Auto apply ' + (value ? 'on' : 'off'), value ? 'mint' : 'magenta'); }} /></div>
          <div class="flex flex-wrap gap-2">
            ${['All', 'Petal', 'Mint', 'Sky'].map((label, index) => html`<button key=${label} onClick=${() => toast(label + ' filter', 'petal')} class=${'px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ' + (index === 0 ? 'theme-bg-primary border-transparent text-white' : 'bg-sand-pill border border-sand-border text-sand-secondary hover:text-white')}>${label}</button>`)}
          </div>
        </div>
      <//>

      <${Card} class="space-y-3">
        <${SectionTitle} title="Loading and disabled" hint="States remain readable on true black." icon="loader" />
        <div class="flex flex-wrap gap-2">
          <button class="px-4 py-2 rounded-xl theme-bg-primary text-xs font-semibold text-white flex items-center gap-2 cursor-pointer" onClick=${() => toast('Sync complete', 'mint')}><span class="w-3.5 h-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin"></span>Syncing</button>
          <${Button} disabled=${true}>Unavailable</${Button}>
        </div>
      <//>
    </${ExampleShell}>
  `;
}

export function CardsExample() {
  const accents = ['petal', 'mint', 'sky', 'butter', 'lavender'];
  return html`
    <${ExampleShell} index=${1} title="Cards & Containers" description="Surfaces, gradients, stat tiles and nested icon boxes with concentric radii." icon="layout-panel-top">
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        ${['Basic', 'Interactive', 'Gradient'].map((label, index) => html`
          <${Card} key=${label} interactive=${index === 1} class="space-y-3">
            <div class="flex items-center justify-between"><span class="text-sm font-bold text-white">${label} card</span><span class="text-[10px] font-mono text-sand-muted">0${index + 1}</span></div>
            <p class="text-xs text-sand-secondary leading-relaxed">A rounded surface with a thin border. Hover behavior is opt-in.</p>
          <//>`)}
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        ${[['Latency', '11.4ms', 'activity'], ['Nodes', '6', 'server'], ['Storage', '72%', 'hard-drive']].map(([label, value, icon], index) => html`
          <${Card} key=${label} class="space-y-4">
            <div class="flex items-start justify-between"><div><div class="text-[11px] text-sand-muted">${label}</div><div class="text-2xl font-bold font-mono text-white">${value}</div></div><div class=${'sand-icon-box ' + accents[index] + ' w-9 h-9 rounded-xl flex items-center justify-center'}><${Icon} name=${icon} class="w-4 h-4" /></div></div>
          <//>`)}
      </div>

      <${Card} class="space-y-4">
        <${SectionTitle} title="Nested icon boxes" hint="Outer radius 12px, inner radius 8px." icon="scan" />
        <div class="flex flex-wrap gap-3">
          ${accents.map(accent => html`
            <div key=${accent} class="sand-card p-3 space-y-2 text-center">
              <div class=${'sand-icon-box ' + accent + ' w-12 h-12 rounded-xl flex items-center justify-center mx-auto'}><${Icon} name="sparkles" class="w-5 h-5" /></div>
              <div class="text-[10px] font-mono text-sand-muted">${accent}</div>
            </div>
          `)}
        </div>
      <//>

      <${Card} class="sand-card theme-card-gradient p-6 space-y-2">
        <div class="text-sm font-bold text-white">Gradient container</div>
        <p class="text-xs text-sand-secondary">Uses active palette variables, so switching palettes updates this card too.</p>
      <//>
    </${ExampleShell}>
  `;
}

export function FormsExample() {
  const [name, setName] = useState('sandUser');
  const [region, setRegion] = useState('Local');
  const [threads, setThreads] = useState(8);
  const [telemetry, setTelemetry] = useState(true);
  const [submitted, setSubmitted] = useState(null);
  useIcons([submitted]);
  return html`
    <${ExampleShell} index=${2} title="Forms & Inputs" description="Text, search, select, textarea, range, checkbox, radio and validated submit." icon="text-cursor-input">
      <${Card} class="space-y-5">
        <${SectionTitle} title="Profile form" hint="All fields use the same border and radius tokens." icon="id-card" />
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label class="block space-y-1.5"><span class="text-[11px] text-sand-muted">Display name</span><input value=${name} onInput=${event => setName(event.currentTarget.value)} class="w-full bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sand-borderHover transition" /></label>
          <label class="block space-y-1.5"><span class="text-[11px] text-sand-muted">Region</span><select value=${region} onChange=${event => setRegion(event.currentTarget.value)} class="w-full bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sand-borderHover transition"><option>Local</option><option>Edge</option><option>Remote</option></select></label>
        </div>
        <label class="block space-y-1.5"><span class="text-[11px] text-sand-muted">Notes</span><textarea rows="3" placeholder="Short description..." class="w-full bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover transition resize-y"></textarea></label>
        <div class="space-y-2">
          <div class="flex justify-between text-xs"><span class="text-sand-secondary">Worker threads</span><span class="font-mono text-white">${threads} cores</span></div>
          <input type="range" min="1" max="32" value=${threads} onInput=${event => setThreads(Number(event.currentTarget.value))} class="w-full accent-[#efbcd5] cursor-pointer" />
          <${Progress} value=${Math.round(threads / 32 * 100)} label="Capacity" />
        </div>
        <div class="flex flex-wrap items-center gap-4">
          <label class="flex items-center gap-2.5 text-xs text-sand-secondary cursor-pointer"><input type="checkbox" checked=${telemetry} onChange=${event => setTelemetry(event.currentTarget.checked)} class="w-4 h-4 accent-[#efbcd5]" /> Enable telemetry</label>
          <${Switch} checked=${telemetry} label="Enable telemetry" onChange=${setTelemetry} />
        </div>
        <div class="flex flex-wrap items-center justify-between gap-3 border-t border-sand-border pt-4">
          <span class="text-[11px] font-mono text-sand-muted">${submitted ? 'Saved: ' + submitted : 'Not submitted yet'}</span>
          <div class="flex gap-2">
            <${Button} onClick=${() => { setName(''); setSubmitted(null); }}>Clear</${Button}>
            <${Button} accent=${true} disabled=${!name.trim()} onClick=${() => { setSubmitted(name.trim() + ' / ' + region); window.showToast && window.showToast('Form saved', 'mint'); }}>Save form</${Button}>
          </div>
        </div>
      <//>

      <${Card} class="space-y-4">
        <${SectionTitle} title="Choice controls" hint="Radio options are powered by the same state as the switch." icon="circle-dot" />
        <div class="flex flex-wrap gap-4">
          ${['mesh', 'standalone', 'relay'].map(key => html`<label key=${key} class="flex items-center gap-2.5 text-xs text-sand-secondary cursor-pointer"><input type="radio" name="mode" checked=${region === ({ mesh: 'Local', standalone: 'Edge', relay: 'Remote' })[key]} onChange=${() => setRegion(({ mesh: 'Local', standalone: 'Edge', relay: 'Remote' })[key])} class="w-4 h-4 accent-[#efbcd5]" /> ${key}</label>`)}
        </div>
      <//>
    </${ExampleShell}>
  `;
}

const ROWS = [
  { node: 'originOS-01', region: 'Local', status: 'implemented', latency: '11.4ms' },
  { node: 'originOS-02', region: 'Edge', status: 'demo', latency: '18.2ms' },
  { node: 'originOS-03', region: 'Remote', status: 'submitted', latency: '34.8ms' },
  { node: 'originOS-04', region: 'Edge', status: 'implemented', latency: '9.6ms' },
  { node: 'originOS-05', region: 'Local', status: 'demo', latency: '12.1ms' }
];

const SNIPPET = [
  'const visible = rows.filter(row =>',
  '  (row.node + row.region).toLowerCase().includes(query.toLowerCase())',
  ');'
].join('\n');

export function DataExample() {
  const [query, setQuery] = useState('');
  const rows = ROWS.filter(row => (row.node + row.region + row.status).toLowerCase().includes(query.toLowerCase()));
  useIcons([rows.length]);
  return html`
    <${ExampleShell} index=${3} title="Data Display" description="Searchable table, status badges, meters, code blocks and empty states." icon="table-2">
      <${Card} class="space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div><h2 class="text-sm font-bold text-white">Node table</h2><p class="text-[11px] text-sand-secondary">Filter by node, region or status.</p></div>
          <input value=${query} onInput=${event => setQuery(event.currentTarget.value)} placeholder="Filter rows..." aria-label="Filter example rows" class="w-full sm:w-56 bg-black border border-sand-border rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover transition" />
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="text-[10px] uppercase tracking-wide text-sand-muted"><tr><th class="py-2">Node</th><th>Region</th><th>Status</th><th>Latency</th></tr></thead>
            <tbody>
              ${rows.map(row => html`<tr key=${row.node} class="border-t border-sand-border"><td class="py-2.5 font-mono text-white">${row.node}</td><td class="text-sand-secondary">${row.region}</td><td><${StatusBadge} status=${row.status} /></td><td class="font-mono text-sand-secondary">${row.latency}</td></tr>`)}
            </tbody>
          </table>
          ${rows.length === 0 ? html`<div class="py-4"><${EmptyState} title="No matching rows" description="Clear the filter to see all nodes." /></div>` : null}
        </div>
      <//>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <${Card} class="space-y-4">
          <${SectionTitle} title="Meters" hint="Theme-aware fills." icon="gauge" />
          <${Progress} value=${72} label="NVMe pool" />
          <${Progress} value=${44} label="Bandwidth" color="bg-[#bcefd5]" />
          <${Progress} value=${18} label="Cache" color="bg-[#efdfbc]" />
        <//>
        <${Card} class="space-y-4">
          <${SectionTitle} title="Status badges" hint="Submitted, demo made, implemented." icon="badge-check" />
          <div class="flex flex-wrap gap-2"><${StatusBadge} status="submitted" /><${StatusBadge} status="demo" /><${StatusBadge} status="implemented" /></div>
          <p class="text-[11px] text-sand-secondary">The same badges appear on the ideas and admin pages.</p>
        <//>
      </div>

      <${CodeBlock} code=${SNIPPET} id="filter-example" />
    </${ExampleShell}>
  `;
}

export function FeedbackExample() {
  const [skeleton, setSkeleton] = useState(false);
  const [visible, setVisible] = useState(true);
  const accents = ['petal', 'mint', 'sky', 'magenta'];
  useIcons([skeleton]);
  return html`
    <${ExampleShell} index=${4} title="Feedback States" description="Toasts, alerts, empty states, skeletons and dismissible banners." icon="bell-ring">
      <${Card} class="space-y-4">
        <${SectionTitle} title="Toast triggers" hint="Toasts appear bottom-right and auto-dismiss." icon="bell" />
        <div class="flex flex-wrap gap-2">
          ${accents.map(accent => html`<${Button} key=${accent} onClick=${() => window.showToast && window.showToast(accent + ' notification', accent)}>${accent}<//>`)}
        </div>
      <//>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <${Card} class="space-y-3">
          <div class="p-3.5 rounded-xl bg-black border border-sand-border flex items-start gap-3">
            <div class="sand-icon-box sky w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"><${Icon} name="info" class="w-4 h-4" /></div>
            <div><div class="text-xs font-semibold text-white">Mesh sync complete</div><p class="text-[11px] text-sand-secondary">6 nodes verified, no warnings.</p></div>
          </div>
          <div class="p-3.5 rounded-xl bg-black border border-sand-border flex items-start gap-3">
            <div class="sand-icon-box magenta w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"><${Icon} name="triangle-alert" class="w-4 h-4" /></div>
            <div><div class="text-xs font-semibold text-white">Node unreachable</div><p class="text-[11px] text-sand-secondary">originOS-03 has not responded for 2 hours.</p></div>
          </div>
        <//>

        <${Card} class="space-y-4">
          <${SectionTitle} title="Skeleton loader" hint="Toggle to replace content with a pulse." icon="loader" />
          <${Switch} checked=${skeleton} label="Toggle skeleton" onChange=${setSkeleton} />
          ${skeleton ? html`
            <div class="space-y-2"><div class="h-3 rounded bg-sand-surface animate-pulse"></div><div class="h-3 w-4/5 rounded bg-sand-surface animate-pulse"></div><div class="h-3 w-2/3 rounded bg-sand-surface animate-pulse"></div></div>
          ` : html`<p class="text-xs text-sand-secondary leading-relaxed">Content is loaded. The skeleton uses the same surface token as cards.</p>`}
        <//>
      </div>

      ${visible ? html`
        <${Card} class="flex items-start gap-3">
          <div class="sand-icon-box mint w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"><${Icon} name="sparkles" class="w-4 h-4" /></div>
          <div class="flex-1"><div class="text-xs font-semibold text-white">Most ideas get a demo first</div><p class="text-[11px] text-sand-secondary">Submit an idea, watch for a standalone demo, then approve implementation.</p></div>
          <button onClick=${() => setVisible(false)} class="text-sand-secondary hover:text-white cursor-pointer"><${Icon} name="x" class="w-4 h-4" /></button>
        <//>
      ` : null}

      <${Card}><${EmptyState} title="Nothing here yet" description="Empty states keep the same spacing as filled cards." /><//>
    </${ExampleShell}>
  `;
}
