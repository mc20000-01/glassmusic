/* Idea 3 demo: grouped toolbars for the top bar, sidebar, context rail and status bar.
   Isolated on purpose so the shared shell and navigation stay unchanged. */
import { useState, useEffect } from 'https://esm.sh/preact@10.26.4/hooks';
import {
  html, Icon, Link, Button, Card, PageHead, SectionTitle, PillButton,
  Switch, CodeBlock, StatTile, Tabs, useIcons
} from './shared.js';

const ZONES = [
  { id: 'topbar', label: 'Top bar', icon: 'panel-top', hint: 'Global actions' },
  { id: 'sidebar', label: 'Sidebar', icon: 'panel-left', hint: 'Navigation and filters' },
  { id: 'context', label: 'Context rail', icon: 'panel-right', hint: 'Selection tools' },
  { id: 'status', label: 'Status bar', icon: 'panel-bottom', hint: 'Session metadata' }
];

const INITIAL_GROUPS = [
  { id: 'workspace', label: 'Workspace', icon: 'folder-kanban', zone: 'topbar', visible: true, tools: ['New', 'Open', 'Save'] },
  { id: 'view', label: 'View', icon: 'eye', zone: 'topbar', visible: true, tools: ['Grid', 'List', 'Compact'] },
  { id: 'navigation', label: 'Navigation', icon: 'compass', zone: 'sidebar', visible: true, tools: ['Overview', 'Devices', 'Apps'] },
  { id: 'filters', label: 'Filters', icon: 'sliders-horizontal', zone: 'sidebar', visible: true, tools: ['Status', 'Owner', 'Tags'] },
  { id: 'selection', label: 'Selection', icon: 'mouse-pointer-click', zone: 'context', visible: true, tools: ['Rename', 'Duplicate', 'Archive'] },
  { id: 'inspect', label: 'Inspect', icon: 'scan-search', zone: 'context', visible: true, tools: ['Details', 'Activity', 'Styles'] },
  { id: 'health', label: 'Health', icon: 'activity', zone: 'status', visible: true, tools: ['Synced', 'Uptime', 'Latency'] },
  { id: 'session', label: 'Session', icon: 'user-round', zone: 'status', visible: true, tools: ['Account', 'Palette', 'Shortcuts'] }
];

const DENSITIES = [
  { value: 'compact', label: 'Compact' },
  { value: 'cozy', label: 'Cozy' },
  { value: 'open', label: 'Open' }
];

const ACCENTS = [
  { value: 'petal', color: '#efbcd5' },
  { value: 'mint', color: '#bcefd5' },
  { value: 'sky', color: '#bcd5ef' },
  { value: 'butter', color: '#efdfbc' },
  { value: 'lavender', color: '#a27cc4' },
  { value: 'magenta', color: '#c22887' }
];

function zoneLabel(id) {
  const zone = ZONES.find(item => item.id === id);
  return zone ? zone.label : id;
}

function ToolGroup({ group, density, accent, showLabels }) {
  const padding = density === 'compact' ? 'p-2' : density === 'cozy' ? 'p-3' : 'p-4';
  const gap = density === 'compact' ? 'gap-1.5' : density === 'cozy' ? 'gap-2.5' : 'gap-3';
  return html`
    <div class=${padding + ' rounded-xl bg-black border border-sand-border space-y-2'}>
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <div class=${'sand-icon-box ' + accent}><${Icon} name=${group.icon} class="w-3.5 h-3.5" /></div>
          <span class="text-[11px] font-semibold text-white truncate">${group.label}</span>
        </div>
        <${Icon} name="grip-vertical" class="w-3.5 h-3.5 text-sand-muted" />
      </div>
      <div class=${'flex flex-wrap ' + gap}>
        ${group.tools.map(tool => html`
          <span key=${tool} class="inline-flex items-center gap-2 sand-chip text-[10px]" title=${tool}>
            <span class="w-1.5 h-1.5 rounded-full theme-bg-primary"></span>
            ${showLabels ? tool : null}
          </span>
        `)}
      </div>
    </div>
  `;
}

