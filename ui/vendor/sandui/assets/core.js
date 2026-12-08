/* ==========================================================================
   sandUI CORE LOGIC
   Shared palettes, data, helpers and clipboard/toast utilities.
   Every page loads this file before assets/shell.js and its page script.
   ========================================================================== */

const PAGE_LINKS = {
  overview: 'index.html',
  devices: 'devices.html',
  apps: 'apps.html',
  account: 'account.html',
  primitives: 'primitives.html',
  components: 'components.html',
  examples: 'examples.html',
  ideas: 'ideas.html',
  admin: 'admin.html',
  'more-demos': 'more-demos.html',
  'demo-navigation': 'demo-navigation.html',
  'demo-dashboard': 'demo-dashboard.html',
  'demo-files': 'demo-files.html',
  'demo-settings': 'demo-settings.html',
  'demo-profile': 'demo-profile.html',
  'demo-media': 'demo-media.html',
  'demo-chat': 'demo-chat.html',
  'demo-kanban': 'demo-kanban.html'
};

const EXAMPLE_LINKS = [
  { key: 'example-buttons', href: 'example-buttons.html', label: 'Buttons & Controls', icon: 'mouse-pointer-click', desc: 'Primary, ghost, icon, segmented and switch controls.' },
  { key: 'example-cards', href: 'example-cards.html', label: 'Cards & Containers', icon: 'layout-panel-top', desc: 'Surfaces, stat cards, gradients and folder tiles.' },
  { key: 'example-forms', href: 'example-forms.html', label: 'Forms & Inputs', icon: 'text-cursor-input', desc: 'Fields, selects, ranges, checkboxes and validation.' },
  { key: 'example-data', href: 'example-data.html', label: 'Data Display', icon: 'table-2', desc: 'Tables, gauges, badges and code blocks.' },
  { key: 'example-feedback', href: 'example-feedback.html', label: 'Feedback States', icon: 'bell-ring', desc: 'Toasts, alerts, empty states and skeletons.' }
];

const MORE_DEMO_LINKS = [
  { key: 'demo-navigation', href: 'demo-navigation.html', label: 'Navigation', icon: 'panel-left', desc: 'Breadcrumbs, tabs, nav pills and steppers.' },
  { key: 'demo-dashboard', href: 'demo-dashboard.html', label: 'Dashboard', icon: 'layout-dashboard', desc: 'Stat tiles, gauges and activity.' },
  { key: 'demo-files', href: 'demo-files.html', label: 'File Browser', icon: 'folder-open', desc: 'File selection, views and storage meters.' },
  { key: 'demo-settings', href: 'demo-settings.html', label: 'Settings', icon: 'settings-2', desc: 'Grouped switches, ranges and selects.' },
  { key: 'demo-profile', href: 'demo-profile.html', label: 'Profile', icon: 'user-round', desc: 'Profile cards, avatars and tabs.' },
  { key: 'demo-media', href: 'demo-media.html', label: 'Media Grid', icon: 'images', desc: 'Pastel gallery tiles and favorites.' },
  { key: 'demo-chat', href: 'demo-chat.html', label: 'Messaging', icon: 'message-square', desc: 'Message bubbles and a working composer.' },
  { key: 'demo-kanban', href: 'demo-kanban.html', label: 'Kanban Board', icon: 'kanban-square', desc: 'Columns with movable cards.' }
];

