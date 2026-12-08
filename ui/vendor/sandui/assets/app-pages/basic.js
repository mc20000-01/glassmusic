/* Core linked pages for the Preact SPA. */
import { useState } from 'https://esm.sh/preact@10.26.4/hooks';
import { html, Icon, Card, StatTile, PillButton, Button, Switch, Progress, Link, PageHead, SectionTitle, StatusBadge, EmptyState, useIcons, routeLink } from './shared.js';

const EXAMPLES = [
  { key: 'example-buttons', label: 'Buttons & Controls', icon: 'mouse-pointer-click', desc: 'Primary, ghost, icon, segmented and switch controls.' },
  { key: 'example-cards', label: 'Cards & Containers', icon: 'layout-panel-top', desc: 'Surfaces, stat cards, gradients and icon boxes.' },
  { key: 'example-forms', label: 'Forms & Inputs', icon: 'text-cursor-input', desc: 'Fields, selects, ranges, checkboxes and switches.' },
  { key: 'example-data', label: 'Data Display', icon: 'table-2', desc: 'Tables, gauges, badges and copyable code.' },
  { key: 'example-feedback', label: 'Feedback States', icon: 'bell-ring', desc: 'Toasts, alerts, empty states and skeletons.' }
];

const MORE_DEMOS = [
  { key: 'demo-navigation', label: 'Navigation', icon: 'panel-left', desc: 'Breadcrumbs, tabs, pills and steppers.' },
  { key: 'demo-dashboard', label: 'Dashboard', icon: 'layout-dashboard', desc: 'Stat tiles, gauges and activity.' },
  { key: 'demo-files', label: 'File Browser', icon: 'folder-open', desc: 'Selection, views and storage meters.' },
  { key: 'demo-settings', label: 'Settings', icon: 'settings-2', desc: 'Grouped switches, ranges and selects.' },
  { key: 'demo-profile', label: 'Profile', icon: 'user-round', desc: 'Avatar, stats, badges and tabs.' },
  { key: 'demo-media', label: 'Media Grid', icon: 'images', desc: 'Pastel tiles and favorites.' },
  { key: 'demo-chat', label: 'Messaging', icon: 'message-square', desc: 'Bubbles and a working composer.' },
  { key: 'demo-kanban', label: 'Kanban Board', icon: 'kanban-square', desc: 'Columns with movable cards.' }
];

