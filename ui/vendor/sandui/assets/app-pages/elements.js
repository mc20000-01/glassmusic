/* Extended sandUI element library with interactive examples and copyable classes. */
import { h } from 'https://esm.sh/preact@10.26.4';
import { useState, useRef } from 'https://esm.sh/preact@10.26.4/hooks';
import {
  html, Icon, Link, Button, Card, PageHead, SectionTitle, CodeBlock,
  EmptyState, StatTile, Switch, Progress, StatusBadge, Spinner,
  SPINNER_PATTERNS, useIcons, useId
} from './shared.js';
import { useDialogFocus } from './overlay.js';

const INITIAL_CHIPS = ['Petal', 'Mint', 'Sky', 'Butter'];
const INITIAL_ALERTS = [
  { id: 'info', type: 'info', title: 'Palette applied', text: 'Theme variables changed across the whole site.' },
  { id: 'success', type: 'success', title: 'Demo ready', text: 'The standalone review demo was created.' },
  { id: 'warning', type: 'warning', title: 'Limit reached', text: 'Five ideas have been submitted from this IP.' },
  { id: 'error', type: 'error', title: 'Request rejected', text: 'The idea was flagged as repeated-word spam.' }
];

const CLASS_LIST = [
  '.sand-btn', '.sand-btn-accent', '.sand-btn-sm', '.sand-btn-lg', '.sand-chip',
  '.sand-chip-accent', '.sand-avatar', '.sand-presence', '.sand-divider', '.sand-kbd',
  '.sand-alert', '.sand-alert-success', '.sand-skeleton', '.sand-ring', '.sand-spinner',
  '.sand-tooltip', '.sand-tabs', '.sand-file-tile', '.sand-range', '.sand-step'
];

function toast(message, accent) {
  if (window.showToast) window.showToast(message, accent || 'mint');
}

function DemoCard({ title, hint, children, class: cls = '' }) {
  return html`
    <${Card} class=${'space-y-5 ' + cls}>
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div><h3 class="text-sm font-bold text-white">${title}</h3>${hint ? html`<p class="text-xs text-sand-secondary mt-1">${hint}</p>` : null}</div>
      </div>
      ${children}
    <//>
  `;
}

function Avatar({ initials, color, presence, size = 'md' }) {
  return html`
    <span class=${'sand-avatar sand-avatar-' + size + ' ' + color}>
      ${initials}
      ${presence ? html`<span class=${'sand-presence ' + presence}></span>` : null}
    </span>
  `;
}

