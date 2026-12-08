/* sandUI Toolkit: snippet generator, token explorer, route probe and command reference. */
import { h } from 'https://esm.sh/preact@10.26.4';
import { useState, useEffect } from 'https://esm.sh/preact@10.26.4/hooks';
import {
  html, Icon, Link, Button, Card, PageHead, SectionTitle, CodeBlock,
  EmptyState, useIcons, refreshIcons
} from './shared.js';

const COMMANDS = [
  { command: 'node scripts/sandui-toolkit.js help', description: 'List every toolkit command.' },
  { command: 'node scripts/sandui-toolkit.js doctor', description: 'Check server health, routes and page registry.' },
  { command: 'node scripts/sandui-toolkit.js routes', description: 'Print the status of every registered route.' },
  { command: 'node scripts/sandui-toolkit.js pages', description: 'List registered SPA pages and raw HTML files.' },
  { command: 'node scripts/sandui-toolkit.js snippets', description: 'Print all reusable Preact and HTML snippets.' },
  { command: 'node scripts/sandui-toolkit.js snippet button', description: 'Print one snippet by name.' },
  { command: 'node scripts/sandui-toolkit.js palette mint --css', description: 'Print CSS variables for a theme preset.' },
  { command: 'node scripts/sandui-toolkit.js ideas', description: 'Show ideas submitted from this IP.' },
  { command: 'node scripts/sandui-toolkit.js bans', description: 'List banned IPs. Requires admin login.' },
  { command: 'node scripts/sandui-toolkit.js ban 192.0.2.10 "Spam"', description: 'Ban an IP. Requires admin login.' },
  { command: 'node scripts/sandui-toolkit.js unban 192.0.2.10', description: 'Unban an IP. Requires admin login.' },
  { command: 'node scripts/sandui-toolkit.js new-page my-page "My Page"', description: 'Scaffold a SPA page and a legacy page.' }
];

const PROBE_ROUTES = [
  { path: '/', label: 'SPA home', expected: 200 },
  { path: '/demo/components', label: 'Components', expected: 200 },
  { path: '/demo/elements', label: 'Elements', expected: 200 },
  { path: '/demo/toolkit', label: 'Toolkit', expected: 200 },
  { path: '/demo/ideas', label: 'Ideas', expected: 200 },
  { path: '/api/ideas', label: 'Ideas API', expected: 200 },
  { path: '/api/admin/status', label: 'Admin status', expected: 200 },
  { path: '/api/admin/bans', label: 'Bans API', expected: 401 }
];

const PALETTE_FALLBACK = {
  petal: { name: 'Petal Orchid', primary: '#efbcd5', secondary: '#be97c6' },
  mint: { name: 'Pastel Mint', primary: '#bcefd5', secondary: '#97c6b0' },
  sky: { name: 'Powder Sky', primary: '#bcd5ef', secondary: '#97b0c6' },
  butter: { name: 'Warm Butter', primary: '#efdfbc', secondary: '#c6b797' }
};

const SNIPPET_KINDS = ['button', 'card', 'input', 'badge', 'switch', 'progress', 'toast', 'avatar', 'chip', 'link', 'alert'];

function escapeCodeText(value) {
  return String(value == null ? '' : value);
}