const themePalettes = {
  petal: {
    name: 'Petal & Orchid (Red/Pink)',
    primary: '#efbcd5',
    secondary: '#be97c6',
    deep: '#2e294e',
    vivid: '#c22887',
    primaryRgb: '239, 188, 213',
    secondaryRgb: '190, 151, 198',
    toastKey: 'petal'
  },
  mint: {
    name: 'Pastel Mint (Green)',
    primary: '#bcefd5',
    secondary: '#97c6b0',
    deep: '#294e3f',
    vivid: '#28c27d',
    primaryRgb: '188, 239, 213',
    secondaryRgb: '151, 198, 176',
    toastKey: 'mint'
  },
  sky: {
    name: 'Powder Sky (Blue)',
    primary: '#bcd5ef',
    secondary: '#97b0c6',
    deep: '#293a4e',
    vivid: '#287dc2',
    primaryRgb: '188, 213, 239',
    secondaryRgb: '151, 176, 198',
    toastKey: 'sky'
  },
  butter: {
    name: 'Warm Butter (Yellow)',
    primary: '#efdfbc',
    secondary: '#c6b797',
    deep: '#4e4329',
    vivid: '#c29728',
    primaryRgb: '239, 223, 188',
    secondaryRgb: '198, 183, 151',
    toastKey: 'butter'
  }
};

let activePaletteKey = 'petal';

/* Theme state is shared by every page and survives reloads. */
const THEME_STORAGE_KEY = 'sandui:theme:v1';
const CUSTOM_THEME_STORAGE_KEY = 'sandui:custom-theme:v1';

function storageGet(key) {
  try { return window.localStorage ? window.localStorage.getItem(key) : null; } catch (err) { return null; }
}

function storageSet(key, value) {
  try { if (window.localStorage) window.localStorage.setItem(key, value); } catch (err) { /* private mode */ }
}

function storageGetJson(key) {
  try {
    const raw = storageGet(key);
    return raw ? JSON.parse(raw) : null;
  } catch (err) { return null; }
}

let generatedTheme = {
  name: 'Custom Hex',
  primary: '#bce7fa',
  secondary: '#9bbfd4',
  deep: '#253742',
  vivid: '#1ea3e3',
  primaryRgb: '188, 231, 250',
  secondaryRgb: '155, 191, 212',
  toastKey: 'sky'
};

const devicesData = [
  { id: 0, name: 'originOS', os: 'originOS 700 · Linux x86_64', online: true, lastSeen: 'Online · Now', ports: 2 },
  { id: 1, name: 'originOS', os: 'originOS 700 · Linux ARM64', online: true, lastSeen: 'Online · Now', ports: 1 },
  { id: 2, name: 'originOS', os: 'originOS 700 · Linux', online: false, lastSeen: 'Offline · 3 days ago', ports: 0 },
  { id: 3, name: 'originOS', os: 'originOS 700 · Linux x86_64', online: false, lastSeen: 'Offline · Oct 12, 2026', ports: 0 },
  { id: 4, name: 'originOS', os: 'originOS 700 · Linux', online: false, lastSeen: 'Offline · Sep 18, 2026', ports: 0 },
  { id: 5, name: 'originOS', os: 'originOS 700 · Linux x86_64', online: false, lastSeen: 'Offline · Sep 17, 2026', ports: 0 }
];

const appsData = [
  { id: 'notes', name: 'sandNotes', desc: 'Cloud notes with tags and search', category: 'everyday', icon: 'notebook-pen', outerBg: '#2e294e', innerBg: '#efbcd5' },
  { id: 'photos', name: 'sandPhotos', desc: 'Photo storage and lossless sharing', category: 'everyday', icon: 'image', outerBg: '#4b4536', innerBg: '#efdfbc' },
  { id: 'drive', name: 'sandDrive', desc: 'Encrypted cloud filesystem', category: 'tools', icon: 'hard-drive', outerBg: '#2b473b', innerBg: '#bcefd5' },
  { id: 'mail', name: 'sandMail', desc: 'Instant mail between sandUI accounts', category: 'tools', icon: 'mail', outerBg: '#324254', innerBg: '#bcd5ef' },
  { id: 'beam', name: 'sandBeam', desc: 'Direct peer-to-peer file beaming', category: 'dev', icon: 'zap', outerBg: '#4b3b52', innerBg: '#be97c6' }
];

function sandRefreshIcons() {
  if (window.lucide) lucide.createIcons();
}

