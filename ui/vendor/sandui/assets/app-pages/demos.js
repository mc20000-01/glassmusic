/* Linked demo pages for the Preact SPA. */
import { useState } from 'https://esm.sh/preact@10.26.4/hooks';
import { html, Icon, Card, StatTile, PillButton, Button, Switch, Progress, Link, PageHead, SectionTitle, EmptyState, useIcons } from './shared.js';

export const DEMO_ORDER = [
  { key: 'demo-navigation', label: 'Navigation', icon: 'panel-left' },
  { key: 'demo-dashboard', label: 'Dashboard', icon: 'layout-dashboard' },
  { key: 'demo-files', label: 'File Browser', icon: 'folder-open' },
  { key: 'demo-settings', label: 'Settings', icon: 'settings-2' },
  { key: 'demo-profile', label: 'Profile', icon: 'user-round' },
  { key: 'demo-media', label: 'Media Grid', icon: 'images' },
  { key: 'demo-chat', label: 'Messaging', icon: 'message-square' },
  { key: 'demo-kanban', label: 'Kanban Board', icon: 'kanban-square' }
];

export function DemoStrip({ current }) {
  const index = Math.max(0, DEMO_ORDER.findIndex(item => item.key === current));
  const prev = DEMO_ORDER[(index - 1 + DEMO_ORDER.length) % DEMO_ORDER.length];
  const next = DEMO_ORDER[(index + 1) % DEMO_ORDER.length];
  return html`
    <div class="sand-card p-4 mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <${Link} to=${'/demo/' + prev.key} class="text-xs text-sand-secondary hover:text-white">&larr; ${prev.label}</${Link}>
      <${Link} to="/demo/more-demos" class="text-xs theme-text-primary hover:underline">All demos</${Link}>
      <${Link} to=${'/demo/' + next.key} class="text-xs text-sand-secondary hover:text-white">${next.label} &rarr;</${Link}>
    </div>
  `;
}

function DemoShell({ eyebrow, title, description, icon, current, children }) {
  useIcons([]);
  return html`
    <div class="spa-page space-y-8">
      <${PageHead} eyebrow=${eyebrow} title=${title} description=${description} icon=${icon} />
      <section class="ui-section space-y-7">${children}</section>
      <${DemoStrip} current=${current} />
      <section class="ui-section flex flex-wrap gap-4 text-xs">
        <${Link} to="/demo/more-demos">More demos &rarr;</${Link}>
        ${DEMO_ORDER.filter(item => item.key !== current).slice(0, 2).map(item => html`<${Link} key=${item.key} to=${'/demo/' + item.key} class="text-sand-secondary hover:text-white">${item.label} &rarr;</${Link}`)}
        <${Link} to="/demo/ideas" class="text-sand-secondary hover:text-white">Ideas &rarr;</${Link}>
        <${Link} to="/demo/components" class="text-sand-secondary hover:text-white">Components &rarr;</${Link}>
      </section>
    </div>
  `;
}

