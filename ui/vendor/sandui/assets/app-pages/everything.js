/* Every Element gallery: one instance of each building block, with search,
   filters, three view modes, direct jump links and copy/Studio actions. */
import { useState, useRef } from 'https://esm.sh/preact@10.26.4/hooks';
import {
  html, Icon, Link, Button, PillButton, Card, PageHead, SectionTitle,
  StatTile, StatusBadge, Switch, Progress, Spinner, SPINNER_PATTERNS,
  CodeBlock, EmptyState, useIcons, useId
} from './shared.js';
import { useDialogFocus } from './overlay.js';
import { Rating } from './ui-kit.js';

function toast(message, accent) {
  if (window.showToast) window.showToast(message, accent || 'mint');
}

const formatRating = value => String(Number(Number(value).toFixed(2)));

function SpecimenCard({ item, view, onCopy }) {
  const compact = view === 'compact';
  const list = view === 'list';
  return html`
    <${Card}
      id=${'el-' + item.id}
      class=${'sand-gallery-card ' + (list ? 'sand-gallery-card--list ' : '') + (compact ? 'sand-gallery-card--compact ' : '')}
    >
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0 space-y-1">
          <div class="flex items-center gap-2">
            <${Icon} name=${item.icon || 'box'} class="w-3.5 h-3.5 theme-text-primary" />
            <span class="text-[11px] uppercase tracking-wide font-mono theme-text-primary">${item.name}</span>
          </div>
          <p class="text-[11px] text-sand-secondary leading-relaxed">${item.note}</p>
        </div>
        <span class="text-[9.5px] uppercase tracking-wide font-mono text-sand-muted flex-shrink-0">${item.category}</span>
      </div>

      ${!compact ? html`
        <div class="sand-specimen-preview flex-1 flex items-center justify-center min-h-[104px] p-3 rounded-xl bg-black/40 border border-sand-border overflow-hidden">
          ${item.render()}
        </div>
      ` : null}

      <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-sand-border/70">
        <span class="text-[10px] font-mono text-sand-muted truncate max-w-[60%]" title=${item.props}>${item.props}</span>
        <div class="flex items-center gap-2">
          <button type="button" class="sand-code-action" aria-label=${'Copy ' + item.name + ' code'} onClick=${() => onCopy(item)}><${Icon} name="copy" class="w-3.5 h-3.5" />Copy</button>
          <${Link} to=${'/demo/studio?component=' + (item.studio || 'button')} class="sand-code-action" ariaLabel=${'Open ' + item.name + ' in Studio'}>Studio <${Icon} name="arrow-up-right" class="w-3 h-3" /></${Link}>
        </div>
      </div>
    </${Card}>
  `;
}