/* ---------- Theme switching ---------- */
function syncThemeIndicators(key, palette) {
  document.querySelectorAll('[data-theme-btn]').forEach(btn => {
    const isActive = btn.getAttribute('data-theme-btn') === key;
    btn.classList.toggle('ring-2', isActive);
    btn.classList.toggle('ring-white', isActive);
    btn.classList.toggle('ring-offset-2', isActive);
    btn.classList.toggle('ring-offset-black', isActive);
    btn.classList.toggle('opacity-70', !isActive);
    if (btn.hasAttribute('aria-pressed')) btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  });

  document.querySelectorAll('.theme-preset-card').forEach(card => {
    card.style.borderColor = card.getAttribute('data-theme-card') === key ? palette.primary : '';
  });

  document.querySelectorAll('[data-active-theme-label]').forEach(label => {
    label.textContent = palette.name;
  });

  const swatch = document.getElementById('activeThemeLabel');
  if (swatch) swatch.innerText = palette.name;
}

function setThemePalette(key, options) {
  const palette = themePalettes[key] || (key === 'custom' ? generatedTheme : null);
  if (!palette) return;
  activePaletteKey = key;
  const silent = !!(options && options.silent);

  const root = document.documentElement;
  root.style.setProperty('--theme-primary', palette.primary);
  root.style.setProperty('--theme-secondary', palette.secondary);
  root.style.setProperty('--theme-deep', palette.deep);
  root.style.setProperty('--theme-vivid', palette.vivid);
  root.style.setProperty('--theme-primary-rgb', palette.primaryRgb);
  root.style.setProperty('--theme-secondary-rgb', palette.secondaryRgb);
  root.setAttribute('data-theme', key);

  if (!silent) storageSet(THEME_STORAGE_KEY, key);
  syncThemeIndicators(key, palette);
  window.dispatchEvent(new CustomEvent('sand:themechange', { detail: { key: key, palette: palette } }));
  if (!silent) showToast('Switched theme to ' + palette.name, palette.toastKey || key);
}

/* Build a palette from a hex seed without requiring any legacy DOM elements. */
function createSandPalette(hexOverride) {
  const normalized = normalizeHex(hexOverride);
  if (!normalized) return null;
  const { r, g, b } = hexToRgb(normalized);
  const { h } = rgbToHsl(r, g, b);
  const primaryRgb = hslToRgb(h, 56, 82);
  const secondaryRgb = hslToRgb((h + 18) % 360, 38, 68);
  const deepRgb = hslToRgb(h, 36, 24);
  const vividRgb = hslToRgb(h, 68, 54);
  return {
    name: 'Custom (' + normalized + ')',
    primary: rgbToHex(primaryRgb.r, primaryRgb.g, primaryRgb.b).toLowerCase(),
    secondary: rgbToHex(secondaryRgb.r, secondaryRgb.g, secondaryRgb.b).toLowerCase(),
    deep: rgbToHex(deepRgb.r, deepRgb.g, deepRgb.b).toLowerCase(),
    vivid: rgbToHex(vividRgb.r, vividRgb.g, vividRgb.b).toLowerCase(),
    primaryRgb: Math.round(primaryRgb.r) + ', ' + Math.round(primaryRgb.g) + ', ' + Math.round(primaryRgb.b),
    secondaryRgb: Math.round(secondaryRgb.r) + ', ' + Math.round(secondaryRgb.g) + ', ' + Math.round(secondaryRgb.b),
    toastKey: 'lavender'
  };
}

function applyCustomTheme(hex, options) {
  const palette = createSandPalette(hex);
  if (!palette) return null;
  Object.assign(generatedTheme, palette);
  themePalettes.custom = Object.assign({}, generatedTheme);
  storageSet(CUSTOM_THEME_STORAGE_KEY, JSON.stringify(generatedTheme));
  setThemePalette('custom', options);
  return generatedTheme;
}