function ZonePreview({ zone, groups, density, accent, showLabels }) {
  const items = groups.filter(group => group.zone === zone.id && group.visible);
  const columns = density === 'compact' ? 'grid gap-2 sm:grid-cols-2' : 'grid gap-3 sm:grid-cols-2';
  return html`
    <div class="rounded-xl bg-sand-surface border border-sand-border p-4">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div class="flex items-center gap-2">
          <${Icon} name=${zone.icon} class="w-4 h-4 theme-text-primary" />
          <span class="text-xs font-semibold text-white">${zone.label}</span>
          <span class="text-[10px] text-sand-muted">${zone.hint}</span>
        </div>
        <span class="text-[10px] font-mono text-sand-muted">${items.length} group${items.length === 1 ? '' : 's'}</span>
      </div>
      ${items.length === 0
        ? html`<div class="p-6 text-center text-[11px] text-sand-muted border border-dashed border-sand-border rounded-xl">No visible groups in ${zone.label}. Enable a group or move one here.</div>`
        : html`<div class=${columns}>${items.map(group => html`<${ToolGroup} key=${group.id} group=${group} density=${density} accent=${accent} showLabels=${showLabels} />`)}</div>`}
    </div>
  `;
}

export function IdeaToolbarsPage() {
  const [groups, setGroups] = useState(INITIAL_GROUPS);
  const [zone, setZone] = useState('topbar');
  const [density, setDensity] = useState('cozy');
  const [accent, setAccent] = useState('petal');
  const [showLabels, setShowLabels] = useState(true);

  useEffect(() => { document.title = 'Toolbar Groups - sandUI idea demo'; }, []);
  useIcons([groups, zone, density, accent, showLabels]);

  const activeZone = ZONES.find(item => item.id === zone) || ZONES[0];
  const activeGroups = groups.filter(group => group.zone === zone);
  const visibleGroups = groups.filter(group => group.visible);
  const toolCount = visibleGroups.reduce((total, group) => total + group.tools.length, 0);
  const zoneCount = new Set(visibleGroups.map(group => group.zone)).size;
  const config = JSON.stringify({
    density,
    accent,
    showLabels,
    zones: ZONES.map(item => ({
      id: item.id,
      groups: groups.filter(group => group.zone === item.id && group.visible).map(group => group.id)
    }))
  }, null, 2);

  const toggleGroup = id => setGroups(previous => previous.map(group => group.id === id ? Object.assign({}, group, { visible: !group.visible }) : group));
  const moveGroup = (id, delta) => setGroups(previous => {
    const inZone = previous.filter(group => group.zone === zone);
    const index = inZone.findIndex(group => group.id === id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= inZone.length) return previous;
    const ordered = inZone.slice();
    const [moving] = ordered.splice(index, 1);
    ordered.splice(target, 0, moving);
    const byId = new Map(ordered.map(group => [group.id, group]));
    return previous.map(group => group.zone === zone ? byId.get(group.id) : group);
  });
  const changeGroupZone = (id, nextZone) => setGroups(previous => previous.map(group => group.id === id ? Object.assign({}, group, { zone: nextZone }) : group));

  return html`
    <div class="space-y-6">
      <${PageHead}
        eyebrow="Idea 03 / Demo only"
        title="Toolbar Groups"
        description="A local sketch for splitting controls into named toolbar groups. Each group can be enabled, reordered and assigned to the top bar, sidebar, context rail or status bar."
        icon="panel-top"
        breadcrumb=${[
          { label: 'Ideas', to: '/demo/ideas' },
          { label: 'Toolbar Groups' }
        ]}
      />

      <div class="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-6">
        <div class="space-y-5 min-w-0">
          <${Card} class="p-5 space-y-5">
            <${SectionTitle} title="Live workspace" hint="Switch zones to preview how each group would render in place." icon="layout-dashboard" />
            <${Tabs}
              items=${ZONES.map(item => ({ value: item.id, label: item.label }))}
              value=${zone}
              onChange=${setZone}
              label="Toolbar zones"
            />
            <div class="rounded-2xl border border-sand-border bg-black overflow-hidden">
              <div class="flex items-center gap-2 px-4 py-3 border-b border-sand-border bg-sand-surface">
                <span class="w-2 h-2 rounded-full bg-[#efbcd5]"></span>
                <span class="w-2 h-2 rounded-full bg-[#efdfbc]"></span>
                <span class="w-2 h-2 rounded-full bg-[#bcefd5]"></span>
                <span class="text-[10px] font-mono text-sand-muted ml-2">toolbar-groups.demo</span>
              </div>
              <div class="p-4 sm:p-5">
                <${ZonePreview} zone=${activeZone} groups=${groups} density=${density} accent=${accent} showLabels=${showLabels} />
              </div>
            </div>
          </${Card}>

          <${Card} class="p-5 space-y-4">
            <${SectionTitle} title="Zone map" hint="Jump to a surface to inspect its groups." icon="layers-3" />
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              ${ZONES.map(item => html`
                <button
                  key=${item.id}
                  type="button"
                  onClick=${() => setZone(item.id)}
                  class=${'flex items-center gap-3 p-3 rounded-xl border text-left transition ' + (zone === item.id ? 'theme-card-gradient border-sand-border-hover' : 'bg-black border-sand-border hover:border-sand-border-hover')}
                >
                  <div class=${'sand-icon-box ' + accent}><${Icon} name=${item.icon} class="w-4 h-4" /></div>
                  <div class="flex-1 min-w-0">
                    <div class="text-xs font-semibold text-white">${item.label}</div>
                    <div class="text-[10px] text-sand-muted">${groups.filter(group => group.zone === item.id && group.visible).length} visible groups</div>
                  </div>
                  <${Icon} name="chevron-right" class="w-4 h-4 text-sand-muted" />
                </button>
              `)}
            </div>
          </${Card}>

          <${Card} class="p-5 space-y-4">
            <${SectionTitle} title="Generated config" hint="This is the shape a real toolbar registry would consume." icon="code-2" />
            <${CodeBlock} code=${config} filename="toolbar-groups.json" language="json" />
          </${Card}>
        </div>

        <div class="space-y-5 min-w-0">
          <div class="grid grid-cols-3 gap-3">
            <${StatTile} label="Groups" value=${visibleGroups.length} icon="layers-3" accent=${accent} />
            <${StatTile} label="Tools" value=${toolCount} icon="wrench" accent=${accent} />
            <${StatTile} label="Zones" value=${zoneCount} icon="panel-top" accent=${accent} />
          </div>

          <${Card} class="p-5 space-y-4">
            <${SectionTitle} title=${'Groups / ' + activeZone.label} hint="Toggle, move or reassign a group." icon="sliders-horizontal" />
            <div class="space-y-3">
              ${activeGroups.length === 0
                ? html`<div class="p-6 text-center text-[11px] text-sand-muted border border-dashed border-sand-border rounded-xl">No groups assigned here yet.</div>`
                : activeGroups.map(group => html`
                  <div key=${group.id} class="p-3 rounded-xl bg-black border border-sand-border space-y-3">
                    <div class="flex items-start justify-between gap-3">
                      <div class="flex items-center gap-2 min-w-0">
                        <div class=${'sand-icon-box ' + accent}><${Icon} name=${group.icon} class="w-3.5 h-3.5" /></div>
                        <div class="min-w-0">
                          <div class="text-xs font-semibold text-white truncate">${group.label}</div>
                          <div class="text-[10px] text-sand-muted">${group.tools.length} tools</div>
                        </div>
                      </div>
                      <${Switch} id=${'group-' + group.id} checked=${group.visible} label=${'Show ' + group.label} onChange=${() => toggleGroup(group.id)} />
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                      <select
                        aria-label=${'Zone for ' + group.label}
                        value=${group.zone}
                        onChange=${event => changeGroupZone(group.id, event.currentTarget.value)}
                        class="sand-select text-[11px] flex-1 min-w-[120px]"
                      >
                        ${ZONES.map(item => html`<option key=${item.id} value=${item.id}>${item.label}</option>`)}
                      </select>
                      <button type="button" title="Move group up" aria-label=${'Move ' + group.label + ' up'} onClick=${() => moveGroup(group.id, -1)} class="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-black border border-sand-border text-sand-secondary hover:text-white hover:border-sand-border-hover transition cursor-pointer"><${Icon} name="chevron-up" class="w-3.5 h-3.5" /></button>
                      <button type="button" title="Move group down" aria-label=${'Move ' + group.label + ' down'} onClick=${() => moveGroup(group.id, 1)} class="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-black border border-sand-border text-sand-secondary hover:text-white hover:border-sand-border-hover transition cursor-pointer"><${Icon} name="chevron-down" class="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                `)}
            </div>
          </${Card}>

          <${Card} class="p-5 space-y-4">
            <${SectionTitle} title="Appearance" hint="Density and accent are local to this demo." icon="palette" />
            <div class="space-y-4">
              <div class="space-y-2">
                <div class="text-[11px] text-sand-muted">Density</div>
                <div class="flex flex-wrap gap-2">
                  ${DENSITIES.map(item => html`
                    <${PillButton} key=${item.value} active=${density === item.value} onClick=${() => setDensity(item.value)} ariaLabel=${item.label + ' density'}>${item.label}</${PillButton}>
                  `)}
                </div>
              </div>
              <div class="space-y-2">
                <div class="text-[11px] text-sand-muted">Accent</div>
                <div class="flex flex-wrap gap-2">
                  ${ACCENTS.map(item => html`
                    <button
                      key=${item.value}
                      type="button"
                      title=${item.value}
                      aria-label=${item.value + ' accent'}
                      aria-pressed=${accent === item.value ? 'true' : 'false'}
                      onClick=${() => setAccent(item.value)}
                      class=${'w-8 h-8 rounded-lg border transition ' + (accent === item.value ? 'border-white' : 'border-sand-border hover:border-sand-border-hover')}
                    >
                      <span class="block w-4 h-4 mx-auto rounded-full" style=${'background-color:' + item.color}></span>
                    </button>
                  `)}
                </div>
              </div>
              <div class="flex items-center justify-between gap-3 p-3 rounded-xl bg-black border border-sand-border">
                <label htmlFor="show-labels" class="text-xs text-sand-secondary">Show tool labels</label>
                <${Switch} id="show-labels" checked=${showLabels} label="Show tool labels" onChange=${setShowLabels} />
              </div>
            </div>
          </${Card}>

          <${Card} class="p-5 space-y-3">
            <${SectionTitle} title="Demo scope" hint="This sketch is isolated from the shared shell." icon="lightbulb" />
            <p class="text-xs text-sand-secondary leading-relaxed">
              Nothing here changes the global navigation or component library yet. Move a group between zones,
              toggle visibility and tune the presentation, then use the generated config as the registry contract.
            </p>
            <div class="flex flex-wrap items-center gap-3">
              <${Link} to="/demo/ideas">Back to ideas</${Link}>
              <${Button} icon="rotate-ccw" onClick=${() => { setGroups(INITIAL_GROUPS); setZone('topbar'); setDensity('cozy'); setAccent('petal'); setShowLabels(true); }}>Reset demo</${Button}>
            </div>
          </${Card}>
        </div>
      </div>
    </div>
  `;
}
