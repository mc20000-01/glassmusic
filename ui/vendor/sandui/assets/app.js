/* sandUI Preact SPA entry point. No build step: htm + Preact from esm.sh. */
import { h, render } from 'https://esm.sh/preact@10.26.4';
import { useState, useEffect, useRef } from 'https://esm.sh/preact@10.26.4/hooks';
import { html, Icon, Link, Button, refreshIcons } from './app-pages/shared.js';
import { useDialogFocus } from './app-pages/overlay.js';
import { CommandPalette } from './app-pages/ui-kit.js';
import { OverviewPage } from './app-pages/overview.js';
import { DevicesPage, AppsPage, AccountPage, PrimitivesPage, ExamplesPage, MoreDemosPage, IdeaDemoPage, LegacyPage } from './app-pages/basic.js';
import { ComponentsPage } from './app-pages/components.js';
import { NavigationDemo, DashboardDemo, FilesDemo, SettingsDemo, ProfileDemo, MediaDemo, ChatDemo, KanbanDemo } from './app-pages/demos.js';
import { IdeasPage, AdminPage } from './app-pages/ideas-admin.js';
import { ButtonsExample, CardsExample, FormsExample, DataExample, FeedbackExample } from './app-pages/examples.js';
import { ToolkitPage } from './app-pages/toolkit.js';
import { StudioPage } from './app-pages/studio.js';
import { WebElementsPage } from './app-pages/web-elements.js';
import { ElementsPage } from './app-pages/elements.js';
import { EverythingPage } from './app-pages/everything.js';
import { IdeaToolbarsPage } from './app-pages/idea-toolbars.js';

const ALIASES = {
  home: 'overview',
  overview: 'overview',
  index: 'overview',
  full: 'legacy',
  monolith: 'legacy',
  gallery: 'examples',
  examples: 'examples',
  ideas: 'ideas',
  admin: 'admin',
  toolkit: 'toolkit',
  utils: 'toolkit',
  studio: 'studio',
  builder: 'studio',
  'web-elements': 'web-elements',
  'html-elements': 'web-elements',
  'custom-elements': 'web-elements',
  elements: 'elements',
  ui: 'elements',
  everything: 'everything',
  all: 'everything',
  demos: 'more-demos',
  'more-demos': 'more-demos',
  'idea-demo': 'idea-demo',
  'idea-toolbars': 'idea-toolbars',
  'toolbar-groups': 'idea-toolbars',
  navigation: 'demo-navigation',
  dashboard: 'demo-dashboard',
  files: 'demo-files',
  settings: 'demo-settings',
  profile: 'demo-profile',
  media: 'demo-media',
  chat: 'demo-chat',
  kanban: 'demo-kanban',
  buttons: 'example-buttons',
  cards: 'example-cards',
  forms: 'example-forms',
  data: 'example-data',
  feedback: 'example-feedback'
};