function applyStoredTheme() {
  const storedCustom = storageGetJson(CUSTOM_THEME_STORAGE_KEY);
  if (storedCustom && storedCustom.primary) {
    Object.assign(generatedTheme, storedCustom);
    themePalettes.custom = Object.assign({}, generatedTheme);
  }
  const storedKey = storageGet(THEME_STORAGE_KEY);
  const valid = (themePalettes[storedKey] || storedKey === 'custom') ? storedKey : 'petal';
  setThemePalette(valid, { silent: true });
}

/* ---------- Clipboard helpers ---------- */
function safeCopy(text) {
  const textarea = document.createElement('textarea');
  textarea.value = String(text == null ? '' : text);
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (err) {
    console.error('Copy failed', err);
  }
  document.body.removeChild(textarea);
  return ok;
}

function copyHex(hex) {
  safeCopy(hex);
  showToast('Copied color token ' + hex, 'lavender');
}

function copyToolkitSnippet() {
  const tokens = ':root {\n  --sand-canvas: #000000;\n  --sand-surface: #0c0c0e;\n  --sand-indigo: #2e294e;\n  --sand-mauve: #8f7392;\n  --sand-petal: #efbcd5;\n  --sand-orchid: #d7aace;\n  --sand-lilac: #be97c6;\n  --sand-lavender: #a27cc4;\n  --sand-purple: #8661c1;\n  --sand-grape: #695a94;\n  --sand-charcoal: #4b5267;\n  --sand-magenta: #c22887;\n  --sand-mint: #bcefd5;\n  --sand-sky: #bcd5ef;\n  --sand-butter: #efdfbc;\n}';
  safeCopy(tokens);
  showToast('Copied sandUI CSS variables (including Mint, Sky & Butter)!', 'mint');
}

/* ---------- Non-blocking toast banner ---------- */
function showToast(message, accent) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const colors = {
    petal: '#efbcd5', lavender: '#a27cc4', purple: '#8661c1', magenta: '#c22887',
    indigo: '#2e294e', mint: '#bcefd5', sky: '#bcd5ef', butter: '#efdfbc'
  };
  const key = accent || activePaletteKey;
  const dotColor = colors[key] || (themePalettes[activePaletteKey] || generatedTheme).primary;

  const toast = document.createElement('div');
  toast.className = 'pointer-events-auto bg-[#0c0c0e] border border-[#26262e] text-white px-4 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2.5 transition-all duration-200 translate-y-2 opacity-0';
  const dot = document.createElement('span');
  dot.className = 'w-2 h-2 rounded-full flex-shrink-0';
  dot.style.background = /^#[0-9a-f]{6}$/i.test(String(dotColor)) ? dotColor : '#efbcd5';
  const text = document.createElement('span');
  text.textContent = String(message == null ? '' : message);
  toast.appendChild(dot);
  toast.appendChild(text);
  container.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.remove('translate-y-2', 'opacity-0');
  });
  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-2');
    setTimeout(() => toast.remove(), 220);
  }, 2600);
}

/* ---------- Global filter ---------- */
function handleGlobalFilter(query) {
  const q = query.toLowerCase().trim();
  document.querySelectorAll('.filterable-item').forEach(item => {
    item.style.display = item.innerText.toLowerCase().includes(q) ? '' : 'none';
  });
}

