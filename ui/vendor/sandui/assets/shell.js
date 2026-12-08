/* ==========================================================================
   sandUI SHARED SHELL
   Renders the navigation header, sidebar and footer on every page so pages
   only need to provide their own <main> content and a page script.
   ========================================================================== */

const PRIMARY_NAV = [
  { key: 'overview', href: 'index.html', label: 'Overview', icon: 'compass' },
  { key: 'devices', href: 'devices.html', label: 'Devices & Nodes', icon: 'server' },
  { key: 'apps', href: 'apps.html', label: 'App Shelf', icon: 'folder-kanban' },
  { key: 'account', href: 'account.html', label: 'Account & Feed', icon: 'credit-card' },
  { key: 'primitives', href: 'primitives.html', label: 'Primitives', icon: 'sliders-horizontal' },
  { key: 'components', href: 'components.html', label: 'Components', icon: 'blocks' },
  { key: 'elements', href: 'elements.html', label: 'More Elements', icon: 'shapes', topNav: false },
  { key: 'toolkit', href: 'toolkit.html', label: 'Toolkit', icon: 'wrench', topNav: false },
  { key: 'studio', href: 'studio.html', label: 'Studio', icon: 'wand-sparkles', topNav: false },
  { key: 'web-elements', href: 'web-elements.html', label: 'HTML Elements', icon: 'code-xml', topNav: false },
  { key: 'everything', href: 'everything.html', label: 'Every Element', icon: 'layout-grid', topNav: false },
  { key: 'examples', href: 'examples.html', label: 'Examples', icon: 'shapes' },
  { key: 'more-demos', href: 'more-demos.html', label: 'More Demos', icon: 'gallery-vertical-end', topNav: false },
  { key: 'ideas', href: 'ideas.html', label: 'Ideas', icon: 'lightbulb', topNav: false },
  { key: 'admin', href: 'admin.html', label: 'Admin', icon: 'shield-check', topNav: false }
];

function currentPage() {
  return document.body.getAttribute('data-page') || 'overview';
}

function topNavLink(item, active) {
  const cls = active
    ? 'px-3 py-1.5 rounded-lg text-sm font-medium text-white bg-sand-pill transition'
    : 'px-3 py-1.5 rounded-lg text-sm font-medium text-sand-secondary hover:text-white transition';
  return '<a href="' + item.href + '" class="' + cls + '">' + item.label + '</a>';
}

function sidePill(item, active, badge) {
  const cls = 'sand-pill' + (active ? ' active' : '');
  const trailing = badge ? '<span class="text-[11px] ' + (badge.theme ? 'theme-text-primary' : 'text-sand-muted') + '">' + badge.text + '</span>' : '';
  return '<a href="' + item.href + '" class="' + cls + '">' +
    '<span class="flex items-center gap-2.5"><i data-lucide="' + item.icon + '" class="w-4 h-4"></i> ' + item.label + '</span>' +
    trailing + '</a>';
}

function renderHeader(page) {
  const mount = document.getElementById('appHeader');
  if (!mount) return;

  const themeButtons = [
    { key: 'petal', color: '#efbcd5', title: 'Petal & Orchid (Red/Pink)' },
    { key: 'mint', color: '#bcefd5', title: 'Pastel Mint (Green)' },
    { key: 'sky', color: '#bcd5ef', title: 'Powder Sky (Blue)' },
    { key: 'butter', color: '#efdfbc', title: 'Warm Butter (Yellow)' }
  ].map(t =>
    '<button onclick="setThemePalette(\'' + t.key + '\')" data-theme-btn="' + t.key + '" class="theme-swatch-btn w-4 h-4 rounded-full opacity-70 hover:opacity-100 transition cursor-pointer" style="background-color:' + t.color + ';" title="' + t.title + '"></button>'
  ).join('');

  mount.innerHTML =
    '<header class="sticky top-0 z-40 h-16 bg-black/90 backdrop-blur-md border-b border-sand-border px-4 sm:px-8 flex items-center justify-between">' +
      '<div class="flex items-center gap-6">' +
        '<a href="index.html" class="flex items-center gap-2.5 font-bold text-[17px] tracking-tight text-white">' +
          '<div class="w-7 h-7 rounded-lg bg-sand-elevated border border-sand-borderHover flex items-center justify-center text-sand-lavender"><i data-lucide="layers" class="w-4 h-4"></i></div>' +
          '<span>sandUI</span>' +
          '<span class="text-[11px] font-mono font-medium px-2 py-0.5 rounded-full bg-sand-pill text-sand-secondary border border-sand-border">v1.0.0</span>' +
        '</a>' +
        '<nav class="hidden xl:flex items-center gap-0.5">' +
          PRIMARY_NAV.filter(item => item.topNav !== false).map(item => topNavLink(item, item.key === page)).join('') +
        '</nav>' +
      '</div>' +
      '<div class="flex items-center gap-3">' +
        '<div class="flex items-center gap-1.5 bg-sand-surface border border-sand-border rounded-full px-2.5 py-1.5" title="Switch active UI color palette">' +
          '<span class="text-[11px] text-sand-muted hidden lg:inline mr-1">Theme</span>' + themeButtons +
        '</div>' +
        '<button onclick="copyToolkitSnippet()" class="hidden sm:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold theme-bg-primary hover:brightness-105 transition cursor-pointer">' +
          '<i data-lucide="sparkles" class="w-3.5 h-3.5"></i><span>Copy Tokens</span>' +
        '</button>' +
        '<button onclick="showToast(\'All caught up! 0 unread alerts.\')" class="p-2 rounded-lg text-sand-secondary hover:text-white hover:bg-sand-surface transition relative cursor-pointer" title="Notifications">' +
          '<i data-lucide="bell" class="w-4 h-4"></i><span class="w-1.5 h-1.5 rounded-full theme-dot-primary absolute top-2 right-2"></span>' +
        '</button>' +
        '<button onclick="toggleMobileSidebar()" class="md:hidden p-2 rounded-lg text-sand-secondary hover:text-white hover:bg-sand-surface transition" title="Menu">' +
          '<i data-lucide="menu" class="w-5 h-5"></i>' +
        '</button>' +
        '<a href="account.html" class="w-8 h-8 rounded-full theme-bg-primary font-bold text-xs flex items-center justify-center select-none cursor-pointer" title="SanDisk (@SanDisk)">SD</a>' +
      '</div>' +
    '</header>';
}