const PAGES = {
  overview: { label: 'Overview', icon: 'compass', component: OverviewPage, top: true },
  devices: { label: 'Devices & Nodes', icon: 'server', component: DevicesPage, top: true },
  apps: { label: 'App Shelf', icon: 'folder-kanban', component: AppsPage, top: true },
  account: { label: 'Account & Feed', icon: 'credit-card', component: AccountPage, top: true },
  primitives: { label: 'Primitives', icon: 'sliders-horizontal', component: PrimitivesPage, top: true },
  components: { label: 'Components', icon: 'blocks', component: ComponentsPage, top: true },
  elements: { label: 'More Elements', icon: 'shapes', component: ElementsPage, top: true },
  toolkit: { label: 'Toolkit', icon: 'wrench', component: ToolkitPage, top: true },
  studio: { label: 'Studio', icon: 'wand-sparkles', component: StudioPage, top: true },
  'web-elements': { label: 'HTML Elements', icon: 'code-xml', component: WebElementsPage, top: true },
  everything: { label: 'Every Element', icon: 'layout-grid', component: EverythingPage },
  examples: { label: 'Examples', icon: 'shapes', component: ExamplesPage, top: true },
  'more-demos': { label: 'More Demos', icon: 'gallery-vertical-end', component: MoreDemosPage },
  ideas: { label: 'Ideas', icon: 'lightbulb', component: IdeasPage },
  admin: { label: 'Admin', icon: 'shield-check', component: AdminPage },
  legacy: { label: 'Original Demo', icon: 'file-code', component: LegacyPage },
  'idea-demo': { label: 'Idea Demo', icon: 'lightbulb', component: IdeaDemoPage },
  'idea-toolbars': { label: 'Toolbar Groups', icon: 'panel-top', component: IdeaToolbarsPage },
  'example-buttons': { label: 'Buttons & Controls', icon: 'mouse-pointer-click', component: ButtonsExample },
  'example-cards': { label: 'Cards & Containers', icon: 'layout-panel-top', component: CardsExample },
  'example-forms': { label: 'Forms & Inputs', icon: 'text-cursor-input', component: FormsExample },
  'example-data': { label: 'Data Display', icon: 'table-2', component: DataExample },
  'example-feedback': { label: 'Feedback States', icon: 'bell-ring', component: FeedbackExample },
  'demo-navigation': { label: 'Navigation Demo', icon: 'panel-left', component: NavigationDemo },
  'demo-dashboard': { label: 'Dashboard Demo', icon: 'layout-dashboard', component: DashboardDemo },
  'demo-files': { label: 'File Browser Demo', icon: 'folder-open', component: FilesDemo },
  'demo-settings': { label: 'Settings Demo', icon: 'settings-2', component: SettingsDemo },
  'demo-profile': { label: 'Profile Demo', icon: 'user-round', component: ProfileDemo },
  'demo-media': { label: 'Media Grid Demo', icon: 'images', component: MediaDemo },
  'demo-chat': { label: 'Messaging Demo', icon: 'message-square', component: ChatDemo },
  'demo-kanban': { label: 'Kanban Demo', icon: 'kanban-square', component: KanbanDemo }
};

const GROUPS = [
  { label: 'Build', keys: ['toolkit', 'studio', 'web-elements', 'elements', 'everything', 'primitives', 'components'] },
  { label: 'Workspace', keys: ['overview', 'devices', 'apps', 'account'] },
  { label: 'Patterns', keys: ['examples', 'example-buttons', 'example-cards', 'example-forms', 'example-data', 'example-feedback'] },
  { label: 'Screens', keys: ['more-demos', 'demo-navigation', 'demo-dashboard', 'demo-files', 'demo-settings', 'demo-profile', 'demo-media', 'demo-chat', 'demo-kanban'] },
  { label: 'Community', keys: ['ideas', 'idea-toolbars', 'admin', 'legacy'] }
];

function routeFromPath() {
  const pathname = decodeURIComponent(window.location.pathname || '/');
  if (pathname === '/' || pathname === '/index.html' || pathname === '/app.html' || pathname === '/demo' || pathname === '/demo/') return 'overview';
  if (pathname.startsWith('/demo/')) {
    const slug = pathname.slice('/demo/'.length).replace(/\.html$/, '').replace(/\/+$/, '');
    return ALIASES[slug] || slug;
  }
  return 'overview';
}

function hrefFor(key) {
  return key === 'overview' ? '/' : '/demo/' + key;
}

function navigate(to) {
  const target = to || '/';
  const current = window.location.pathname + window.location.search + window.location.hash;
  if (current !== target) {
    window.history.pushState({}, '', target);
  }
  window.dispatchEvent(new CustomEvent('sandui:navigate'));
}

window.sandNavigate = navigate;

function readTheme() {
  const key = window.activePaletteKey || 'petal';
  const palettes = window.themePalettes || {};
  return { key, palette: palettes[key] || palettes.petal || { name: 'Default', primary: '#efbcd5' } };
}

function useThemeState() {
  const [theme, setTheme] = useState(readTheme);
  useEffect(() => {
    const update = event => setTheme({ key: event.detail.key, palette: event.detail.palette });
    window.addEventListener('sand:themechange', update);
    return () => window.removeEventListener('sand:themechange', update);
  }, []);
  return theme;
}

function NotFoundPage({ keyName }) {
  return html`
    <div class="spa-page space-y-8">
      <div class="sand-card p-8 space-y-4 text-center">
        <div class="sand-icon-box petal w-12 h-12 rounded-2xl flex items-center justify-center mx-auto"><${Icon} name="search-x" class="w-6 h-6" /></div>
        <h1 class="text-2xl font-bold text-white">Page not found</h1>
        <p class="text-xs text-sand-secondary">No Preact page is registered for <span class="font-mono text-white">${keyName}</span>.</p>
        <div class="flex justify-center gap-3 text-xs"><${Link} to="/">Overview &rarr;</${Link}><${Link} to="/demo/components" class="text-sand-secondary hover:text-white">Components &rarr;</${Link}></div>
      </div>
    </div>
  `;
}