function buildSnippets(kind, options) {
  const label = options.label || 'Continue';
  const icon = options.icon || 'sparkles';
  const text = escapeCodeText(label);
  const showIcon = Boolean(options.withIcon);
  const preactIcon = showIcon ? '<${Icon} name="' + icon + '" class="w-4 h-4" />' : '';
  const legacyIcon = showIcon ? '<i data-lucide="' + icon + '" class="w-4 h-4"></i>' : '';
  const accent = Boolean(options.accent);
  const size = options.size || 'md';
  const sizeClass = size === 'sm' ? ' sand-btn-sm' : (size === 'lg' ? ' sand-btn-lg' : '');
  const legacyAccent = accent ? ' sand-btn-accent' : '';

  const map = {
    button: {
      preact: '<${Button} accent=' + accent + ' onClick=${save} class="' + (size === 'sm' ? 'px-2.5 py-1.5' : size === 'lg' ? 'px-5 py-3' : '') + '">' + preactIcon + ' ' + text + '</${Button}>',
      legacy: '<button class="sand-btn' + legacyAccent + sizeClass + '">' + legacyIcon + ' ' + text + '</button>'
    },
    card: {
      preact: '<${Card} interactive>\n  <h2 class="text-base font-bold text-white">' + text + '</h2>\n  <p class="text-xs text-sand-secondary">Reusable card surface.</p>\n</${Card}>',
      legacy: '<div class="sand-card sand-card-interactive p-5 filterable-item">\n  <h2 class="text-base font-bold text-white">' + text + '</h2>\n  <p class="text-xs text-sand-secondary">Reusable card surface.</p>\n</div>'
    },
    input: {
      preact: '<label class="block space-y-1.5">\n  <span class="text-[11px] text-sand-muted">' + text + '</span>\n  <input value=${value} onInput=${event => setValue(event.currentTarget.value)} placeholder="Type here" class="w-full bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sand-borderHover" />\n</label>',
      legacy: '<label class="block space-y-1.5">\n  <span class="text-[11px] text-sand-muted">' + text + '</span>\n  <input type="text" placeholder="Type here" class="w-full bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sand-borderHover" />\n</label>'
    },
    badge: {
      preact: '<span class="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold ' + (accent ? 'theme-bg-primary' : 'bg-sand-pill border border-sand-border text-sand-secondary') + '">' + preactIcon + ' ' + text + '</span>',
      legacy: '<span class="sand-chip' + (accent ? ' sand-chip-accent' : '') + '">' + legacyIcon + ' ' + text + '</span>'
    },
    switch: {
      preact: '<${Switch} checked=${enabled} onChange=${setEnabled} label="' + text + '" />',
      legacy: '<button type="button" role="switch" aria-checked="false" aria-label="' + text + '" class="sand-switch" onclick="this.classList.toggle(\'on\'); this.setAttribute(\'aria-checked\', this.classList.contains(\'on\') ? \'true\' : \'false\')"></button>'
    },
    progress: {
      preact: '<${Progress} value=${64} label="' + text + '" />',
      legacy: '<div class="w-full h-2 rounded-full bg-black border border-sand-border overflow-hidden"><div class="h-full rounded-full theme-bg-primary" style="width:64%"></div></div>'
    },
    toast: {
      preact: '<${Button} onClick=${() => window.showToast("' + text + '", "mint")}>' + preactIcon + ' ' + text + '</${Button}>',
      legacy: '<button class="sand-btn" onclick="showToast(\'' + text + '\', \'mint\')">' + legacyIcon + ' ' + text + '</button>'
    },
    avatar: {
      preact: '<span class="sand-avatar sand-avatar-md theme-bg-primary">SU</span>',
      legacy: '<span class="sand-avatar sand-avatar-md sand-presence online">SU</span>'
    },
    chip: {
      preact: '<span class="sand-chip' + (accent ? ' sand-chip-accent' : '') + '">' + preactIcon + ' ' + text + '</span>',
      legacy: '<span class="sand-chip' + (accent ? ' sand-chip-accent' : '') + '">' + legacyIcon + ' ' + text + '<button class="sand-chip-remove" aria-label="Remove">x</button></span>'
    },
    link: {
      preact: '<${Link} to="/demo/components">' + preactIcon + ' ' + text + ' &rarr;</${Link}>',
      legacy: '<a href="components.html" class="theme-text-primary hover:underline">' + legacyIcon + ' ' + text + ' &rarr;</a>'
    },
    alert: {
      preact: '<div class="sand-alert sand-alert-info"><span class="theme-text-primary">i</span><div><strong class="text-white">' + text + '</strong><p class="text-sand-secondary mt-0.5">Use plain language.</p></div></div>',
      legacy: '<div class="sand-alert sand-alert-info"><span class="theme-text-primary">i</span><div><strong class="text-white">' + text + '</strong><p class="text-sand-secondary mt-0.5">Use plain language.</p></div></div>'
    }
  };

  return map[kind] || map.button;
}