export function EverythingPage() {
  const [pill, setPill] = useState('List');
  const [toggle, setToggle] = useState(true);
  const [tab, setTab] = useState('Overview');
  const [popover, setPopover] = useState(false);
  const [modal, setModal] = useState(false);
  const dialogRef = useRef(null);
  const dialogId = useId('sand-gallery-dialog');
  useDialogFocus(modal, dialogRef, () => setModal(false));
  const [query, setQuery] = useState('');
  const [range, setRange] = useState(72);
  const [checked, setChecked] = useState(true);
  const [rating, setRating] = useState(4);
  const [ratingSplits, setRatingSplits] = useState(2);
  const ratingSplitsId = useId('sand-rating-splits');
  const [page, setPage] = useState(2);
  const [expanded, setExpanded] = useState(false);
  const [category, setCategory] = useState('All');
  const [view, setView] = useState('grid');
  const [spinnerPattern, setSpinnerPattern] = useState('orbit');

  const galleryMap = html`
    <${Card} class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div class="space-y-1"><div class="text-sm font-bold text-white">Gallery map</div><p class="text-xs text-sand-secondary">One instance of every element. Filter, copy or open any specimen in Studio.</p></div>
      <div class="flex flex-wrap gap-3 text-xs">
        <${Link} to="/demo/toolkit">Toolkit &rarr;</${Link}>
        <${Link} to="/demo/elements">Element library &rarr;</${Link}>
        <${Link} to="/demo/components">Full components &rarr;</${Link}>
      </div>
    </${Card}>
  `;

  const elements = [
    {
      id: 'icon', name: 'Icon', category: 'Basics', icon: 'sparkles', studio: 'button', props: 'name, class',
      note: 'Lucide glyph rendered through the shared Icon component.',
      code: '<${Icon} name="sparkles" class="w-4 h-4 theme-text-primary" />',
      render: () => html`<div class="flex items-center gap-3"><div class="sand-icon-box theme-icon-active"><${Icon} name="sparkles" class="w-4 h-4" /></div><span class="text-xs text-sand-secondary">sparkles</span></div>`
    },
    {
      id: 'button', name: 'Button', category: 'Actions', icon: 'mouse-pointer-click', studio: 'button', props: 'variant, size, disabled, loading',
      note: 'Primary accent action with a non-blocking toast.',
      code: '<${Button} accent onClick=${save}>Continue</${Button}>',
      render: () => html`<${Button} variant="primary" onClick=${() => toast('Button pressed')}><${Icon} name="arrow-right" class="w-4 h-4" />Continue</${Button}>`
    },
    {
      id: 'pill-button', name: 'Pill button', category: 'Actions', icon: 'circle-dot', studio: 'pill', props: 'active, disabled',
      note: 'Compact selected state with a pressed indicator.',
      code: '<${PillButton} active=${active} onClick=${select}>List</${PillButton}>',
      render: () => html`<${PillButton} active=${pill === 'List'} onClick=${() => { setPill('List'); toast('List selected', 'sky'); }}>List</${PillButton}>`
    },
    {
      id: 'link', name: 'Link', category: 'Basics', icon: 'arrow-up-right', studio: 'card', props: 'to, external, class',
      note: 'In-site navigation handled by the SPA router.',
      code: '<${Link} to="/demo/examples">Open examples hub</${Link}>',
      render: () => html`<${Link} to="/demo/examples">Open examples hub &rarr;</${Link}>`
    },
    {
      id: 'card', name: 'Card', category: 'Layout', icon: 'square-dashed', studio: 'card', props: 'variant, interactive',
      note: 'Base surface with concentric radius and hover treatment.',
      code: '<${Card} interactive>...</${Card}>',
      render: () => html`<div class="p-3 rounded-lg bg-black border border-sand-border text-xs text-sand-secondary">Nested content on the card surface.</div>`
    },
    {
      id: 'page-head', name: 'Page head', category: 'Layout', icon: 'heading', studio: 'card', props: 'eyebrow, title, description',
      note: 'Breadcrumb, title and description in one block.',
      code: '<${PageHead} eyebrow="Index" title="Page title" description="Summary" />',
      render: () => html`<div class="space-y-1"><div class="text-[10px] text-sand-muted">Overview / Element index</div><div class="text-sm font-bold text-white">Page title</div><p class="text-[11px] text-sand-secondary">A short page summary.</p></div>`
    },
    {
      id: 'section-title', name: 'Section title', category: 'Layout', icon: 'layers', studio: 'card', props: 'title, hint, icon',
      note: 'Group heading with an optional hint and action.',
      code: '<${SectionTitle} title="Section" hint="A short hint" icon="layers" />',
      render: () => html`<${SectionTitle} title="Section" hint="A short hint" icon="layers" />`
    },
    {
      id: 'stat-tile', name: 'Stat tile', category: 'Data', icon: 'chart-no-axes-column-increasing', studio: 'card', props: 'label, value, icon, accent',
      note: 'Label and value in a compact metric tile.',
      code: '<${StatTile} label="Elements" value="43" icon="layout-grid" />',
      render: () => html`<${StatTile} label="Elements" value="43" icon="layout-grid" accent="petal" />`
    },
    {
      id: 'status-badge', name: 'Status badge', category: 'Data', icon: 'badge-check', studio: 'badge', props: 'status, tone',
      note: 'Idea pipeline state with semantic tones.',
      code: '<${StatusBadge} status="demo" tone="info" />',
      render: () => html`<${StatusBadge} status="demo" />`
    },
    {
      id: 'switch', name: 'Switch', category: 'Forms', icon: 'toggle-right', studio: 'switch', props: 'checked, label, disabled',
      note: 'Binary setting with keyboard-accessible role.',
      code: '<${Switch} checked=${enabled} label="Enabled" onChange=${setEnabled} />',
      render: () => html`<div class="flex items-center gap-3"><${Switch} checked=${toggle} onChange=${setToggle} label="Enabled" /><span class="text-xs text-sand-secondary">${toggle ? 'On' : 'Off'}</span></div>`
    },
    {
      id: 'progress', name: 'Progress', category: 'Feedback', icon: 'chart-no-axes-column-increasing', studio: 'progress', props: 'value, label, variant',
      note: 'Determinate bar driven by a live range control.',
      code: '<${Progress} value=${value} label="Completion" />',
      render: () => html`<div class="w-full max-w-sm"><${Progress} value=${range} label="Completion" /></div>`
    },
    {
      id: 'code-block', name: 'Code block', category: 'Basics', icon: 'file-code-2', studio: 'button', props: 'code, filename, language',
      note: 'Copyable source text with a language label.',
      code: '<${CodeBlock} code="--theme-primary: var(--theme-primary);" />',
      render: () => html`<div class="w-full max-w-sm"><${CodeBlock} id="token" code="--theme-primary: var(--theme-primary);" /></div>`
    },
    {
      id: 'empty-state', name: 'Empty state', category: 'Feedback', icon: 'inbox', studio: 'card', props: 'title, description, icon',
      note: 'No-content placeholder with matching spacing.',
      code: '<${EmptyState} title="No items" description="Nothing to show yet." />',
      render: () => html`<${EmptyState} title="No items" description="Nothing to show yet." />`
    },
    {
      id: 'text-input', name: 'Text input', category: 'Forms', icon: 'text-cursor-input', studio: 'input', props: 'value, placeholder, disabled',
      note: 'Single-line field using the shared sand-input class.',
      code: '<input class="sand-input" value=${value} onInput=${handleInput} />',
      render: () => html`<input placeholder="Type a value" class="sand-input w-full max-w-xs" aria-label="Gallery text input" />`
    },
    {
      id: 'textarea', name: 'Textarea', category: 'Forms', icon: 'align-left', studio: 'input', props: 'rows, maxlength, value',
      note: 'Multi-line field for longer user content.',
      code: '<textarea class="sand-textarea" rows="3" maxlength="400" />',
      render: () => html`<textarea rows="2" placeholder="Describe an idea" maxlength="400" class="sand-textarea w-full max-w-xs" aria-label="Gallery textarea"></textarea>`
    },
    {
      id: 'select', name: 'Select', category: 'Forms', icon: 'list', studio: 'combobox', props: 'options, value',
      note: 'Choice from a short list of options.',
      code: '<select class="sand-select"><option>OLED black</option></select>',
      render: () => html`<select class="sand-select w-full max-w-xs" aria-label="Gallery select"><option>OLED black</option><option>Elevated graphite</option></select>`
    },
    {
      id: 'checkbox', name: 'Checkbox', category: 'Forms', icon: 'square-check', studio: 'switch', props: 'checked, label',
      note: 'Independent boolean choice with a native control.',
      code: '<input type="checkbox" checked=${checked} onChange=${toggle} />',
      render: () => html`<label class="flex items-center gap-2 text-xs text-sand-secondary cursor-pointer"><input type="checkbox" class="sand-check" checked=${checked} onChange=${event => setChecked(event.currentTarget.checked)} />Notify me</label>`
    },
    {
      id: 'range', name: 'Range', category: 'Forms', icon: 'sliders-horizontal', studio: 'progress', props: 'min, max, value',
      note: 'Continuous value control; drives the progress specimen.',
      code: '<input type="range" min="0" max="100" value=${value} />',
      render: () => html`<div class="w-full max-w-xs"><input type="range" min="0" max="100" value=${range} onInput=${event => setRange(Number(event.currentTarget.value))} class="sand-range w-full" aria-label="Gallery range" /></div>`
    },
    {
      id: 'tabs', name: 'Tabs', category: 'Actions', icon: 'panels-top-left', studio: 'button', props: 'items, value, onChange',
      note: 'Switch between two views without a page reload.',
      code: '<${Tabs} items=${items} value=${tab} onChange=${setTab} />',
      render: () => html`<div class="space-y-2"><div class="sand-tabs">${['Overview', 'Activity'].map(item => html`<button key=${item} class=${'sand-tab ' + (tab === item ? 'active' : '')} onClick=${() => setTab(item)}>${item}</button>`)}</div><p class="text-[11px] text-sand-muted">${tab}</p></div>`
    },
    {
      id: 'chip', name: 'Chip', category: 'Data', icon: 'tag', studio: 'pill', props: 'label, removable',
      note: 'Small removable label with an accent treatment.',
      code: '<span class="sand-chip sand-chip-accent">Petal</span>',
      render: () => html`<span class="sand-chip sand-chip-accent">Petal<button class="sand-chip-remove" title="Remove chip" aria-label="Remove chip" onClick=${() => toast('Chip removed', 'sky')}>x</button></span>`
    },
    {
      id: 'avatar', name: 'Avatar', category: 'Data', icon: 'user-round', studio: 'avatar', props: 'initials, size, presence',
      note: 'Identity marker with a presence dot.',
      code: '<span class="sand-avatar sand-avatar-md theme-bg-primary">SU</span>',
      render: () => html`<div class="flex items-center gap-3"><span class="sand-avatar sand-avatar-md theme-bg-primary">SU<span class="sand-presence online"></span></span><span class="text-xs text-sand-secondary">Online now</span></div>`
    },
    {
      id: 'divider', name: 'Divider', category: 'Layout', icon: 'minus', studio: 'card', props: 'orientation',
      note: 'Horizontal separator between content groups.',
      code: '<div class="sand-divider"></div>',
      render: () => html`<div class="space-y-3 w-full max-w-xs"><div class="text-[11px] text-sand-muted">Above</div><div class="sand-divider"></div><div class="text-[11px] text-sand-muted">Below</div></div>`
    },
    {
      id: 'alert', name: 'Alert', category: 'Feedback', icon: 'triangle-alert', studio: 'alert', props: 'title, body, tone',
      note: 'Informational banner for palette feedback.',
      code: '<${Alert} title="Palette applied" tone="info" />',
      render: () => html`<div class="sand-alert sand-alert-info w-full max-w-sm"><span class="theme-text-primary">i</span><div><strong class="text-white text-xs">Palette applied</strong><p class="text-[11px] text-sand-secondary">Theme variables changed.</p></div></div>`
    },
    {
      id: 'skeleton', name: 'Skeleton', category: 'Feedback', icon: 'loader-circle', studio: 'progress', props: 'width, height',
      note: 'Loading placeholder for text lines.',
      code: '<div class="sand-skeleton h-3 w-3/5"></div>',
      render: () => html`<div class="space-y-2 w-full max-w-xs"><div class="sand-skeleton h-3 w-3/5"></div><div class="sand-skeleton h-3 w-4/5"></div></div>`
    },
    {
      id: 'progress-ring', name: 'Progress ring', category: 'Feedback', icon: 'circle-dashed', studio: 'progress', props: '--value',
      note: 'Circular metric following the active theme.',
      code: '<div class="sand-ring" style="--value:72"><span>72%</span></div>',
      render: () => html`<div class="sand-ring" style=${'--value:' + range}><span>${range}%</span></div>`
    },
    {
      id: 'spinner', name: 'Spinner', category: 'Feedback', icon: 'loader', studio: 'spinner', props: 'pattern, size, speed, color',
      note: 'Ten animated patterns. Choose one below, then tune it in Studio.',
      code: '<${Spinner} pattern="' + spinnerPattern + '" size="lg" speed="fast" color="#efbcd5" />',
      render: () => html`
        <div class="flex flex-col items-center gap-4 w-full">
          <${Spinner} pattern=${spinnerPattern} size="lg" speed="fast" color="#efbcd5" label="Loading" />
          <div class="flex flex-wrap justify-center gap-1.5" role="group" aria-label="Spinner pattern">
            ${SPINNER_PATTERNS.slice(0, 6).map(item => html`
              <button
                key=${item.value}
                type="button"
                class=${'sand-pill-button ' + (spinnerPattern === item.value ? 'active' : '')}
                aria-pressed=${spinnerPattern === item.value ? 'true' : 'false'}
                title=${item.description}
                onClick=${() => setSpinnerPattern(item.value)}
              >${item.value}</button>
            `)}
          </div>
        </div>
      `
    },
    {
      id: 'tooltip', name: 'Tooltip', category: 'Overlays', icon: 'message-circle', studio: 'card', props: 'content, label',
      note: 'Hover or focus hint attached to a target.',
      code: '<${Tooltip} content="A short explanation."><button>Target</button></${Tooltip}>',
      render: () => html`<span class="sand-tooltip"><button class="sand-btn">Target</button><span class="sand-tooltip-content">A short explanation.</span></span>`
    },
    {
      id: 'file-tile', name: 'File tile', category: 'Data', icon: 'file-code', studio: 'card', props: 'name, description',
      note: 'File row with an icon and source label.',
      code: '<div class="sand-file-tile">app.js</div>',
      render: () => html`<div class="sand-file-tile w-full max-w-sm"><div class="sand-icon-box lavender"><${Icon} name="file-code" class="w-4 h-4" /></div><div class="flex-1"><div class="text-xs font-semibold text-white">app.js</div><div class="text-[10.5px] text-sand-muted">SPA entry point</div></div></div>`
    },
    {
      id: 'keyboard-key', name: 'Keyboard key', category: 'Basics', icon: 'keyboard', studio: 'button', props: 'children',
      note: 'Shortcut label using the sand-kbd class.',
      code: '<span class="sand-kbd">Ctrl</span><span class="sand-kbd">K</span>',
      render: () => html`<div class="flex items-center gap-1.5"><span class="sand-kbd">Ctrl</span><span class="sand-kbd">K</span></div>`
    },
    {
      id: 'breadcrumb', name: 'Breadcrumb', category: 'Basics', icon: 'chevrons-right', studio: 'card', props: 'items',
      note: 'Hierarchy path with a current-page marker.',
      code: '<nav aria-label="Breadcrumb">Overview / Index</nav>',
      render: () => html`<div class="flex items-center gap-2 text-[11px] text-sand-muted"><${Link} to="/">Overview</${Link}><span>/</span><span class="theme-text-primary">Index</span></div>`
    },
    {
      id: 'steps', name: 'Steps', category: 'Actions', icon: 'list-ordered', studio: 'button', props: 'current, total',
      note: 'Ordered progress through a short workflow.',
      code: '<span class="sand-step done">1</span>',
      render: () => html`<div class="flex items-center gap-2"><span class="sand-step done">1</span><span class="w-6 h-px bg-sand-border"></span><span class="sand-step">2</span></div>`
    },
    {
      id: 'pagination', name: 'Pagination', category: 'Actions', icon: 'chevrons-left-right', studio: 'button', props: 'page, total',
      note: 'Move between pages with disabled end states.',
      code: '<button class="sand-btn sand-btn-sm" disabled=${atStart}>Prev</button>',
      render: () => html`<div class="flex items-center gap-2"><button class="sand-btn sand-btn-sm" disabled=${page === 1} onClick=${() => setPage(page - 1)}>Prev</button><span class="text-[11px] font-mono text-sand-secondary">${page}/4</span><button class="sand-btn sand-btn-sm" disabled=${page === 4} onClick=${() => setPage(page + 1)}>Next</button></div>`
    },
    {
      id: 'popover', name: 'Popover', category: 'Overlays', icon: 'panel-top', studio: 'card', props: 'open, anchor',
      note: 'Small anchored menu toggled in local state.',
      code: '<div class="relative"><button>Menu</button>${open ? panel : null}</div>',
      render: () => html`<div class="relative"><button class="sand-btn" onClick=${() => setPopover(!popover)}>Menu</button>${popover ? html`<div class="absolute left-0 z-20 mt-2 w-40 p-2 rounded-xl bg-sand-elevated border border-sand-border text-xs text-sand-secondary">Popover content</div>` : null}</div>`
    },
    {
      id: 'dialog', name: 'Dialog trigger', category: 'Overlays', icon: 'app-window', studio: 'card', props: 'open, title',
      note: 'Custom modal surface with a backdrop close.',
      code: '<${Modal} open=${open} title="Dialog surface">...</${Modal}>',
      render: () => html`<${Button} onClick=${() => setModal(true)}>Open dialog</${Button}>`
    },
    {
      id: 'toast', name: 'Toast trigger', category: 'Feedback', icon: 'bell-ring', studio: 'button', props: 'message, accent',
      note: 'Non-blocking notice through showToast.',
      code: 'window.showToast("Saved without leaving the page", "mint")',
      render: () => html`<${Button} onClick=${() => toast('Saved without leaving the page')}>Show toast</${Button}>`
    },
    {
      id: 'search-field', name: 'Search field', category: 'Forms', icon: 'search', studio: 'input', props: 'value, placeholder',
      note: 'Query input with a clear control.',
      code: '<input value=${query} placeholder="Search" onInput=${handleSearch} />',
      render: () => html`<div class="flex gap-2 w-full max-w-sm"><input value=${query} onInput=${event => setQuery(event.currentTarget.value)} placeholder="Search" class="sand-input flex-1" aria-label="Gallery search" /><button class="sand-btn sand-btn-sm" onClick=${() => { setQuery(''); toast('Search cleared', 'sky'); }}>Clear</button></div>`
    },
    {
      id: 'notification-dot', name: 'Notification dot', category: 'Feedback', icon: 'circle', studio: 'badge', props: 'count',
      note: 'Unread indicator for activity feeds.',
      code: '<span class="sand-notification-dot"></span>',
      render: () => html`<div class="flex items-center gap-2 text-xs text-sand-secondary"><span class="sand-notification-dot"></span>New activity</div>`
    },
    {
      id: 'rating', name: 'Rating', category: 'Actions', icon: 'star', studio: 'button', props: 'value, max, splits',
      note: 'Star selection with live feedback and selectable split steps.',
      code: () => '<${Rating} value={' + formatRating(rating) + '} max={5} splits={' + ratingSplits + '} onChange={setRating} />',
      render: () => html`
        <div class="w-full max-w-sm space-y-2">
          <${Rating}
            value=${rating}
            max=${5}
            splits=${ratingSplits}
            label="Rating"
            onChange=${next => { setRating(next); toast('Rated ' + formatRating(next), 'butter'); }}
          />
          <div class="flex flex-wrap items-center gap-2 text-[10px] text-sand-secondary">
            <label for=${ratingSplitsId}>Star splits</label>
            <select
              id=${ratingSplitsId}
              value=${ratingSplits}
              class="bg-black border border-sand-border rounded-lg px-2 py-1 text-[10px] text-white"
              onChange=${event => {
                const parts = Number(event.currentTarget.value);
                setRatingSplits(parts);
                setRating(Math.round(rating * parts) / parts);
              }}
            >
              <option value="1">Whole</option>
              <option value="2">Halves</option>
              <option value="4">Quarters</option>
            </select>
          </div>
        </div>
      `
    },
    {
      id: 'accordion', name: 'Accordion', category: 'Actions', icon: 'chevrons-up-down', studio: 'card', props: 'open, title',
      note: 'Expandable detail panel.',
      code: '<button aria-expanded=${open}>Details</button>',
      render: () => html`<div class="rounded-xl bg-black border border-sand-border overflow-hidden w-full max-w-sm"><button type="button" class="w-full text-left px-3 py-2 text-xs text-white flex items-center justify-between" aria-expanded=${expanded} onClick=${() => setExpanded(!expanded)}>Details<${Icon} name=${expanded ? 'chevron-up' : 'chevron-down'} class="w-3.5 h-3.5" /></button>${expanded ? html`<p class="px-3 pb-3 text-[11px] text-sand-secondary">Accordion body content.</p>` : null}</div>`
    },
    {
      id: 'timeline', name: 'Timeline', category: 'Data', icon: 'git-commit-horizontal', studio: 'card', props: 'events',
      note: 'Ordered events with status dots.',
      code: '<div class="sand-timeline">...</div>',
      render: () => html`<div class="space-y-2 text-[11px] text-sand-secondary w-full max-w-xs"><div class="flex items-center gap-2"><span class="sand-notification-dot"></span>Submitted</div><div class="flex items-center gap-2"><span class="w-1.5 h-1.5 rounded-full bg-sand-muted"></span>Under review</div></div>`
    },
    {
      id: 'swatch', name: 'Swatch', category: 'Data', icon: 'palette', studio: 'color', props: 'token, color',
      note: 'Theme token sample using the active palette.',
      code: '<span style="background:var(--theme-primary)"></span>',
      render: () => html`<div class="flex items-center gap-3"><span class="w-10 h-10 rounded-xl border border-sand-border theme-bg-primary"></span><code class="text-[10.5px] font-mono text-sand-muted">--theme-primary</code></div>`
    },
    {
      id: 'media-tile', name: 'Media tile', category: 'Data', icon: 'image', studio: 'card', props: 'source, ratio',
      note: 'Gradient image placeholder for media grids.',
      code: '<div class="theme-card-gradient h-20 rounded-xl"></div>',
      render: () => html`<div class="h-20 w-full max-w-xs rounded-xl theme-card-gradient flex items-center justify-center"><${Icon} name="image" class="w-6 h-6" /></div>`
    },
    {
      id: 'list-row', name: 'List row', category: 'Data', icon: 'list', studio: 'datatable', props: 'avatar, title, meta',
      note: 'Compact record for dense lists and feeds.',
      code: '<div class="sand-file-tile">Mint Kit</div>',
      render: () => html`<div class="flex items-center gap-3 p-3 rounded-xl bg-black border border-sand-border w-full max-w-sm"><span class="sand-avatar sand-avatar-sm sand-icon-box mint">MK</span><div class="flex-1"><div class="text-xs font-semibold text-white">Mint Kit</div><div class="text-[10.5px] text-sand-muted">Component review</div></div><span class="text-[10px] font-mono text-sand-muted">Now</span></div>`
    }
  ];

  const categories = ['All'].concat(Array.from(new Set(elements.map(item => item.category))));
  const needle = query.trim().toLowerCase();
  const filtered = elements.filter(item => {
    const matchesCategory = category === 'All' || item.category === category;
    const haystack = [item.name, item.note, item.category, item.props].join(' ').toLowerCase();
    return matchesCategory && (!needle || haystack.includes(needle));
  });

  useIcons([query, category, view, pill, toggle, tab, popover, modal, checked, rating, page, expanded, filtered.length]);

  const copyItem = item => {
    const code = typeof item.code === 'function' ? item.code() : item.code;
    const ok = window.safeCopy ? window.safeCopy(code) : false;
    toast(ok ? 'Copied ' + item.name + ' snippet' : 'Copy failed. Select the snippet in Studio instead.', ok ? 'mint' : 'magenta');
  };

  const jumpTo = id => {
    setCategory('All');
    setQuery('');
    window.setTimeout(() => {
      const target = document.getElementById('el-' + id);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 40);
  };

  return html`
    <div class="spa-page space-y-7">
      <${PageHead}
        eyebrow="Element Index"
        title="Every Element"
        description="One instance of each sandUI building block. Search the index, switch views, inspect props, copy a snippet or continue in Studio."
        icon="layout-grid"
      />

      ${galleryMap}

      <${Card} class="space-y-4 p-4 sm:p-5">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <label class="relative block w-full lg:max-w-sm">
            <${Icon} name="search" class="w-4 h-4 absolute left-3 top-3 text-sand-muted" />
            <input value=${query} onInput=${event => setQuery(event.currentTarget.value)} placeholder="Search by name, category or props..." class="sand-input pl-9" aria-label="Search every element" />
          </label>
          <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Gallery view">
            ${['grid', 'list', 'compact'].map(mode => html`<${PillButton} key=${mode} active=${view === mode} onClick=${() => setView(mode)}>${mode[0].toUpperCase() + mode.slice(1)}</${PillButton}>`)}
          </div>
        </div>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Element categories">
          ${categories.map(item => html`<${PillButton} key=${item} active=${category === item} onClick=${() => setCategory(item)}>${item}</${PillButton}>`)}
        </div>
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-[11px]">
          <span class="text-sand-secondary"><span class="font-mono text-white">${filtered.length}</span> of ${elements.length} elements</span>
          <span class="text-sand-muted">Quick jump:</span>
          ${['button', 'switch', 'progress', 'dialog', 'datatable'].map(id => {
            const label = elements.find(item => item.id === id);
            return html`<button key=${id} type="button" class="theme-text-primary hover:underline" onClick=${() => jumpTo(id)}>${label ? label.name : id}</button>`;
          })}
        </div>
      </${Card}>

      ${filtered.length === 0 ? html`
        <${Card}><${EmptyState} title="No elements found" description="Try another search term or category." icon="search-x" action=${html`<${Button} size="sm" onClick=${() => { setQuery(''); setCategory('All'); }}>Reset filters</${Button}>`} /></${Card}>
      ` : null}

      <div id="element-grid" class=${'grid gap-4 sm:gap-5 ' + (view === 'grid' ? 'grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 ' : 'grid-cols-1 ') + (view === 'list' ? 'sand-gallery-list' : '') + (view === 'compact' ? 'sand-gallery-compact' : '')}>
        ${filtered.map(item => html`<${SpecimenCard} key=${item.id} item=${item} view=${view} onCopy=${copyItem} />`)}
      </div>

      ${modal ? html`
        <div ref=${dialogRef} class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onMouseDown=${() => setModal(false)} role="presentation">
          <div class="sand-card p-6 w-full max-w-md space-y-4" role="dialog" aria-modal="true" aria-labelledby=${dialogId + '-title'} tabindex="-1" onMouseDown=${event => event.stopPropagation()}>
            <h2 id=${dialogId + '-title'} class="text-lg font-bold text-white">Dialog surface</h2>
            <p class="text-xs text-sand-secondary">One modal instance, closed with a button, Escape or the backdrop.</p>
            <div class="flex justify-end gap-2"><${Button} onClick=${() => setModal(false)}>Cancel</${Button}><${Button} variant="primary" onClick=${() => { setModal(false); toast('Dialog confirmed'); }}>Confirm</${Button}></div>
          </div>
        </div>
      ` : null}
    </div>
  `;
}