function Header({ route, theme, menuOpen, commandOpen, onPalette, onOpenMenu, onOpenCommand }) {
  const topKeys = Object.keys(PAGES).filter(key => PAGES[key].top);
  const paletteKeys = ['petal', 'mint', 'sky', 'butter'];
  return html`
    <header class="sticky top-0 z-40 bg-black/80 backdrop-blur-xl border-b border-sand-border">
      <div class="max-w-[1380px] w-full mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-3">
        <div class="flex items-center gap-2 min-w-0">
          <button
            type="button"
            class="md:hidden w-9 h-9 rounded-lg border border-sand-border text-sand-secondary hover:text-white flex items-center justify-center"
            aria-label="Open navigation menu"
            aria-expanded=${menuOpen ? 'true' : 'false'}
            aria-controls="sand-mobile-navigation"
            onClick=${onOpenMenu}
          ><${Icon} name="menu" class="w-5 h-5" /></button>
          <a href="/" onClick=${event => { event.preventDefault(); navigate('/'); }} class="flex items-center gap-2.5 flex-shrink-0">
            <span class="w-9 h-9 rounded-xl theme-bg-primary flex items-center justify-center text-black"><${Icon} name="layers" class="w-5 h-5" /></span>
            <span class="text-sm font-extrabold tracking-tight text-white">sandUI<span class="theme-text-primary">.</span></span>
            <span class="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-sand-pill border border-sand-border text-[10px] font-mono text-sand-muted">Preact</span>
          </a>
        </div>

        <nav class="hidden lg:flex items-center gap-0.5 overflow-x-auto" aria-label="Primary navigation">
          ${topKeys.map(key => html`
            <a key=${key} href=${hrefFor(key)} onClick=${event => { event.preventDefault(); navigate(hrefFor(key)); }} aria-current=${route === key ? 'page' : null} class=${'whitespace-nowrap px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition ' + (route === key ? 'bg-sand-pill text-white' : 'text-sand-secondary hover:text-white')}>${PAGES[key].label}</a>
          `)}
        </nav>

        <div class="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick=${onOpenCommand}
            class="hidden md:flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-sand-surface border border-sand-border text-[11px] text-sand-secondary hover:text-white transition"
            aria-label="Open command palette"
            aria-expanded=${commandOpen ? 'true' : 'false'}
            aria-haspopup="dialog"
          >
            <${Icon} name="search" class="w-3.5 h-3.5" /><span class="hidden xl:inline">Search</span>
            <kbd class="hidden xl:inline text-[9px] font-mono text-sand-muted border border-sand-border rounded px-1">Ctrl K</kbd>
          </button>
          <div class="hidden sm:flex items-center gap-1 p-1 rounded-xl bg-sand-surface border border-sand-border" role="group" aria-label="Theme palette">
            ${paletteKeys.map(key => {
              const item = (window.themePalettes || {})[key] || {};
              return html`
                <button
                  key=${key}
                  type="button"
                  title=${item.name || key}
                  aria-label=${'Use ' + (item.name || key) + ' theme'}
                  aria-pressed=${theme.key === key ? 'true' : 'false'}
                  data-theme-btn=${key}
                  onClick=${() => onPalette(key)}
                  class=${'w-6 h-6 rounded-lg border transition cursor-pointer ' + (theme.key === key ? 'border-white scale-110' : 'border-transparent hover:border-sand-borderHover')}
                  style=${'background:' + item.primary}
                ></button>
              `;
            })}
          </div>
          <${Link} to="/demo/ideas" class="hidden sm:inline-flex px-3 py-1.5 rounded-lg text-xs font-semibold theme-bg-primary hover:brightness-105 transition">Ideas</${Link}>
          <${Link} to="/demo/admin" class="hidden lg:inline-flex px-3 py-1.5 rounded-lg text-xs font-semibold bg-sand-surface border border-sand-border text-sand-secondary hover:text-white transition">Admin</${Link}>
        </div>
      </div>
    </header>
  `;
}