function SnippetPreview({ kind, options }) {
  const label = options.label || 'Continue';
  const accent = Boolean(options.accent);
  const iconName = options.icon || 'sparkles';
  const icon = options.withIcon ? html`<${Icon} name=${iconName} class="w-4 h-4" />` : null;

  if (kind === 'card') {
    return html`<${Card} interactive><h3 class="text-base font-bold text-white">${label}</h3><p class="text-xs text-sand-secondary mt-1">Reusable card surface with concentric corners.</p><//>`;
  }
  if (kind === 'input') {
    return html`<label class="block space-y-1.5"><span class="text-[11px] text-sand-muted">${label}</span><input placeholder="Type here" class="w-full bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover" /></label>`;
  }
  if (kind === 'badge') {
    return html`<span class=${'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ' + (accent ? 'theme-bg-primary' : 'bg-sand-pill border border-sand-border text-sand-secondary')}>${icon}${label}</span>`;
  }
  if (kind === 'switch') {
    return html`<div class="flex items-center gap-3"><${SwitchMock} label=${label} /><span class="text-xs text-sand-secondary">${label}</span></div>`;
  }
  if (kind === 'progress') {
    return html`<${Progress} value=${68} label=${label} />`;
  }
  if (kind === 'toast') {
    return html`<${Button} accent=${accent} onClick=${() => window.showToast && window.showToast(label, 'mint')}>${icon}${label}</${Button}>`;
  }
  if (kind === 'avatar') {
    return html`<div class="flex items-center gap-3"><span class="sand-avatar sand-avatar-md theme-bg-primary">SU<span class="sand-presence online"></span></span><div><div class="text-xs font-semibold text-white">sandUI</div><div class="text-[11px] text-sand-muted">Online now</div></div></div>`;
  }
  if (kind === 'chip') {
    return html`<span class=${'sand-chip ' + (accent ? 'sand-chip-accent' : '')}>${icon}${label}<button class="sand-chip-remove" title="Remove chip">x</button></span>`;
  }
  if (kind === 'link') {
    return html`<${Link} to="/demo/elements">${icon}${label} &rarr;</${Link}>`;
  }
  if (kind === 'alert') {
    return html`<div class="sand-alert sand-alert-info"><span class="theme-text-primary">i</span><div><strong class="text-white">${label}</strong><p class="text-sand-secondary mt-0.5">Use plain language.</p></div></div>`;
  }
  return html`<${Button} accent=${accent} class=${options.size === 'sm' ? 'px-2.5 py-1.5' : options.size === 'lg' ? 'px-5 py-3' : ''} onClick=${() => window.showToast && window.showToast(label, 'mint')}>${icon}${label}</${Button}>`;
}

function SwitchMock({ label }) {
  const [checked, setChecked] = useState(false);
  return html`<button type="button" role="switch" aria-checked=${checked ? 'true' : 'false'} aria-label=${label} onClick=${() => setChecked(!checked)} class=${'sand-switch ' + (checked ? 'on' : '')}><span class=${'absolute top-1 left-1 w-4 h-4 rounded-full transition-all ' + (checked ? 'theme-bg-primary translate-x-5' : 'bg-sand-muted')}></span></button>`;
}

function CopyButton({ text, label }) {
  const copy = () => {
    if (window.safeCopy) window.safeCopy(text);
    if (window.showToast) window.showToast('Copied ' + label, 'mint');
  };
  return html`<button onClick=${copy} class="inline-flex items-center gap-1.5 text-[11px] text-sand-secondary hover:text-white cursor-pointer"><${Icon} name="copy" class="w-3.5 h-3.5" />${label}</button>`;
}