function renderSidebar(page) {
  const mount = document.getElementById('sidebarMenu');
  if (!mount) return;

  const badges = {
    overview: { text: 'New', theme: true },
    devices: { text: '', theme: false },
    apps: { text: '5', theme: false },
    components: { text: '12+', theme: true },
    elements: { text: 'New', theme: true },
    everything: { text: 'All', theme: false },
    toolkit: { text: 'CLI', theme: false },
    studio: { text: 'Lab', theme: true },
    'web-elements': { text: 'HTML', theme: true }
  };

  const primaryPills = PRIMARY_NAV.map(item =>
    sidePill(item, item.key === page, badges[item.key])
  ).join('');

  const examplePills = EXAMPLE_LINKS.map(item =>
    '<a href="' + item.href + '" class="sand-pill' + (item.key === page ? ' active' : '') + '">' +
      '<span class="flex items-center gap-2.5"><i data-lucide="' + item.icon + '" class="w-4 h-4"></i> ' + item.label + '</span>' +
    '</a>'
  ).join('');

  const nodePills = devicesData.slice(0, 4).map(dev =>
    '<a href="devices.html#node-' + dev.id + '" class="sand-pill text-xs">' +
      '<span class="flex items-center gap-2.5"><i data-lucide="monitor" class="w-3.5 h-3.5"></i> ' +
        dev.name.toLowerCase().replace('os', 'OS') + '-' + ['alpha', 'beta', 'edge', 'vault'][dev.id] + '</span>' +
      '<span id="side-dot-' + dev.id + '" class="w-2 h-2 rounded-full ' + (dev.online ? 'theme-dot-primary' : 'bg-sand-muted') + '"></span>' +
    '</a>'
  ).join('');

  mount.innerHTML =
    '<div class="space-y-6">' +
      '<div class="space-y-3">' +
        '<div class="relative">' +
          '<i data-lucide="search" class="w-3.5 h-3.5 text-sand-muted absolute left-3 top-1/2 -translate-y-1/2"></i>' +
          '<input id="globalSearch" type="text" placeholder="Search this page..." onkeyup="handleGlobalFilter(this.value)" class="w-full bg-sand-surface border border-sand-border rounded-lg py-2 pl-9 pr-3 text-[13px] text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover transition" />' +
        '</div>' +
        '<div class="px-3 py-2 rounded-xl bg-sand-surface border border-sand-border flex items-center justify-between">' +
          '<span class="text-[11px] text-sand-muted">Active palette</span>' +
          '<span id="activeThemeLabel" class="text-[11px] font-semibold theme-text-primary">Petal & Orchid</span>' +
        '</div>' +
      '</div>' +
      '<div class="space-y-1">' +
        '<div class="px-3 pb-1.5 text-[11.5px] font-medium text-sand-muted">Views & Templates</div>' +
        primaryPills +
      '</div>' +
      '<div class="space-y-1">' +
        '<div class="px-3 pb-1.5 text-[11.5px] font-medium text-sand-muted">Example Pages</div>' +
        examplePills +
      '</div>' +
      '<div class="space-y-1">' +
        '<div class="px-3 pb-1.5 text-[11.5px] font-medium text-sand-muted">More Demos</div>' +
        MORE_DEMO_LINKS.map(item =>
          '<a href="' + item.href + '" class="sand-pill' + (item.key === page ? ' active' : '') + '">' +
            '<span class="flex items-center gap-2.5"><i data-lucide="' + item.icon + '" class="w-4 h-4"></i> ' + item.label + '</span>' +
          '</a>'
        ).join('') +
      '</div>' +
      '<div class="space-y-1">' +
        '<div class="px-3 pb-1.5 text-[11.5px] font-medium text-sand-muted">Connected Nodes</div>' +
        nodePills +
      '</div>' +
    '</div>' +
    '<a href="account.html" class="sand-card p-3 flex items-center justify-between">' +
      '<div class="flex items-center gap-2.5">' +
        '<div class="w-8 h-8 rounded-full theme-bg-primary font-bold text-xs flex items-center justify-center">SD</div>' +
        '<div><div class="text-xs font-semibold text-white leading-tight">SanDisk</div><div class="text-[11px] text-sand-secondary">Settings and plan</div></div>' +
      '</div>' +
      '<i data-lucide="settings" class="w-4 h-4 text-sand-secondary"></i>' +
    '</a>';
}