function MobileDrawer({ open, onClose, route, theme, onPalette }) {
  const rootRef = useRef(null);
  useDialogFocus(open, rootRef, onClose);

  if (!open) return null;
  const paletteKeys = ['petal', 'mint', 'sky', 'butter', 'custom'];

  return html`
    <div ref=${rootRef} class="fixed inset-0 z-50 md:hidden" role="presentation">
      <div class="sand-drawer-backdrop" onClick=${onClose} aria-hidden="true"></div>
      <aside class="sand-mobile-drawer" role="dialog" aria-modal="true" aria-label="Navigation menu" tabindex="-1">
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2 text-sm font-extrabold text-white"><${Icon} name="layers" class="w-4 h-4 theme-text-primary" />sandUI</div>
          <button type="button" class="sand-chip-remove" aria-label="Close navigation menu" onClick=${onClose}><${Icon} name="x" class="w-4 h-4" /></button>
        </div>

        <nav id="sand-mobile-navigation" class="sand-drawer-nav" aria-label="Mobile navigation">
          ${GROUPS.map(group => html`
            <div key=${group.label} class="sand-drawer-group">
              <div class="px-3 pb-1 text-[10.5px] uppercase tracking-wide font-mono text-sand-muted">${group.label}</div>
              ${group.keys.filter(key => PAGES[key]).map(key => html`
                <a
                  key=${key}
                  href=${hrefFor(key)}
                  class=${'sand-drawer-link ' + (route === key ? 'active' : '')}
                  aria-current=${route === key ? 'page' : null}
                  onClick=${event => { event.preventDefault(); if (onClose) onClose(); navigate(hrefFor(key)); }}
                ><${Icon} name=${PAGES[key].icon} class="w-4 h-4" /><span>${PAGES[key].label}</span></a>
              `)}
            </div>
          `)}
        </nav>

        <div class="sand-card p-3 space-y-3">
          <div class="flex items-center justify-between text-[11px]">
            <span class="text-sand-muted">Active theme</span>
            <span class="font-semibold theme-text-primary" data-active-theme-label>${theme.palette.name}</span>
          </div>
          <div class="sand-theme-selector" role="group" aria-label="Choose theme">
            ${paletteKeys.map(key => {
              const item = (window.themePalettes || {})[key] || {};
              const color = key === 'custom' ? ((window.generatedTheme || {}).primary || theme.palette.primary) : item.primary;
              return html`
                <button
                  key=${key}
                  type="button"
                  class="sand-theme-option"
                  style=${'background:' + color}
                  title=${item.name || 'Custom theme'}
                  aria-label=${'Use ' + (item.name || 'custom') + ' theme'}
                  aria-pressed=${theme.key === key ? 'true' : 'false'}
                  data-theme-btn=${key}
                  onClick=${() => onPalette(key)}
                ></button>
              `;
            })}
          </div>
        </div>
      </aside>
    </div>
  `;
}

function Sidebar({ route, query, onQuery }) {
  const groups = GROUPS.map(group => Object.assign({}, group, {
    keys: group.keys.filter(key => PAGES[key] && PAGES[key].label.toLowerCase().includes(query.toLowerCase()))
  })).filter(group => group.keys.length);

  return html`
    <aside class="hidden md:flex flex-col justify-between gap-6 min-w-[240px]">
      <div class="space-y-5">
        <label class="block relative">
          <${Icon} name="search" class="w-4 h-4 absolute left-3 top-3 text-sand-muted" />
          <input value=${query} onInput=${event => onQuery(event.currentTarget.value)} placeholder="Search pages..." class="w-full bg-black border border-sand-border rounded-xl pl-9 pr-3 py-2.5 text-xs text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover transition" />
        </label>
        ${groups.map(group => html`
          <div key=${group.label} class="space-y-1">
            <div class="px-3 pb-1.5 text-[11.5px] font-medium text-sand-muted">${group.label}</div>
            ${group.keys.map(key => html`
              <a key=${key} href=${hrefFor(key)} onClick=${event => { event.preventDefault(); navigate(hrefFor(key)); }} class=${'sand-pill flex items-center gap-2.5 ' + (route === key ? 'active' : '')}>
                <${Icon} name=${PAGES[key].icon} class="w-4 h-4" /><span>${PAGES[key].label}</span>
              </a>
            `)}
          </div>
        `)}
      </div>

      <div class="sand-card p-4 space-y-2">
        <div class="text-[10.5px] uppercase tracking-wide font-mono theme-text-primary">Idea pipeline</div>
        <p class="text-[11px] text-sand-secondary leading-relaxed">Most ideas get a demo first. Approved ideas are implemented everywhere.</p>
        <${Link} to="/demo/ideas" class="text-[11px] theme-text-primary hover:underline">Submit an idea &rarr;</${Link}>
      </div>
    </aside>
  `;
}