export function ToolkitPage() {
  const [kind, setKind] = useState('button');
  const [label, setLabel] = useState('Continue');
  const [iconName, setIconName] = useState('arrow-right');
  const [accent, setAccent] = useState(true);
  const [withIcon, setWithIcon] = useState(false);
  const [size, setSize] = useState('md');
  const [tokens, setTokens] = useState([]);
  const [tokenQuery, setTokenQuery] = useState('');
  const [probe, setProbe] = useState([]);
  const [probing, setProbing] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const palettes = (typeof window !== 'undefined' && window.themePalettes) || PALETTE_FALLBACK;

  useEffect(() => {
    let live = true;
    fetch('/assets/styles.css')
      .then(response => response.text())
      .then(css => {
        if (!live) return;
        const root = css.match(/:root\s*\{([\s\S]*?)\}/);
        const source = root ? root[1] : css;
        const pattern = /--([a-z0-9-]+)\s*:\s*([^;]+);/g;
        const found = [];
        let match;
        while ((match = pattern.exec(source))) {
          found.push({ name: '--' + match[1], value: match[2].trim() });
        }
        setTokens(found);
      })
      .catch(() => setTokens([]));
    return () => { live = false; };
  }, []);

  const runProbe = () => {
    setProbing(true);
    Promise.all(PROBE_ROUTES.map(async route => {
      try {
        const response = await fetch(route.path, { credentials: 'same-origin' });
        return Object.assign({}, route, { status: response.status });
      } catch (err) {
        return Object.assign({}, route, { status: 0 });
      }
    })).then(results => {
      setProbe(results);
      setProbing(false);
      refreshIcons();
    });
  };

  useEffect(() => { runProbe(); }, []);
  useIcons([kind, iconName, withIcon, probe.length, tokens.length]);

  const options = { label, icon: iconName, accent, withIcon, size };
  const snippets = buildSnippets(kind, options);
  const visibleTokens = tokens.filter(item => (item.name + ' ' + item.value).toLowerCase().includes(tokenQuery.toLowerCase()));
  const visibleCommands = COMMANDS.filter(item => (item.command + ' ' + item.description).toLowerCase().includes(commandQuery.toLowerCase()));

  return html`
    <div class="spa-page space-y-8">
      <${PageHead}
        eyebrow="Developer Tools"
        title="sandUI Toolkit"
        description="Build with the same pieces the showcase uses. Generate snippets, inspect design tokens, probe routes and copy CLI commands."
        icon="wrench"
      />

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <${Card} interactive><div class="space-y-1.5"><div class="sand-icon-box mint"><${Icon} name="blocks" class="w-4 h-4" /></div><div class="text-sm font-bold text-white">Snippet studio</div><p class="text-xs text-sand-secondary">Generate Preact and legacy markup.</p></div><//>

        <${Card} interactive><div class="space-y-1.5"><div class="sand-icon-box sky"><${Icon} name="palette" class="w-4 h-4" /></div><div class="text-sm font-bold text-white">Token explorer</div><p class="text-xs text-sand-secondary">Inspect and copy live CSS variables.</p></div><//>

        <${Card} interactive><div class="space-y-1.5"><div class="sand-icon-box butter"><${Icon} name="activity" class="w-4 h-4" /></div><div class="text-sm font-bold text-white">Route probe</div><p class="text-xs text-sand-secondary">Check pages and APIs from the browser.</p></div><//>

        <${Card} interactive><div class="space-y-1.5"><div class="sand-icon-box lavender"><${Icon} name="terminal" class="w-4 h-4" /></div><div class="text-sm font-bold text-white">CLI reference</div><p class="text-xs text-sand-secondary">The same toolkit is available in Node.</p></div><//>
      </div>

      <section id="studio" class="space-y-4">
        <${SectionTitle} title="Snippet studio" hint="Choose an element, then copy the version your page needs." icon="code-2" />
        <${Card} class="space-y-5">
          <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            ${SNIPPET_KINDS.map(item => html`
              <button key=${item} onClick=${() => setKind(item)} class=${'sand-btn justify-center ' + (kind === item ? 'sand-btn-accent' : '')}>${item}</button>
            `)}
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <label class="block space-y-1.5"><span class="text-[11px] text-sand-muted">Label</span><input value=${label} onInput=${event => setLabel(event.currentTarget.value)} class="w-full bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sand-borderHover" /></label>
            <label class="block space-y-1.5"><span class="text-[11px] text-sand-muted">Lucide icon</span><input value=${iconName} onInput=${event => setIconName(event.currentTarget.value)} class="w-full bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-sand-borderHover" /></label>
            <label class="block space-y-1.5"><span class="text-[11px] text-sand-muted">Size</span><select value=${size} onChange=${event => setSize(event.currentTarget.value)} class="w-full bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sand-borderHover"><option value="sm">Small</option><option value="md">Medium</option><option value="lg">Large</option></select></label>
            <div class="flex flex-col justify-end gap-2">
              <label class="flex items-center gap-2 text-xs text-sand-secondary cursor-pointer"><input type="checkbox" class="sand-check" checked=${accent} onChange=${event => setAccent(event.currentTarget.checked)} />Accent surface</label>
              <label class="flex items-center gap-2 text-xs text-sand-secondary cursor-pointer"><input type="checkbox" class="sand-check" checked=${withIcon} onChange=${event => setWithIcon(event.currentTarget.checked)} />Include icon</label>
            </div>
          </div>

          <div class="p-5 rounded-xl bg-black border border-sand-border space-y-2">
            <div class="text-[10.5px] uppercase tracking-wide font-mono text-sand-muted">Live preview</div>
            <${SnippetPreview} kind=${kind} options=${options} />
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            <${CodeBlock} id="preact / htm" code=${snippets.preact} />
            <${CodeBlock} id="html / legacy" code=${snippets.legacy} />
          </div>
        <//>
      </section>

      <section id="tokens" class="space-y-4">
        <${SectionTitle} title="Token explorer" hint=${tokens.length + ' variables read from assets/styles.css'} icon="palette" />
        <${Card} class="space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label class="block relative w-full sm:max-w-xs"><${Icon} name="search" class="w-4 h-4 absolute left-3 top-3 text-sand-muted" /><input value=${tokenQuery} onInput=${event => setTokenQuery(event.currentTarget.value)} placeholder="Search tokens..." class="w-full bg-black border border-sand-border rounded-xl pl-9 pr-3 py-2.5 text-xs text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover" /></label>
            <span class="text-[11px] font-mono text-sand-muted">${visibleTokens.length} shown</span>
          </div>
          ${visibleTokens.length === 0 ? html`<${EmptyState} title="No matching tokens" description="Try a shorter search term." />` : html`
            <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 max-h-[360px] overflow-y-auto pr-1">
              ${visibleTokens.map(token => html`
                <div key=${token.name} class="p-3 rounded-xl bg-black border border-sand-border flex items-center justify-between gap-3">
                  <div class="min-w-0">
                    <div class="text-[11px] font-mono text-white truncate">${token.name}</div>
                    <div class="text-[10.5px] font-mono text-sand-muted truncate">${token.value}</div>
                  </div>
                  <div class="flex items-center gap-2 flex-shrink-0">
                    <span class="w-5 h-5 rounded-md border border-sand-border" style=${'background:' + token.value}></span>
                    <${CopyButton} text=${token.name + ': ' + token.value + ';'} label="Copy" />
                  </div>
                </div>
              `)}
            </div>
          `}
        <//>
      </section>

      <section id="palettes" class="space-y-4">
        <${SectionTitle} title="Palette presets" hint="Click a card to apply it across the whole site." icon="droplets" />
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          ${Object.keys(palettes).filter(key => key !== 'custom').map(key => html`
            <${Card} key=${key} interactive class="space-y-3 theme-preset-card" filter=${true}>
              <div class="h-12 rounded-xl" style=${'background:linear-gradient(135deg,' + palettes[key].primary + ',' + palettes[key].secondary + ')'}></div>
              <div class="flex items-center justify-between gap-2">
                <div><div class="text-xs font-bold text-white">${palettes[key].name || key}</div><div class="text-[10.5px] font-mono text-sand-muted">${palettes[key].primary}</div></div>
                <button onClick=${() => { if (window.setThemePalette) window.setThemePalette(key); }} class="sand-btn sand-btn-sm">Apply</button>
              </div>
            <//>
          `)}
        </div>
      </section>

      <section id="routes" class="space-y-4">
        <${SectionTitle} title="Route probe" hint="Live HTTP status from this browser session." icon="radio" />
        <${Card} class="space-y-4">
          <div class="flex items-center justify-between gap-3">
            <p class="text-xs text-sand-secondary">Checks the SPA, page APIs and admin endpoints. A 401 on the bans API is expected without an admin session.</p>
            <${Button} onClick=${runProbe} disabled=${probing}>${probing ? 'Checking' : 'Run again'}</${Button}>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            ${probe.map(item => html`
              <div key=${item.path} class="p-3 rounded-xl bg-black border border-sand-border space-y-1">
                <div class="text-[11px] font-semibold text-white truncate">${item.label}</div>
                <div class="text-[10.5px] font-mono text-sand-muted truncate">${item.path}</div>
                <div class=${'text-xs font-mono font-bold ' + (item.status === item.expected ? 'text-[#bcefd5]' : (item.status === 401 ? 'text-[#efdfbc]' : 'text-[#c22887]'))}>${item.status || 'offline'} / ${item.expected}</div>
              </div>
            `)}
          </div>
        <//>
      </section>

      <section id="cli" class="space-y-4">
        <${SectionTitle} title="Command reference" hint="Copy a command into a terminal in the project folder." icon="terminal" />
        <${Card} class="space-y-4">
          <label class="block relative"><${Icon} name="search" class="w-4 h-4 absolute left-3 top-3 text-sand-muted" /><input value=${commandQuery} onInput=${event => setCommandQuery(event.currentTarget.value)} placeholder="Search commands..." class="w-full bg-black border border-sand-border rounded-xl pl-9 pr-3 py-2.5 text-xs text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover" /></label>
          ${visibleCommands.length === 0 ? html`<${EmptyState} title="No matching commands" description="Try help to see the full list." />` : html`
            <div class="space-y-2">
              ${visibleCommands.map(item => html`
                <div key=${item.command} class="p-3 rounded-xl bg-black border border-sand-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div class="min-w-0"><code class="text-[11px] font-mono text-white break-all">${item.command}</code><p class="text-[11px] text-sand-muted mt-1">${item.description}</p></div>
                  <${CopyButton} text=${item.command} label="Copy" />
                </div>
              `)}
            </div>
          `}
        <//>
      </section>

      <${Card} class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div><h2 class="text-sm font-bold text-white">Keep building</h2><p class="text-xs text-sand-secondary mt-1">Browse the expanded UI library or return to the full components demo.</p></div>
        <div class="flex flex-wrap gap-3 text-xs">
          <${Link} to="/demo/everything">Every Element &rarr;</${Link}>
          <${Link} to="/demo/elements">More Elements &rarr;</${Link}>
          <${Link} to="/demo/components">Components &rarr;</${Link}>
          <${Link} to="/demo/examples">Examples hub &rarr;</${Link}>
          <${Link} to="/demo/ideas">Ideas &rarr;</${Link}>
        </div>
      <//>
    </div>
  `;
}