export function NavigationDemo() {
  const [pane, setPane] = useState('overview');
  const [step, setStep] = useState(2);
  return html`
    <${DemoShell} eyebrow="Demo 01" title="Navigation" description="Breadcrumbs, sidebar-style pills, live tabs and a stepper." icon="panel-left" current="demo-navigation">
      <${Card} class="space-y-5">
        <div class="flex flex-wrap items-center gap-2 text-[11px] text-sand-muted"><${Link} to="/">Overview</${Link}><span>/</span><span>More demos</span><span>/</span><span class="theme-text-primary">Navigation</span></div>
        <div class="flex flex-wrap gap-2">
          ${['overview', 'activity', 'members'].map(key => html`<${PillButton} key=${key} active=${pane === key} onClick=${() => setPane(key)}>${key}<//>`)}
        </div>
        <div class="p-4 rounded-xl bg-black border border-sand-border text-xs text-sand-secondary">
          ${pane === 'overview' ? 'Workspace overview: 6 nodes, 3 alerts, 0 failures.' : pane === 'activity' ? 'Latest activity: mesh sync, palette change, file beamed.' : 'Members: 4 operators, 2 read-only viewers.'}
        </div>
        <div class="flex items-center justify-between gap-3">
          <button onClick=${() => setStep(Math.max(1, step - 1))} class="w-9 h-9 rounded-xl bg-black border border-sand-border cursor-pointer flex items-center justify-center"><${Icon} name="chevron-left" class="w-4 h-4" /></button>
          <div class="flex items-center gap-2">${[1, 2, 3, 4].map(value => html`<span key=${value} class=${'w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-mono ' + (value <= step ? 'theme-bg-primary text-black' : 'bg-sand-surface text-sand-muted')}>${value}</span>`)}</div>
          <button onClick=${() => setStep(Math.min(4, step + 1))} class="w-9 h-9 rounded-xl bg-black border border-sand-border cursor-pointer flex items-center justify-center"><${Icon} name="chevron-right" class="w-4 h-4" /></button>
        </div>
      <//>
    </${DemoShell}>
  `;
}

export function DashboardDemo() {
  const bars = [42, 68, 55, 81, 64, 92, 74];
  return html`
    <${DemoShell} eyebrow="Demo 02" title="Dashboard" description="Stat tiles, gauges, a CSS bar chart and recent activity." icon="layout-dashboard" current="demo-dashboard">
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <${StatTile} label="Nodes online" value="6" icon="server" accent="mint" />
        <${StatTile} label="Median latency" value="11ms" icon="activity" accent="petal" />
        <${StatTile} label="Storage used" value="72%" icon="hard-drive" accent="sky" />
        <${StatTile} label="Open alerts" value="0" icon="bell" accent="butter" />
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <${Card} class="space-y-5">
          <${SectionTitle} title="Weekly throughput" hint="Pure CSS bars, no chart library." icon="bar-chart-3" />
          <div class="h-40 flex items-end gap-2">
            ${bars.map((value, index) => html`<div key=${index} class="flex-1 flex flex-col items-center gap-2"><div class="w-full rounded-t-lg theme-bg-primary" style=${'height:' + value + '%'}></div><span class="text-[10px] font-mono text-sand-muted">D${index + 1}</span></div>`)}
          </div>
        <//>
        <${Card} class="space-y-4">
          <${SectionTitle} title="Capacity" hint="Theme-aware progress bars." icon="gauge" />
          <${Progress} value=${72} label="NVMe pool" />
          <${Progress} value=${44} label="Bandwidth" color="bg-[#bcefd5]" />
          <${Progress} value=${18} label="Cache" color="bg-[#efdfbc]" />
          <${Link} to="/demo/files" class="text-xs theme-text-primary hover:underline">Open file browser &rarr;</${Link}>
        <//>
      </div>
      <${Card} class="space-y-3">
        <${SectionTitle} title="Recent activity" hint="A compact feed of module events." icon="history" />
        ${[
          { text: 'Mesh sync complete', avatar: 'https://picsum.photos/200?random=401', alt: 'Operator avatar for mesh sync event' },
          { text: 'Palette switched to Mint', avatar: 'https://picsum.photos/200?random=402', alt: 'Operator avatar for palette event' },
          { text: 'sandBeam sent 1.4 GB', avatar: 'https://picsum.photos/200?random=403', alt: 'Operator avatar for transfer event' }
        ].map(item => html`<div key=${item.text} class="flex items-center gap-3 p-3 rounded-xl bg-black border border-sand-border"><img src=${item.avatar} alt=${item.alt} loading="lazy" width="32" height="32" class="w-8 h-8 rounded-lg object-cover border border-sand-border flex-shrink-0" /><span class="text-xs text-sand-secondary">${item.text}</span></div>`)}
      <//>
    </${DemoShell}>
  `;
}

export function FilesDemo() {
  const [view, setView] = useState('list');
  const [selected, setSelected] = useState([]);
  const files = [
    { name: 'projects', type: 'folder', size: '12 items' },
    { name: 'notes.md', type: 'file', size: '8 KB' },
    { name: 'palette.json', type: 'file', size: '2 KB' },
    { name: 'archive', type: 'folder', size: '48 items' },
    { name: 'demo.html', type: 'file', size: '64 KB' },
    { name: 'ideas.csv', type: 'file', size: '5 KB' }
  ];
  const toggle = name => setSelected(prev => prev.includes(name) ? prev.filter(item => item !== name) : prev.concat(name));
  return html`
    <${DemoShell} eyebrow="Demo 03" title="File Browser" description="Selection, view switching and a storage meter." icon="folder-open" current="demo-files">
      <${Card} class="space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div><div class="text-sm font-semibold text-white">sandDrive</div><div class="text-[11px] text-sand-muted">${selected.length} selected</div></div>
          <div class="flex gap-2">
            <${PillButton} active=${view === 'list'} onClick=${() => setView('list')}>List</${PillButton}>
            <${PillButton} active=${view === 'grid'} onClick=${() => setView('grid')}>Grid</${PillButton}>
          </div>
        </div>
        <div class=${view === 'grid' ? 'grid grid-cols-2 sm:grid-cols-3 gap-3' : 'space-y-2'}>
          ${files.map(file => html`
            <button key=${file.name} onClick=${() => toggle(file.name)} class=${'flex items-center gap-3 p-3 rounded-xl bg-black border transition text-left cursor-pointer ' + (selected.includes(file.name) ? 'theme-bg-primary border-transparent' : 'border-sand-border hover:border-sand-borderHover')}>
              <${Icon} name=${file.type === 'folder' ? 'folder' : 'file-text'} class="w-4 h-4 flex-shrink-0" />
              <span class="min-w-0 flex-1"><span class="block text-xs font-semibold text-white truncate">${file.name}</span><span class="block text-[10px] text-sand-muted">${file.size}</span></span>
            </button>
          `)}
        </div>
        <${Progress} value=${72} label="Storage used" />
      <//>
    </${DemoShell}>
  `;
}

export function SettingsDemo() {
  const [options, setOptions] = useState({ sync: true, telemetry: false, compact: true, beta: false });
  const [threads, setThreads] = useState(8);
  const toggle = key => value => setOptions(prev => Object.assign({}, prev, { [key]: value }));
  return html`
    <${DemoShell} eyebrow="Demo 04" title="Settings" description="Grouped switches, a live range value and save feedback." icon="settings-2" current="demo-settings">
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <${Card} class="space-y-4">
          <${SectionTitle} title="Behavior" hint="Every row uses the shared Switch block." icon="sliders-horizontal" />
          ${[['sync', 'Auto sync'], ['telemetry', 'Anonymous telemetry'], ['compact', 'Compact mode'], ['beta', 'Beta features']].map(([key, label]) => html`
            <div key=${key} class="flex items-center justify-between p-3 rounded-xl bg-black border border-sand-border"><span class="text-xs text-sand-secondary">${label}</span><${Switch} checked=${options[key]} label=${label} onChange=${toggle(key)} /></div>
          `)}
        <//>
        <${Card} class="space-y-5">
          <${SectionTitle} title="Runtime" hint="Controls update Preact state immediately." icon="cpu" />
          <div class="space-y-2"><div class="flex justify-between text-xs"><span class="text-sand-secondary">Worker threads</span><span class="font-mono text-white">${threads} cores</span></div><input type="range" min="1" max="32" value=${threads} onInput=${event => setThreads(Number(event.currentTarget.value))} class="w-full accent-[#efbcd5]" /></div>
          <label class="block space-y-1.5"><span class="text-[11px] text-sand-muted">Update channel</span><select class="w-full bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sand-borderHover"><option>Stable</option><option>Beta</option><option>Nightly</option></select></label>
          <${Button} accent=${true} onClick=${() => window.showToast && window.showToast('Settings saved', 'mint')}>Save settings</${Button}>
        <//>
      </div>
    </${DemoShell}>
  `;
}

export function ProfileDemo() {
  const [tab, setTab] = useState('posts');
  return html`
    <${DemoShell} eyebrow="Demo 05" title="Profile" description="Profile header, avatar, stats, badges and tabs." icon="user-round" current="demo-profile">
      <${Card} class="flex flex-col sm:flex-row sm:items-center gap-5">
        <img src="https://picsum.photos/200?random=201" alt="sandUser profile photo" loading="lazy" width="96" height="96" class="w-24 h-24 rounded-3xl object-cover border border-sand-border flex-shrink-0" />
        <div class="space-y-3 min-w-0">
          <div><h2 class="text-2xl font-bold text-white">sandUser</h2><p class="text-xs text-sand-secondary">Origin node operator / joined 2026</p></div>
          <div class="flex flex-wrap gap-2"><span class="px-2.5 py-1 rounded-full bg-[#bcefd5]/15 text-[#bcefd5] text-[11px] font-semibold">Verified</span><span class="px-2.5 py-1 rounded-full bg-sand-pill border border-sand-border text-[11px] font-semibold text-sand-secondary">Early user</span></div>
        </div>
      <//>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <${StatTile} label="Nodes" value="6" icon="server" accent="mint" />
        <${StatTile} label="Ideas" value="5" icon="lightbulb" accent="petal" />
        <${StatTile} label="Demos viewed" value="24" icon="eye" accent="sky" />
      </div>
      <${Card} class="space-y-4">
        <div class="flex gap-2">${['posts', 'about'].map(key => html`<${PillButton} key=${key} active=${tab === key} onClick=${() => setTab(key)}>${key}<//>`)}</div>
        ${tab === 'posts' ? html`<p class="text-xs text-sand-secondary leading-relaxed">Recent posts: palette experiments, node sync notes and a short write-up on OLED-safe contrast.</p>` : html`<p class="text-xs text-sand-secondary leading-relaxed">Builds interfaces with pastel accents on true black, then links every demo so nothing is orphaned.</p>`}
      <//>
    </${DemoShell}>
  `;
}

export function MediaDemo() {
  const [filter, setFilter] = useState('all');
  const [favorites, setFavorites] = useState([]);
  const tiles = [
    { name: 'Frame 1', tag: 'nature', src: 'https://picsum.photos/400/400?random=101', alt: 'Misty forest landscape' },
    { name: 'Frame 2', tag: 'city', src: 'https://picsum.photos/400/400?random=102', alt: 'City skyline at dusk' },
    { name: 'Frame 3', tag: 'abstract', src: 'https://picsum.photos/400/400?random=103', alt: 'Abstract light pattern' },
    { name: 'Frame 4', tag: 'nature', src: 'https://picsum.photos/400/400?random=104', alt: 'Mountain lake reflection' },
    { name: 'Frame 5', tag: 'city', src: 'https://picsum.photos/400/400?random=105', alt: 'Street architecture detail' },
    { name: 'Frame 6', tag: 'abstract', src: 'https://picsum.photos/400/400?random=106', alt: 'Colorful textured surface' }
  ];
  const visible = tiles.filter(tile => filter === 'all' || tile.tag === filter);
  const toggle = name => setFavorites(prev => prev.includes(name) ? prev.filter(item => item !== name) : prev.concat(name));
  return html`
    <${DemoShell} eyebrow="Demo 06" title="Media Grid" description="Picsum image placeholders with favorite toggles and filter chips." icon="images" current="demo-media">
      <div class="flex flex-wrap gap-2">${['all', 'nature', 'city', 'abstract'].map(key => html`<${PillButton} key=${key} active=${filter === key} onClick=${() => setFilter(key)}>${key}<//>`)}</div>
      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        ${visible.map(tile => html`
          <button key=${tile.name} onClick=${() => toggle(tile.name)} class="space-y-2 text-left cursor-pointer">
            <div class="relative aspect-square rounded-2xl border border-sand-border overflow-hidden bg-black">
              <img src=${tile.src} alt=${tile.alt} loading="lazy" width="400" height="400" class="w-full h-full object-cover" />
              <span class=${'absolute top-2 right-2 w-7 h-7 rounded-lg flex items-center justify-center ' + (favorites.includes(tile.name) ? 'theme-bg-primary text-black' : 'bg-black/50 text-white')}><${Icon} name="star" class="w-3.5 h-3.5" /></span>
            </div>
            <div class="text-[11px] font-semibold text-white">${tile.name}</div>
            <div class="text-[10px] text-sand-muted">${tile.tag}</div>
          </button>
        `)}
      </div>
      <${Card} class="text-xs text-sand-secondary">${favorites.length} favorites selected. Click a tile to toggle its state. Sample images load from picsum.photos.<//>
    </${DemoShell}>
  `;
}

export function ChatDemo() {
  const [messages, setMessages] = useState([
    { from: 'them', text: 'Mesh sync finished. All six nodes are healthy.', time: '14:38' },
    { from: 'me', text: 'Thanks. I am opening the component demo now.', time: '14:40' }
  ]);
  const [draft, setDraft] = useState('');
  const send = () => {
    const text = draft.trim();
    if (!text) return;
    setMessages(prev => prev.concat({ from: 'me', text: text, time: 'Now' }));
    setDraft('');
    if (window.showToast) window.showToast('Message sent', 'sky');
  };
  useIcons([messages.length]);
  return html`
    <${DemoShell} eyebrow="Demo 07" title="Messaging" description="Incoming and outgoing bubbles with a working composer." icon="message-square" current="demo-chat">
      <${Card} class="space-y-4">
        <div class="flex items-center gap-3 pb-4 border-b border-sand-border">
          <img src="https://picsum.photos/200?random=301" alt="originOS operator avatar" loading="lazy" width="40" height="40" class="w-10 h-10 rounded-xl object-cover border border-sand-border" />
          <div><div class="text-sm font-semibold text-white">originOS operator</div><div class="text-[11px] text-sand-muted">Online now</div></div>
        </div>
        <div class="space-y-3 min-h-[260px]">
          ${messages.map((message, index) => html`
            <div key=${index} class=${'flex ' + (message.from === 'me' ? 'justify-end' : 'justify-start')}>
              <div class=${'max-w-[75%] p-3.5 rounded-2xl text-xs leading-relaxed ' + (message.from === 'me' ? 'theme-bg-primary text-black' : 'bg-black border border-sand-border text-sand-secondary')}>
                <div>${message.text}</div><div class=${'text-[10px] mt-1 ' + (message.from === 'me' ? 'text-black/60' : 'text-sand-muted')}>${message.time}</div>
              </div>
            </div>
          `)}
        </div>
        <div class="flex gap-2">
          <input value=${draft} onInput=${event => setDraft(event.currentTarget.value)} onKeyPress=${event => { if (event.key === 'Enter') send(); }} placeholder="Write a message..." class="flex-1 bg-black border border-sand-border rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover transition" />
          <${Button} accent=${true} onClick=${send}>Send</${Button}>
        </div>
      <//>
    </${DemoShell}>
  `;
}

export function KanbanDemo() {
  const initial = {
    backlog: [{ id: 'a', title: 'Collect idea statuses' }, { id: 'b', title: 'Sketch layout grid' }],
    doing: [{ id: 'c', title: 'Wire admin status picker' }],
    done: [{ id: 'd', title: 'Switch shell to Preact' }]
  };
  const [columns, setColumns] = useState(initial);
  const order = ['backlog', 'doing', 'done'];
  const move = (column, index, direction) => {
    const target = order[order.indexOf(column) + direction];
    if (!target) return;
    setColumns(prev => {
      const next = { backlog: prev.backlog.slice(), doing: prev.doing.slice(), done: prev.done.slice() };
      const card = next[column][index];
      next[column].splice(index, 1);
      next[target].push(card);
      return next;
    });
    if (window.showToast) window.showToast('Card moved to ' + target, 'lavender');
  };
  return html`
    <${DemoShell} eyebrow="Demo 08" title="Kanban Board" description="Three columns with cards that move left and right." icon="kanban-square" current="demo-kanban">
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        ${order.map(column => html`
          <div key=${column} class="sand-card p-4 space-y-3">
            <div class="flex items-center justify-between"><span class="text-xs font-semibold text-white capitalize">${column}</span><span class="text-[10px] font-mono text-sand-muted">${columns[column].length}</span></div>
            <div class="space-y-2">
              ${columns[column].length === 0 ? html`<div class="py-6 text-center text-[11px] text-sand-muted">No cards</div>` : columns[column].map((card, index) => html`
                <div key=${card.id} class="p-3 rounded-xl bg-black border border-sand-border space-y-2">
                  <div class="text-xs text-sand-secondary leading-relaxed">${card.title}</div>
                  <div class="flex gap-1.5">
                    <button disabled=${order.indexOf(column) === 0} onClick=${() => move(column, index, -1)} class="w-7 h-7 rounded-lg bg-sand-surface border border-sand-border flex items-center justify-center cursor-pointer disabled:opacity-30"><${Icon} name="chevron-left" class="w-3.5 h-3.5" /></button>
                    <button disabled=${order.indexOf(column) === order.length - 1} onClick=${() => move(column, index, 1)} class="w-7 h-7 rounded-lg bg-sand-surface border border-sand-border flex items-center justify-center cursor-pointer disabled:opacity-30"><${Icon} name="chevron-right" class="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              `)}
            </div>
          </div>
        `)}
      </div>
    </${DemoShell}>
  `;
}