function Footer() {
  const keys = ['overview', 'toolkit', 'studio', 'web-elements', 'everything', 'elements', 'components', 'examples', 'more-demos', 'ideas', 'admin'];
  return html`
    <footer class="max-w-[1380px] w-full mx-auto px-4 sm:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-xs text-sand-secondary">
      <div class="space-y-2">
        <div class="flex items-center gap-2 font-bold text-white text-sm"><${Icon} name="layers" class="w-4 h-4 theme-text-primary" /><span>sandUI</span></div>
        <p class="text-sand-muted">Preact powered OLED components. 2026 sandUI.</p>
      </div>
      <div class="flex flex-wrap gap-6">
        ${keys.map(key => html`<${Link} key=${key} to=${hrefFor(key)} class="hover:text-white transition">${PAGES[key].label}</${Link}>`)}
      </div>
    </footer>
  `;
}

function App() {
  const [route, setRoute] = useState(routeFromPath());
  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const mainRef = useRef(null);
  const theme = useThemeState();

  useEffect(() => {
    const update = () => {
      setRoute(routeFromPath());
      setMenuOpen(false);
      setCommandOpen(false);
      window.scrollTo({ top: 0, behavior: 'auto' });
      window.setTimeout(() => mainRef.current && mainRef.current.focus(), 0);
    };
    window.addEventListener('popstate', update);
    window.addEventListener('sandui:navigate', update);
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener('sandui:navigate', update);
    };
  }, []);

  useEffect(() => {
    const onKey = event => {
      const target = event.target;
      const typing = target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen(open => !open);
        return;
      }
      if (event.key === 'Escape' && commandOpen) setCommandOpen(false);
      if (event.key === '/' && !typing && !commandOpen && !menuOpen) {
        event.preventDefault();
        setCommandOpen(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [commandOpen, menuOpen]);

  useEffect(() => {
    refreshIcons();
  });

  const choosePalette = key => {
    if (window.setThemePalette) window.setThemePalette(key);
  };

  const commandItems = Object.keys(PAGES).map(key => ({
    label: PAGES[key].label,
    description: 'Open the ' + PAGES[key].label + ' page',
    icon: PAGES[key].icon,
    href: hrefFor(key),
    hint: key
  })).concat(['petal', 'mint', 'sky', 'butter'].map(key => ({
    label: 'Theme: ' + ((window.themePalettes || {})[key] || {}).name,
    description: 'Switch the whole interface to this palette',
    icon: 'palette',
    hint: 'theme',
    action: () => choosePalette(key)
  })));

  const page = PAGES[route];
  const PageComponent = page ? page.component : NotFoundPage;

  return html`
    <div class="min-h-screen flex flex-col bg-black text-white">
      <div id="toastContainer" role="status" aria-live="polite" aria-atomic="false" class="fixed bottom-5 right-5 z-[70] flex flex-col gap-2 pointer-events-none"></div>
      <${Header}
        route=${route}
        theme=${theme}
        menuOpen=${menuOpen}
        commandOpen=${commandOpen}
        onPalette=${choosePalette}
        onOpenMenu=${() => setMenuOpen(true)}
        onOpenCommand=${() => setCommandOpen(true)}
      />
      <${MobileDrawer}
        open=${menuOpen}
        onClose=${() => setMenuOpen(false)}
        route=${route}
        theme=${theme}
        onPalette=${choosePalette}
      />
      <${CommandPalette} open=${commandOpen} onClose=${() => setCommandOpen(false)} items=${commandItems} />
      <div class="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 grid grid-cols-1 md:grid-cols-[240px_1fr] gap-8 lg:gap-12">
        <${Sidebar} route=${route} query=${query} onQuery=${setQuery} />
        <main ref=${mainRef} tabindex="-1" class="min-w-0">
          <${PageComponent} key=${route} keyName=${route} />
        </main>
      </div>
      <${Footer} />
    </div>
  `;
}

render(html`<${App} />`, document.getElementById('app'));