/* ---------- Orbit wheel ---------- */
function renderOrbit() {
  const container = document.getElementById('orbitContainer');
  if (!container) return;
  container.innerHTML = '';
  const orbitIcons = [
    { icon: 'message-circle', color: '#efbcd5', bg: 'rgba(239,188,213,0.16)' },
    { icon: 'share-2', color: '#bcefd5', bg: 'rgba(188,239,213,0.16)' },
    { icon: 'play-square', color: '#bcd5ef', bg: 'rgba(188,213,239,0.16)' },
    { icon: 'network', color: '#efdfbc', bg: 'rgba(239,223,188,0.16)' },
    { icon: 'layout-grid', color: '#a27cc4', bg: 'rgba(162,124,196,0.16)' },
    { icon: 'box', color: '#c22887', bg: 'rgba(194,40,135,0.18)' },
    { icon: 'git-branch', color: '#8f7392', bg: 'rgba(143,115,146,0.18)' },
    { icon: 'gamepad-2', color: '#bcefd5', bg: 'rgba(188,239,213,0.16)' },
    { icon: 'palette', color: '#efdfbc', bg: 'rgba(239,223,188,0.16)' },
    { icon: 'notebook-pen', color: '#be97c6', bg: 'rgba(190,151,198,0.16)' },
    { icon: 'hard-drive', color: '#bcd5ef', bg: 'rgba(188,213,239,0.16)' },
    { icon: 'shield', color: '#d7aace', bg: 'rgba(215,170,206,0.16)' }
  ];

  const radius = 135;
  orbitIcons.forEach((item, idx) => {
    const angle = (idx / orbitIcons.length) * 2 * Math.PI;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    const el = document.createElement('div');
    el.className = 'orbit-item absolute w-10 h-10 rounded-xl border border-sand-border flex items-center justify-center';
    el.style.backgroundColor = '#0c0c0e';
    el.style.left = 'calc(50% + ' + x + 'px - 20px)';
    el.style.top = 'calc(50% + ' + y + 'px - 20px)';
    el.innerHTML = '<div class="w-7 h-7 rounded-lg flex items-center justify-center" style="background:' + item.bg + '; color:' + item.color + ';"><i data-lucide="' + item.icon + '" class="w-4 h-4"></i></div>';
    container.appendChild(el);
  });
  sandRefreshIcons();
}

/* ---------- Hex-to-sandUI palette generator ---------- */
function normalizeHex(raw) {
  let clean = (raw || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) clean = clean.split('').map(c => c + c).join('');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return '#' + clean.toUpperCase();
  return null;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex(r, g, b) {
  const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + [clamp(r), clamp(g), clamp(b)].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return { h: h * 360, s: s * 100, l: l * 100 };
}

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(100, s)) / 100;
  l = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r1 = 0, g1 = 0, b1 = 0;
  if (h < 60) { r1 = c; g1 = x; }
  else if (h < 120) { r1 = x; g1 = c; }
  else if (h < 180) { g1 = c; b1 = x; }
  else if (h < 240) { g1 = x; b1 = c; }
  else if (h < 300) { r1 = x; b1 = c; }
  else { r1 = c; b1 = x; }
  return { r: (r1 + m) * 255, g: (g1 + m) * 255, b: (b1 + m) * 255 };
}