function renderFooter() {
  const mount = document.getElementById('appFooter');
  if (!mount) return;
  const links = [
    { href: 'index.html', label: 'Overview' },
    { href: 'devices.html', label: 'Devices' },
    { href: 'apps.html', label: 'App Shelf' },
    { href: 'primitives.html', label: 'Palettes' },
    { href: 'components.html', label: 'Components' },
    { href: 'elements.html', label: 'More Elements' },
    { href: 'everything.html', label: 'Every Element' },
    { href: 'toolkit.html', label: 'Toolkit' },
    { href: 'studio.html', label: 'Studio' },
    { href: 'web-elements.html', label: 'HTML Elements' },
    { href: 'examples.html', label: 'Examples' },
    { href: 'more-demos.html', label: 'More Demos' },
    { href: 'ideas.html', label: 'Ideas' },
    { href: 'admin.html', label: 'Admin' }
  ];
  mount.innerHTML =
    '<div class="sand-spectrum-line mt-12"></div>' +
    '<footer class="max-w-[1380px] w-full mx-auto px-4 sm:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-xs text-sand-secondary">' +
      '<div class="space-y-2">' +
        '<div class="flex items-center gap-2 font-bold text-white text-sm"><i data-lucide="layers" class="w-4 h-4 theme-text-primary"></i><span>sandUI</span></div>' +
        '<p class="text-sand-muted">&copy; 2026 sandUI. Built for true black OLED displays.</p>' +
      '</div>' +
      '<div class="flex flex-wrap gap-6">' +
        links.map(l => '<a href="' + l.href + '" class="hover:text-white transition">' + l.label + '</a>').join('') +
      '</div>' +
    '</footer>';
}

function renderExampleNav(page) {
  const mount = document.getElementById('exampleNav');
  if (!mount) return;
  const idx = EXAMPLE_LINKS.findIndex(item => item.key === page);
  const prev = idx > 0 ? EXAMPLE_LINKS[idx - 1] : EXAMPLE_LINKS[EXAMPLE_LINKS.length - 1];
  const next = idx < EXAMPLE_LINKS.length - 1 ? EXAMPLE_LINKS[idx + 1] : EXAMPLE_LINKS[0];

  mount.innerHTML =
    '<div class="sand-card p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">' +
      '<a href="' + prev.href + '" class="flex items-center gap-3 p-2.5 rounded-xl hover:bg-sand-surface transition min-w-0">' +
        '<i data-lucide="arrow-left" class="w-4 h-4 text-sand-muted flex-shrink-0"></i>' +
        '<span class="min-w-0"><span class="block text-[10.5px] text-sand-muted uppercase tracking-wide">Previous example</span><span class="block text-xs font-semibold text-white truncate">' + prev.label + '</span></span>' +
      '</a>' +
      '<a href="examples.html" class="px-3.5 py-2 rounded-lg bg-sand-surface border border-sand-border text-xs font-semibold text-sand-secondary hover:text-white hover:border-sand-borderHover transition text-center">All examples</a>' +
      '<a href="' + next.href + '" class="flex items-center justify-end gap-3 p-2.5 rounded-xl hover:bg-sand-surface transition min-w-0">' +
        '<span class="min-w-0 text-right"><span class="block text-[10.5px] text-sand-muted uppercase tracking-wide">Next example</span><span class="block text-xs font-semibold text-white truncate">' + next.label + '</span></span>' +
        '<i data-lucide="arrow-right" class="w-4 h-4 text-sand-muted flex-shrink-0"></i>' +
      '</a>' +
    '</div>';
}

function toggleMobileSidebar() {
  const sidebar = document.getElementById('sidebarMenu');
  if (!sidebar) return;
  sidebar.classList.toggle('hidden');
  sidebar.classList.toggle('flex');
}

function switchSection(sectionId) {
  const target = document.getElementById('sec-' + sectionId);
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    document.querySelectorAll('.sand-pill[data-side]').forEach(el => {
      el.classList.toggle('active', el.getAttribute('data-side') === sectionId);
    });
    return;
  }
  const href = PAGE_LINKS[sectionId];
  if (href) window.location.href = href;
}

/* Render the shared shell as soon as this script runs (it is loaded at the
   end of <body>, so all mount points already exist). */
(function initShell() {
  const page = currentPage();
  renderHeader(page);
  renderSidebar(page);
  renderFooter();
  renderExampleNav(page);
  applyStoredTheme();
  sandRefreshIcons();
})();