export function ElementsPage() {
  const [segment, setSegment] = useState('Day');
  const [chips, setChips] = useState(INITIAL_CHIPS);
  const [chipText, setChipText] = useState('');
  const [tab, setTab] = useState('Details');
  const [range, setRange] = useState(68);
  const [toggles, setToggles] = useState({ email: true, updates: false, sync: true });
  const [search, setSearch] = useState('');
  const [alerts, setAlerts] = useState(INITIAL_ALERTS);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [popover, setPopover] = useState(false);
  const [modal, setModal] = useState(false);
  const dialogRef = useRef(null);
  const dialogId = useId('sand-element-dialog');
  useDialogFocus(modal, dialogRef, () => setModal(false));
  const [page, setPage] = useState(2);
  const [favorite, setFavorite] = useState(false);

  useIcons([segment, chips.length, tab, range, alerts.length, showSkeleton, popover, modal, favorite]);

  const addChip = () => {
    const value = chipText.trim();
    if (!value) { toast('Enter a chip label first', 'magenta'); return; }
    if (chips.some(item => item.toLowerCase() === value.toLowerCase())) { toast('That chip already exists', 'butter'); return; }
    setChips(chips.concat(value));
    setChipText('');
    toast('Chip added', 'mint');
  };

  const setToggle = key => value => {
    const next = Object.assign({}, toggles);
    next[key] = value;
    setToggles(next);
  };

  return html`
    <div class="spa-page space-y-8">
      <${PageHead}
        eyebrow="UI Library"
        title="More Elements"
        description="Small, reusable interface pieces beyond the main component set. Every example uses the shared sandUI tokens and plain text labels."
        icon="shapes"
      />

      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <${StatTile} label="Element groups" value="11" icon="layout-grid" accent="petal" />
        <${StatTile} label="Interactive demos" value="9" icon="mouse-pointer-click" accent="mint" />
        <${StatTile} label="Utility classes" value=${String(CLASS_LIST.length)} icon="paintbrush" accent="sky" />
        <${StatTile} label="Motion states" value="4" icon="activity" accent="butter" />
      </div>

      <section id="buttons" class="space-y-4">
        <${SectionTitle} title="Buttons and controls" hint="Three sizes, accent treatment, quiet treatment, icons and disabled state." icon="mouse-pointer-click" />
        <${DemoCard} title="Button scale" hint="Click any button to see a non-blocking toast.">
          <div class="flex flex-wrap items-center gap-2">
            <button class="sand-btn sand-btn-sm" onClick=${() => toast('Small action complete')}>Small</button>
            <button class="sand-btn" onClick=${() => toast('Medium action complete')}>Medium</button>
            <button class="sand-btn sand-btn-lg" onClick=${() => toast('Large action complete')}>Large</button>
            <button class="sand-btn sand-btn-accent" onClick=${() => toast('Accent action complete')}>Accent</button>
            <button class="sand-btn sand-btn-quiet" onClick=${() => toast('Quiet action complete')}>Quiet</button>
            <button class="sand-btn" disabled=${true}>Disabled</button>
            <button class="sand-btn" onClick=${() => toast('Icon action complete')}><${Icon} name="download" class="w-4 h-4" />Download</button>
          </div>
          <div class="sand-divider"></div>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="sand-tabs" role="group" aria-label="Time range">
              ${['Day', 'Week', 'Month'].map(item => html`
                <button key=${item} class=${'sand-tab ' + (segment === item ? 'active' : '')} onClick=${() => { setSegment(item); toast('Range set to ' + item, 'sky'); }}>${item}</button>
              `)}
            </div>
            <div class="flex items-center gap-3">
              <span class="text-xs text-sand-secondary">Notifications</span>
              <${Switch} checked=${toggles.email} onChange=${setToggle('email')} label="Notifications" />
            </div>
          </div>
        <//>
      </section>

      <section id="chips" class="space-y-4">
        <${SectionTitle} title="Chips and badges" hint="Removable chips, status badges and notification dots." icon="tags" />
        <${DemoCard} title="Chip collection" hint="Add a label, then remove any chip with its close control.">
          <div class="flex flex-wrap gap-2">
            ${chips.map((item, index) => html`
              <span key=${item + index} class=${'sand-chip ' + (index === 0 ? 'sand-chip-accent' : '')}>
                <${Icon} name="hash" class="w-3 h-3" />${item}
                <button class="sand-chip-remove" title=${'Remove ' + item} onClick=${() => { setChips(chips.filter(chip => chip !== item)); toast('Removed ' + item, 'sky'); }}>x</button>
              </span>
            `)}
          </div>
          <div class="flex gap-2">
            <input value=${chipText} onInput=${event => setChipText(event.currentTarget.value)} placeholder="New chip label" aria-label="New chip label" class="flex-1 bg-black border border-sand-border rounded-xl px-3 py-2.5 text-xs text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover" />
            <${Button} onClick=${addChip}>Add chip</${Button}>
          </div>
          <div class="sand-divider"></div>
          <div class="flex flex-wrap items-center gap-3">
            <${StatusBadge} status="submitted" />
            <${StatusBadge} status="demo" />
            <${StatusBadge} status="implemented" />
            <span class="sand-chip"><span class="sand-notification-dot"></span>3 updates</span>
          </div>
        <//>
      </section>

      <section id="people" class="space-y-4">
        <${SectionTitle} title="People and presence" hint="Avatars, initials and status indicators for rows and comments." icon="users-round" />
        <${DemoCard} title="Identity patterns" hint="Avatar sizes share one base class with simple size modifiers.">
          <div class="flex flex-wrap items-center gap-4">
            <${Avatar} initials="SU" color="theme-bg-primary" presence="online" size="lg" />
            <${Avatar} initials="MK" color="sand-icon-box petal" presence="away" />
            <${Avatar} initials="JS" color="sand-icon-box sky" presence="offline" size="sm" />
            <div class="flex items-center -space-x-2">
              <${Avatar} initials="SU" color="sand-icon-box mint" size="sm" />
              <${Avatar} initials="MK" color="sand-icon-box lavender" size="sm" />
              <${Avatar} initials="JS" color="sand-icon-box butter" size="sm" />
            </div>
          </div>
          <div class="space-y-2">
            ${[
              { initials: 'SU', name: 'sandUI', role: 'Design system', time: 'Now', color: 'theme-bg-primary' },
              { initials: 'MK', name: 'Mint Kit', role: 'Component review', time: '12 min ago', color: 'sand-icon-box mint' },
              { initials: 'JS', name: 'Jet Sky', role: 'Theme feedback', time: 'Yesterday', color: 'sand-icon-box sky' }
            ].map(item => html`
              <div key=${item.name} class="flex items-center gap-3 p-3 rounded-xl bg-black border border-sand-border">
                <${Avatar} initials=${item.initials} color=${item.color} size="sm" />
                <div class="min-w-0 flex-1"><div class="text-xs font-semibold text-white">${item.name}</div><div class="text-[11px] text-sand-muted">${item.role}</div></div>
                <span class="text-[10.5px] font-mono text-sand-muted">${item.time}</span>
              </div>
            `)}
          </div>
        <//>
      </section>

      <section id="forms" class="space-y-4">
        <${SectionTitle} title="Form elements" hint="Range, checkboxes, select, search and a clear control." icon="text-cursor-input" />
        <${DemoCard} title="Input states" hint="All values are held in component state.">
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div class="space-y-4">
              <label class="block space-y-2"><span class="text-[11px] text-sand-muted">Opacity: ${range}%</span><input type="range" min="0" max="100" value=${range} onInput=${event => setRange(Number(event.currentTarget.value))} class="sand-range" /></label>
              <label class="block space-y-1.5"><span class="text-[11px] text-sand-muted">Surface</span><select class="w-full bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sand-borderHover"><option>OLED black</option><option>Elevated graphite</option><option>Soft charcoal</option></select></label>
              <label class="block space-y-1.5"><span class="text-[11px] text-sand-muted">Search files</span><div class="flex gap-2"><input value=${search} onInput=${event => setSearch(event.currentTarget.value)} placeholder="Type a name" class="flex-1 bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover" /><button class="sand-btn" onClick=${() => { setSearch(''); toast('Search cleared', 'sky'); }}>Clear</button></div></label>
            </div>
            <div class="space-y-3">
              ${[
                { key: 'email', label: 'Email notifications', hint: 'Send a note when an idea changes status.' },
                { key: 'updates', label: 'Product updates', hint: 'Occasional notes about new UI elements.' },
                { key: 'sync', label: 'Sync theme across tabs', hint: 'Keep the active palette in step.' }
              ].map(item => html`
                <label key=${item.key} class="flex items-start gap-3 p-3 rounded-xl bg-black border border-sand-border cursor-pointer">
                  <input type="checkbox" class="sand-check mt-0.5" checked=${toggles[item.key]} onChange=${event => setToggle(item.key)(event.currentTarget.checked)} />
                  <span class="space-y-0.5"><span class="block text-xs font-semibold text-white">${item.label}</span><span class="block text-[11px] text-sand-secondary">${item.hint}</span></span>
                </label>
              `)}
            </div>
          </div>
        <//>
      </section>

      <section id="data" class="space-y-4">
        <${SectionTitle} title="Data display" hint="Progress ring, key-value rows and file tiles." icon="chart-no-axes-column-increasing" />
        <${DemoCard} title="Compact metrics" hint="The ring uses a CSS variable, so it follows the active palette.">
          <div class="flex flex-col sm:flex-row items-center gap-6">
            <div class="sand-ring" style=${'--value:' + range}><span>${range}%</span></div>
            <div class="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3 w-full">
              <${StatTile} label="Applied palette" value="Petal" icon="palette" accent="petal" />
              <${StatTile} label="Active chips" value=${String(chips.length)} icon="tags" accent="mint" />
              <${StatTile} label="Alerts shown" value=${String(alerts.length)} icon="bell" accent="sky" />
            </div>
          </div>
          <div class="space-y-2">
            <div class="flex items-center justify-between text-xs"><span class="text-sand-secondary">Review progress</span><span class="font-mono text-white">${range}%</span></div>
            <${Progress} value=${range} label="Review progress" />
          </div>
          <div class="sand-file-tile">
            <div class="sand-icon-box lavender"><${Icon} name="file-code" class="w-4 h-4" /></div>
            <div class="min-w-0 flex-1"><div class="text-xs font-semibold text-white">app-pages/elements.js</div><div class="text-[11px] text-sand-muted">Preact page module</div></div>
            <a href="/files/assets/app-pages/elements.js" class="theme-text-primary text-[11px] font-mono hover:underline">Source</a>
          </div>
        <//>
      </section>

      <section id="feedback" class="space-y-4">
        <${SectionTitle} title="Feedback states" hint="Alerts, skeletons, empty states and toast triggers." icon="bell-ring" />
        <${DemoCard} title="Alerts" hint="Dismiss any banner without leaving the page.">
          <div class="space-y-2">
            ${alerts.length === 0 ? html`<${EmptyState} title="All clear" description="No active alerts. Trigger one below." />` : alerts.map(item => html`
              <div key=${item.id} class=${'sand-alert sand-alert-' + item.type}>
                <div class="sand-icon-box ${item.type === 'error' ? 'magenta' : item.type === 'warning' ? 'butter' : item.type === 'success' ? 'mint' : 'sky'}"><${Icon} name=${item.type === 'error' ? 'octagon-alert' : item.type === 'warning' ? 'alert-triangle' : item.type === 'success' ? 'circle-check' : 'info'} class="w-4 h-4" /></div>
                <div class="flex-1"><div class="text-xs font-semibold text-white">${item.title}</div><p class="text-[11px] text-sand-secondary mt-0.5">${item.text}</p></div>
                <button class="sand-chip-remove" title=${'Dismiss ' + item.title} onClick=${() => { setAlerts(alerts.filter(alert => alert.id !== item.id)); toast('Alert dismissed', 'sky'); }}>x</button>
              </div>
            `)}
          </div>
          <div class="flex flex-wrap gap-2">
            <${Button} onClick=${() => setAlerts(INITIAL_ALERTS)}>Restore alerts</${Button}>
            <${Button} onClick=${() => toast('Saved without leaving the page', 'mint')}>Success toast</${Button}>
            <${Button} onClick=${() => toast('Check the highlighted field', 'magenta')}>Error toast</${Button}>
            <${Button} onClick=${() => setShowSkeleton(!showSkeleton)}>${showSkeleton ? 'Hide skeleton' : 'Show skeleton'}</${Button}>
          </div>
          ${showSkeleton ? html`
            <div class="space-y-2 p-4 rounded-xl bg-black border border-sand-border">
              <div class="sand-skeleton h-4 w-2/5"></div>
              <div class="sand-skeleton h-3 w-4/5"></div>
              <div class="sand-skeleton h-3 w-3/5"></div>
              <div class="sand-skeleton h-10 w-full"></div>
            </div>
          ` : null}
        <//>
        <${DemoCard} title="Spinner patterns" hint="Choose a motion style with the pattern prop; tune size, speed, direction and accent.">
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-4">
            ${SPINNER_PATTERNS.slice(0, 6).map(item => html`
              <div key=${item.value} class="flex flex-col items-center gap-3 p-4 rounded-xl bg-black border border-sand-border">
                <${Spinner} pattern=${item.value} size="lg" speed="fast" label=${item.label} />
                <span class="text-[10.5px] font-mono text-sand-muted">${item.value}</span>
              </div>
            `)}
          </div>
          <${CodeBlock} code='<${Spinner} pattern="comet" size="lg" speed="fast" color="#bcefd5" />' language="jsx" />
        <//>
      </section>

      <section id="navigation" class="space-y-4">
        <${SectionTitle} title="Navigation pieces" hint="Tabs, breadcrumbs, steps and pagination." icon="panel-top" />
        <${DemoCard} title="Tabbed content" hint="Tabs swap a small panel without a page reload.">
          <div class="sand-tabs">
            ${['Details', 'Activity', 'Settings'].map(item => html`
              <button key=${item} class=${'sand-tab ' + (tab === item ? 'active' : '')} onClick=${() => setTab(item)}>${item}</button>
            `)}
          </div>
          <div class="p-4 rounded-xl bg-black border border-sand-border text-xs text-sand-secondary">
            ${tab === 'Details' ? 'Element metadata, class names and token usage.' : tab === 'Activity' ? 'Recent changes to this element group.' : 'Options for density, radius and accent.'}
          </div>
          <div class="sand-divider"></div>
          <div class="flex flex-wrap items-center gap-2 text-[11px] text-sand-muted">
            <${Link} to="/">Overview</${Link}><span>/</span><span>UI Library</span><span>/</span><span class="theme-text-primary">${tab}</span>
          </div>
          <div class="flex items-center gap-3">
            ${[1, 2, 3, 4].map(step => html`
              <div key=${step} class="flex items-center gap-3">
                <span class=${'sand-step ' + (step <= page ? 'done' : '')}>${step}</span>
                ${step < 4 ? html`<span class="w-8 h-px bg-sand-border"></span>` : null}
              </div>
            `)}
          </div>
          <div class="flex items-center gap-2">
            <${Button} disabled=${page === 1} onClick=${() => setPage(Math.max(1, page - 1))}>Previous</${Button}>
            <span class="text-xs font-mono text-sand-secondary">Page ${page} of 4</span>
            <${Button} disabled=${page === 4} onClick=${() => setPage(Math.min(4, page + 1))}>Next</${Button}>
          </div>
        <//>
      </section>

      <section id="overlays" class="space-y-4">
        <${SectionTitle} title="Overlays" hint="Tooltip, popover and a small dialog built without native prompts." icon="layers-3" />
        <${DemoCard} title="Layered surfaces" hint="Focus states and hover states are handled in CSS.">
          <div class="flex flex-wrap items-center gap-3">
            <span class="sand-tooltip">
              <button class="sand-btn"><${Icon} name="info" class="w-4 h-4" />Hover target</button>
              <span class="sand-tooltip-content">Tooltips describe the next action.</span>
            </span>
            <div class="relative">
              <button class="sand-btn" onClick=${() => setPopover(!popover)}><${Icon} name="list-filter" class="w-4 h-4" />Toggle popover</button>
              ${popover ? html`
                <div class="absolute z-20 mt-2 left-0 w-56 p-2 rounded-xl bg-sand-elevated border border-sand-border shadow-xl space-y-1">
                  ${['Sort by name', 'Sort by date', 'Show favorites'].map(item => html`
                    <button key=${item} class="w-full text-left px-3 py-2 rounded-lg text-xs text-sand-secondary hover:text-white hover:bg-sand-surface cursor-pointer" onClick=${() => { toast(item, 'sky'); setPopover(false); }}>${item}</button>
                  `)}
                </div>
              ` : null}
            </div>
            <${Button} accent=${true} onClick=${() => setModal(true)}>Open dialog</${Button}>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="sand-kbd">Ctrl</span><span class="sand-kbd">K</span><span class="text-[11px] text-sand-muted">opens the command bar in editors</span>
            <span class="sand-code-inline">sand-card</span><span class="text-[11px] text-sand-muted">is the base surface class</span>
          </div>
        <//>
      </section>

      ${modal ? html`
        <div ref=${dialogRef} class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick=${() => setModal(false)}>
          <div class="sand-card p-6 w-full max-w-md space-y-4" role="dialog" aria-modal="true" aria-labelledby=${dialogId + '-title'} tabindex="-1" onClick=${event => event.stopPropagation()}>
            <div class="flex items-start justify-between gap-3">
              <div class="sand-icon-box theme-icon-active"><${Icon} name="sparkles" class="w-4 h-4" /></div>
              <button class="sand-chip-remove" title="Close dialog" onClick=${() => setModal(false)}>x</button>
            </div>
            <div class="space-y-1.5">
              <h2 id=${dialogId + '-title'} class="text-lg font-bold text-white">Element preview</h2>
              <p class="text-xs text-sand-secondary">This dialog uses the shared card surface and a plain close control.</p>
            </div>
            <div class="flex items-center justify-between p-3 rounded-xl bg-black border border-sand-border">
              <span class="text-xs text-sand-secondary">Favorite this element</span>
              <${Switch} checked=${favorite} onChange=${value => { setFavorite(value); toast(value ? 'Added to favorites' : 'Removed from favorites', value ? 'mint' : 'sky'); }} label="Favorite this element" />
            </div>
            <div class="flex justify-end gap-2">
              <${Button} onClick=${() => setModal(false)}>Close</${Button}>
              <${Button} accent=${true} onClick=${() => { setModal(false); toast('Dialog confirmed', 'mint'); }}>Confirm</${Button}>
            </div>
          </div>
        </div>
      ` : null}

      <section id="reference" class="space-y-4">
        <${SectionTitle} title="Class reference" hint="Copy the list into a stylesheet or a new page." icon="book-open" />
        <${CodeBlock} id="element utility classes" code=${CLASS_LIST.join('\n')} />
        <${Card} class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div><h2 class="text-sm font-bold text-white">Continue building</h2><p class="text-xs text-sand-secondary mt-1">Generate snippets in the toolkit, or review the full component set.</p></div>
          <div class="flex flex-wrap gap-3 text-xs">
            <${Link} to="/demo/everything">Every Element &rarr;</${Link}>
            <${Link} to="/demo/toolkit">Toolkit &rarr;</${Link}>
            <${Link} to="/demo/components">Components &rarr;</${Link}>
            <${Link} to="/demo/examples">Examples hub &rarr;</${Link}>
          </div>
        <//>
      </section>
    </div>
  `;
}