function generateSandPalette(hexOverride) {
  const inputEl = document.getElementById('customHexInput');
  const pickerEl = document.getElementById('customHexColorPicker');
  if (!inputEl || !pickerEl) return null;
  const normalized = normalizeHex(hexOverride || inputEl.value);
  if (!normalized) {
    showToast('Enter a valid 3 or 6 digit hex code', 'magenta');
    return null;
  }

  inputEl.value = normalized.slice(1);
  pickerEl.value = normalized.toLowerCase();

  const { r, g, b } = hexToRgb(normalized);
  const { h } = rgbToHsl(r, g, b);

  const primaryRgb = hslToRgb(h, 56, 82);
  const secondaryRgb = hslToRgb((h + 18) % 360, 38, 68);
  const deepRgb = hslToRgb(h, 36, 24);
  const vividRgb = hslToRgb(h, 68, 54);

  const primaryHex = rgbToHex(primaryRgb.r, primaryRgb.g, primaryRgb.b);
  const secondaryHex = rgbToHex(secondaryRgb.r, secondaryRgb.g, secondaryRgb.b);
  const deepHex = rgbToHex(deepRgb.r, deepRgb.g, deepRgb.b);
  const vividHex = rgbToHex(vividRgb.r, vividRgb.g, vividRgb.b);

  Object.assign(generatedTheme, {
    name: 'Custom (' + normalized + ')',
    primary: primaryHex.toLowerCase(),
    secondary: secondaryHex.toLowerCase(),
    deep: deepHex.toLowerCase(),
    vivid: vividHex.toLowerCase(),
    primaryRgb: Math.round(primaryRgb.r) + ', ' + Math.round(primaryRgb.g) + ', ' + Math.round(primaryRgb.b),
    secondaryRgb: Math.round(secondaryRgb.r) + ', ' + Math.round(secondaryRgb.g) + ', ' + Math.round(secondaryRgb.b),
    toastKey: 'lavender'
  });

  const swatches = [
    ['genSwatchPrimary', primaryHex], ['genSwatchSecondary', secondaryHex],
    ['genSwatchDeep', deepHex], ['genSwatchVivid', vividHex]
  ];
  swatches.forEach(([id, color]) => {
    const el = document.getElementById(id);
    if (el) el.style.backgroundColor = color;
  });

  const hexLabels = [
    ['genHexPrimary', primaryHex], ['genHexSecondary', secondaryHex],
    ['genHexDeep', deepHex], ['genHexVivid', vividHex]
  ];
  hexLabels.forEach(([id, color]) => {
    const el = document.getElementById(id);
    if (el) el.innerText = color;
  });

  const cssOut = document.getElementById('generatedCssOutput');
  if (cssOut) {
    cssOut.innerText = '--theme-primary: ' + generatedTheme.primary + '; --theme-secondary: ' + generatedTheme.secondary + '; --theme-deep: ' + generatedTheme.deep + '; --theme-vivid: ' + generatedTheme.vivid + ';';
  }
  return generatedTheme;
}

function syncFromColorPicker(val) {
  const input = document.getElementById('customHexInput');
  if (input) input.value = val.replace(/^#/, '').toUpperCase();
  generateSandPalette(val);
}

function syncFromHexInput(val) {
  const normalized = normalizeHex(val);
  if (normalized) {
    const picker = document.getElementById('customHexColorPicker');
    if (picker) picker.value = normalized.toLowerCase();
    generateSandPalette(normalized);
  }
}

function presetHexSeed(hex) {
  const input = document.getElementById('customHexInput');
  const picker = document.getElementById('customHexColorPicker');
  if (input) input.value = hex.slice(1);
  if (picker) picker.value = hex.toLowerCase();
  generateSandPalette(hex);
}

function applyGeneratedTheme() {
  themePalettes.custom = Object.assign({}, generatedTheme);
  setThemePalette('custom');
}

function copyGeneratedCss() {
  const out = document.getElementById('generatedCssOutput');
  if (!out) return;
  safeCopy(out.innerText);
  showToast('Copied generated theme CSS variables', 'mint');
}

/* Expose the mutable globals for inline handlers. */
window.themePalettes = themePalettes;
window.generatedTheme = generatedTheme;
window.devicesData = devicesData;
window.appsData = appsData;
window.PAGE_LINKS = PAGE_LINKS;
window.EXAMPLE_LINKS = EXAMPLE_LINKS;
window.MORE_DEMO_LINKS = MORE_DEMO_LINKS;
window.applyStoredTheme = applyStoredTheme;
window.createSandPalette = createSandPalette;
window.applyCustomTheme = applyCustomTheme;
window.syncThemeIndicators = syncThemeIndicators;
window.showToast = showToast;
window.safeCopy = safeCopy;
Object.defineProperty(window, 'activePaletteKey', {
  configurable: true,
  get: function () { return activePaletteKey; },
  set: function (value) { activePaletteKey = value; }
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', applyStoredTheme, { once: true });
} else {
  applyStoredTheme();
}