export function DevicesPage() {
  const [query, setQuery] = useState('');
  const [online, setOnline] = useState(() => (window.devicesData || []).map(device => device.online));
  const devices = (window.devicesData || []).filter(device => (device.name + device.os).toLowerCase().includes(query.toLowerCase()));
  useIcons([query, online.join(',')]);

  return html`
    <div class="spa-page space-y-10">
      <${PageHead} eyebrow="Network" title="Devices & Nodes" description="Every connected originOS node in one place. Toggle a node to simulate a connection change." icon="server" />
      <section class="ui-section space-y-6">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <${StatTile} label="Total nodes" value=${online.length} icon="server" accent="petal" />
          <${StatTile} label="Online" value=${online.filter(Boolean).length} icon="wifi" accent="mint" />
          <${StatTile} label="Open ports" value=${(window.devicesData || []).reduce((sum, d) => sum + d.ports, 0)} icon="plug" accent="sky" />
        </div>

        <${Card}>
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input value=${query} onInput=${event => setQuery(event.currentTarget.value)} placeholder="Search nodes..." class="w-full sm:w-72 bg-black border border-sand-border rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover transition" />
            <span class="text-[11px] font-mono text-sand-muted">${devices.length} shown</span>
          </div>
        <//>

        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          ${devices.map((device, index) => html`
            <${Card} key=${device.id + '-' + index} class="space-y-4" interactive=${true}>
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                  <div class="sand-icon-box ${online[index] ? 'mint' : 'lavender'} w-10 h-10 rounded-xl flex items-center justify-center"><${Icon} name="monitor" class="w-5 h-5" /></div>
                  <div class="min-w-0">
                    <div class="text-sm font-semibold text-white">${device.name}</div>
                    <div class="text-[11px] text-sand-secondary truncate">${device.os}</div>
                  </div>
                </div>
                <span class=${'w-2 h-2 rounded-full flex-shrink-0 ' + (online[index] ? 'bg-[#bcefd5]' : 'bg-[#8661c1]')}></span>
              </div>
              <div class="text-[11px] font-mono text-sand-muted">${online[index] ? 'Online · Now' : device.lastSeen}</div>
              <div class="flex items-center justify-between">
                <span class="text-xs text-sand-secondary">Connection</span>
                <${Switch} checked=${online[index]} label=${'Toggle ' + device.name} onChange=${value => {
                  const next = online.slice();
                  next[index] = value;
                  setOnline(next);
                  if (window.showToast) window.showToast(device.name + (value ? ' connected' : ' disconnected'), value ? 'mint' : 'lavender');
                }} />
              </div>
            <//>
          `)}
        </div>

        ${devices.length === 0 ? html`<${Card}><${EmptyState} title="No nodes found" description="Try a different search term." /><//>` : null}
      </section>
    </div>
  `;
}

export function AppsPage() {
  const [category, setCategory] = useState('all');
  const [selected, setSelected] = useState(null);
  const apps = (window.appsData || []).filter(app => category === 'all' || app.category === category);
  useIcons([category]);

  return html`
    <div class="spa-page space-y-10">
      <${PageHead} eyebrow="Workspace" title="App Shelf" description="Floating app icons, no list cards. Filter by category and click an icon to launch it." icon="folder-kanban" />
      <section class="ui-section space-y-7">
        <div class="flex flex-wrap gap-2">
          ${['all', 'everyday', 'tools', 'dev'].map(key => html`<${PillButton} key=${key} active=${category === key} onClick=${() => setCategory(key)}>${key === 'all' ? 'All apps' : key}<//>`)}
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-5 gap-x-4 gap-y-8 py-3">
          ${apps.map((app, index) => {
            const style = 'background:linear-gradient(145deg,' + app.innerBg + ' 0%,' + app.outerBg + ' 130%);animation-delay:' + (index * 0.35).toFixed(2) + 's;box-shadow:inset 0 1px 0 rgba(255,255,255,0.35),0 12px 26px -14px rgba(0,0,0,0.9);';
            return html`
              <button key=${app.id} onClick=${() => { setSelected(app); if (window.showToast) window.showToast(app.name + ' launched', 'lavender'); }} class="sand-app-tile flex flex-col items-center gap-2.5 cursor-pointer">
                <span class="sand-app-icon w-20 h-20 sm:w-24 sm:h-24 flex items-center justify-center text-black" style=${style}>
                  <span class="absolute inset-x-3 top-2 h-1 rounded-full bg-black/20"></span>
                  <span class="sand-app-glyph w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center bg-black/10"><${Icon} name=${app.icon} class="w-7 h-8 stroke-[1.75]" /></span>
                </span>
                <span class="sand-app-label text-center">
                  <span class="block text-[13px] font-semibold text-white">${app.name}</span>
                  <span class="block text-[11px] text-sand-secondary capitalize">${app.category}</span>
                </span>
              </button>
            `;
          })}
        </div>
        <${Card}>
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div class="text-[10.5px] uppercase tracking-wide text-sand-muted">Selected app</div>
              <div class="text-sm font-semibold text-white mt-1">${selected ? selected.name : 'sandNotes'} <span class="text-sand-secondary font-normal">/ ${selected ? selected.desc : 'Cloud notes with tags and search'}</span></div>
            </div>
            <div class="flex flex-wrap gap-3 text-xs">
              <${Link} to="/demo/components">Components &rarr;</${Link}>
              <${Link} to="/demo/example-forms" class="text-sand-secondary hover:text-white">Input patterns &rarr;</${Link}>
              <${Link} to="/demo/devices" class="text-sand-secondary hover:text-white">Where this syncs &rarr;</${Link}>
            </div>
          </div>
        <//>
      </section>
    </div>
  `;
}

export function AccountPage() {
  const [tab, setTab] = useState('feed');
  useIcons([tab]);
  const posts = [
    { icon: 'zap', title: 'sandBeam synced 4 nodes', time: '12 min ago' },
    { icon: 'palette', title: 'Palette switched to Mint', time: '1 hour ago' },
    { icon: 'hard-drive', title: 'sandDrive quota at 72 percent', time: 'Yesterday' }
  ];
  return html`
    <div class="spa-page space-y-10">
      <${PageHead} eyebrow="Identity" title="Account & Feed" description="Profile, notifications and recent module activity in one linked view." icon="credit-card" />
      <section class="ui-section grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-5">
        <div class="space-y-5">
          <${Card} class="space-y-4 text-center">
            <img src="https://picsum.photos/200?random=601" alt="sandUser profile photo" loading="lazy" width="80" height="80" class="w-20 h-20 rounded-2xl object-cover border border-sand-border mx-auto" />
            <div>
              <div class="text-base font-bold text-white">sandUser</div>
              <div class="text-xs text-sand-secondary">Origin node operator</div>
            </div>
            <div class="flex justify-center gap-2">
              <span class="px-2.5 py-1 rounded-full bg-[#bcefd5]/15 text-[#bcefd5] text-[11px] font-semibold">Verified</span>
              <span class="px-2.5 py-1 rounded-full bg-sand-pill border border-sand-border text-[11px] font-semibold text-sand-secondary">Local first</span>
            </div>
          <//>
          <${Card} class="space-y-3">
            <${Progress} value=${72} label="Storage used" />
            <${Progress} value=${44} label="Monthly bandwidth" color="bg-[#bcefd5]" />
          <//>
        </div>

        <div class="space-y-5">
          <div class="flex gap-2">
            ${['feed', 'settings', 'security'].map(key => html`<${PillButton} key=${key} active=${tab === key} onClick=${() => setTab(key)}>${key}<//>`)}
          </div>
          ${tab === 'feed' ? html`
            <${Card} class="space-y-3">
              ${posts.map(post => html`
                <div key=${post.title} class="flex items-center gap-3 p-3 rounded-xl bg-black border border-sand-border">
                  <div class="sand-icon-box petal w-8 h-8 rounded-lg flex items-center justify-center"><${Icon} name=${post.icon} class="w-4 h-4" /></div>
                  <div class="min-w-0 flex-1"><div class="text-xs font-semibold text-white">${post.title}</div><div class="text-[11px] text-sand-muted">${post.time}</div></div>
                  <${Icon} name="chevron-right" class="w-4 h-4 text-sand-muted" />
                </div>
              `)}
            <//>
          ` : tab === 'settings' ? html`
            <${Card} class="space-y-4">
              <${SectionTitle} title="Account settings" hint="Preact state keeps these switches instant." icon="settings-2" />
              ${['Email notifications', 'Sync over mobile data', 'Weekly digest'].map(label => html`<SettingRow key=${label} label=${label} />`)}
            <//>
          ` : html`
            <${Card} class="space-y-4">
              <${SectionTitle} title="Security" hint="Demo-only controls, no real account changes." icon="shield-check" />
              ${['Two step verification', 'Require login on new node', 'Share activity reports'].map(label => html`<SettingRow key=${label} label=${label} />`)}
            <//>
          `}
          <${Card} class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="text-xs text-sand-secondary">Need the raw original demo? <${Link} to="/files/demo.html" class="text-sand-secondary hover:text-white">Open demo.html as a file &rarr;</${Link}></div>
            <${Link} to="/demo/dashboard" class="text-xs theme-text-primary hover:underline">Dashboard demo &rarr;</${Link}>
          <//>
        </div>
      </section>
    </div>
  `;
}

function SettingRow({ label }) {
  const [on, setOn] = useState(false);
  return html`
    <div class="flex items-center justify-between gap-3 p-3 rounded-xl bg-black border border-sand-border">
      <span class="text-xs text-sand-secondary">${label}</span>
      <${Switch} checked=${on} label=${label} onChange=${setOn} />
    </div>
  `;
}

export function PrimitivesPage() {
  const keys = Object.keys(window.themePalettes || {}).filter(key => key !== 'custom');
  return html`
    <div class="spa-page space-y-10">
      <${PageHead} eyebrow="Design tokens" title="Primitives" description="Colors, radii, type scale and spacing rules shared by every component." icon="sliders-horizontal" />
      <section class="ui-section space-y-6">
        <${SectionTitle} title="Palette tokens" hint="Click a swatch to copy its hex value." icon="palette" />
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          ${keys.map(key => {
            const palette = window.themePalettes[key];
            return html`
              <${Card} key=${key} class="space-y-3">
                <div class="h-16 rounded-xl" style=${'background:linear-gradient(135deg,' + palette.primary + ',' + palette.secondary + ')' }></div>
                <div class="text-xs font-semibold text-white capitalize">${key}</div>
                <button onClick=${() => { if (window.copyHex) window.copyHex(palette.primary); }} class="font-mono text-[10px] text-sand-secondary hover:text-white cursor-pointer">${palette.primary}</button>
              <//>
            `;
          })}
        </div>
      </section>

      <section class="ui-section grid grid-cols-1 lg:grid-cols-2 gap-5">
        <${Card} class="space-y-4">
          <${SectionTitle} title="Radii and icon boxes" hint="Nested corners stay concentric." icon="scan" />
          <div class="grid grid-cols-3 gap-3 text-center text-[11px] text-sand-secondary">
            <div><div class="h-14 rounded-lg bg-black border border-sand-border mb-2"></div>rounded-lg</div>
            <div><div class="h-14 rounded-xl bg-black border border-sand-border mb-2"></div>rounded-xl</div>
            <div><div class="h-14 rounded-2xl bg-black border border-sand-border mb-2"></div>rounded-2xl</div>
          </div>
          <div class="flex flex-wrap gap-2">
            ${['petal', 'mint', 'sky', 'butter', 'lavender'].map(accent => html`<div key=${accent} class=${'sand-icon-box ' + accent + ' w-10 h-10 rounded-xl flex items-center justify-center'}><${Icon} name="sparkles" class="w-4 h-4" /></div>`)}
          </div>
        <//>
        <${Card} class="space-y-4">
          <${SectionTitle} title="Type scale" hint="Inter for UI, JetBrains Mono for values." icon="type" />
          <div class="space-y-1.5">
            <div class="text-3xl font-extrabold text-white tracking-tight">Display text</div>
            <div class="text-xl font-bold text-white">Heading text</div>
            <div class="text-sm font-semibold text-sand-secondary">Body label</div>
            <div class="font-mono text-[11px] text-sand-muted">font-mono: 11.4ms / #efbcd5</div>
          </div>
        <//>
      </section>

      <section class="ui-section">
        <${Card} class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div><div class="text-sm font-bold text-white">Ready to see these tokens in use?</div><p class="text-xs text-sand-secondary">The full components demo uses every primitive above.</p></div>
          <${Link} to="/demo/components" class="text-xs theme-text-primary hover:underline">Full components demo &rarr;</${Link}>
        <//>
      </section>
    </div>
  `;
}

export function ExamplesPage() {
  return html`
    <div class="spa-page space-y-10">
      <${PageHead} eyebrow="Examples" title="Example Gallery" description="Focused pages for one family of patterns each. Every example links to the next one." icon="shapes" />
      <section class="ui-section space-y-5">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          ${EXAMPLES.map((item, index) => html`
            <${Link} key=${item.key} to=${'/demo/' + item.key} class="sand-card sand-card-interactive p-5 space-y-3">
              <div class="flex items-center justify-between">
                <div class="sand-icon-box ${['petal', 'mint', 'sky', 'butter', 'lavender'][index % 5]} w-10 h-10 rounded-xl flex items-center justify-center"><${Icon} name=${item.icon} class="w-5 h-5" /></div>
                <span class="text-[10px] font-mono text-sand-muted">0${index + 1}</span>
              </div>
              <div class="text-sm font-bold text-white">${item.label}</div>
              <p class="text-xs text-sand-secondary leading-relaxed">${item.desc}</p>
            <//>
          `)}
        </div>
        <${Card} class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div><div class="text-sm font-bold text-white">Looking for the big picture?</div><p class="text-xs text-sand-secondary">The full components demo combines all of these into one page.</p></div>
          <${Link} to="/demo/components" class="text-xs theme-text-primary hover:underline">All components &rarr;</${Link}>
        <//>
      </section>
    </div>
  `;
}

export function MoreDemosPage() {
  return html`
    <div class="spa-page space-y-10">
      <${PageHead} eyebrow="More demos" title="More Demos" description="Eight linked screens showing sandUI in realistic layouts. Use the strip at the bottom of each page to keep moving." icon="gallery-vertical-end" />
      <section class="ui-section space-y-5">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          ${MORE_DEMOS.map((item, index) => html`
            <${Link} key=${item.key} to=${'/demo/' + item.key} class="sand-card sand-card-interactive p-5 space-y-3">
              <div class="flex items-center justify-between">
                <div class="sand-icon-box ${['mint', 'sky', 'butter', 'lavender'][index % 4]} w-10 h-10 rounded-xl flex items-center justify-center"><${Icon} name=${item.icon} class="w-5 h-5" /></div>
                <span class="text-[10px] font-mono text-sand-muted">0${index + 1}</span>
              </div>
              <div class="text-sm font-bold text-white">${item.label}</div>
              <p class="text-xs text-sand-secondary leading-relaxed">${item.desc}</p>
            <//>
          `)}
        </div>
        <${Card} class="flex flex-wrap gap-4 text-xs">
          <${Link} to="/demo/components">Full components &rarr;</${Link}>
          <${Link} to="/demo/examples" class="text-sand-secondary hover:text-white">Examples &rarr;</${Link}>
          <${Link} to="/demo/ideas" class="text-sand-secondary hover:text-white">Ideas &rarr;</${Link}>
          <${Link} to="/" class="text-sand-secondary hover:text-white">Overview &rarr;</${Link}>
        <//>
      </section>
    </div>
  `;
}

export function IdeaDemoPage({ slug = 'idea', title = 'Idea Demo' }) {
  return html`
    <div class="spa-page space-y-10">
      <${PageHead} eyebrow="Idea review" title=${title} description="A standalone sketch for one submitted idea. It stays isolated until the user approves it." icon="lightbulb" />
      <section class="ui-section space-y-5">
        <${Card} class="space-y-4">
          <div class="flex items-center justify-between">
            <div><div class="text-sm font-bold text-white">Idea sketch</div><p class="text-xs text-sand-secondary">Replace this block with the actual demo once the idea is approved.</p></div>
            <span class="px-2.5 py-1 rounded-full bg-sand-pill border border-sand-border text-[11px] font-mono text-sand-secondary">${slug}</span>
          </div>
          <div class="flex flex-wrap gap-2">
            ${['petal', 'mint', 'sky'].map(key => html`<${Button} key=${key} onClick=${() => window.setThemePalette && window.setThemePalette(key)}>${key}<//>`)}
            <${Button} accent=${true} onClick=${() => window.showToast && window.showToast('Idea demo ready for review', 'lavender')}>Test toast</${Button}>
          </div>
        <//>
        <${Card} class="flex flex-wrap gap-4 text-xs">
          <${Link} to="/demo/ideas">Back to ideas &rarr;</${Link}>
          <${Link} to="/demo/more-demos" class="text-sand-secondary hover:text-white">More demos &rarr;</${Link}>
          <${Link} to="/demo/components" class="text-sand-secondary hover:text-white">Components &rarr;</${Link}>
        <//>
      </section>
    </div>
  `;
}

export function LegacyPage() {
  return html`
    <div class="spa-page space-y-10">
      <${PageHead} eyebrow="Archive" title="Original Monolith" description="The original single-file demo is still served as a raw file. The SPA is now the main experience." icon="file-code" />
      <section class="ui-section">
        <${Card} class="space-y-4">
          <p class="text-sm text-sand-secondary leading-relaxed">Use the file link below to inspect the original markup, styles and scripts before the split.</p>
          <a href="/files/demo.html" class="inline-flex px-4 py-2.5 rounded-xl theme-bg-primary text-xs font-semibold hover:brightness-105 transition">Open demo.html</a>
          <div class="flex flex-wrap gap-4 text-xs">
            <${Link} to="/">Back to overview &rarr;</${Link}>
            <${Link} to="/demo/components" class="text-sand-secondary hover:text-white">Full components &rarr;</${Link}>
          </div>
        <//>
      </section>
    </div>
  `;
}

export { EXAMPLES, MORE_DEMOS };
