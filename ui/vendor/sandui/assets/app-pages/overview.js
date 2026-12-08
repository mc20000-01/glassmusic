/* Overview page for the Preact SPA. */
import { useState } from 'https://esm.sh/preact@10.26.4/hooks';
import { html, Icon, Card, StatTile, Link, PageHead, SectionTitle, useIcons, routeLink } from './shared.js';

function AppIcon({ app, index, href }) {
  const style = 'background:linear-gradient(145deg,' + app.innerBg + ' 0%,' + app.outerBg + ' 130%);animation-delay:' + (index * 0.35).toFixed(2) + 's;box-shadow:inset 0 1px 0 rgba(255,255,255,0.35),0 12px 26px -14px rgba(0,0,0,0.9);';
  return html`
    <a href=${href} onClick=${routeLink} class="sand-app-tile flex flex-col items-center gap-2.5">
      <div class="sand-app-icon w-20 h-20 flex items-center justify-center text-black" style=${style}>
        <span class="absolute inset-x-3 top-2 h-1 rounded-full bg-black/20"></span>
        <span class="sand-app-glyph w-12 h-12 rounded-2xl flex items-center justify-center bg-black/10">
          <${Icon} name=${app.icon} class="w-7 h-7 stroke-[1.75]" />
        </span>
      </div>
      <span class="sand-app-label text-center">
        <span class="block text-[13px] font-semibold text-white">${app.name}</span>
        <span class="block text-[11px] text-sand-secondary">${app.desc.split(' ')[0]}</span>
      </span>
    </a>
  `;
}

export function OverviewPage() {
  const [orbitKey, setOrbitKey] = useState(0);
  const palettes = Object.keys(window.themePalettes || {}).filter(key => key !== 'custom');
  const apps = (window.appsData || []).slice(0, 5);

  useIcons([orbitKey]);

  const choosePalette = key => {
    if (window.setThemePalette) window.setThemePalette(key);
    setOrbitKey(key);
  };

  return html`
    <div class="spa-page space-y-12">
      <section class="ui-section space-y-8">
        <div class="relative overflow-hidden sand-card p-7 sm:p-10">
          <div class="absolute inset-0 sand-spectrum-line opacity-40"></div>
          <div class="relative grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-8 items-center">
            <div class="space-y-5">
              <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-sand-pill border border-sand-border text-[11px] font-mono text-sand-secondary">
                <span class="w-2 h-2 rounded-full theme-dot-primary"></span>
                Preact powered component system
              </div>
              <h1 class="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-[-0.045em] leading-[1.02] text-white">
                Interface pieces for <span class="theme-text-primary">true black</span> displays.
              </h1>
              <p class="text-base sm:text-lg text-sand-secondary max-w-2xl leading-relaxed">
                sandUI is a linked playground of palettes, primitives, components and full-screen demos. Every section is built from small reusable Preact pieces.
              </p>
              <div class="flex flex-wrap gap-3">
                <${Link} to="/demo/toolkit" class="px-4 py-2.5 rounded-xl theme-bg-primary text-xs font-semibold hover:brightness-105 transition">Open the toolkit</${Link}>
                <${Link} to="/demo/components" class="px-4 py-2.5 rounded-xl bg-sand-surface border border-sand-border text-xs font-semibold text-sand-secondary hover:text-white transition">Full components</${Link}>
              </div>
              <div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-sand-muted">
                <span>28 linked pages</span><span>5 palettes</span><span>No build step</span><span>Ideas tracked by status</span>
              </div>
            </div>

            <div class="relative h-[300px] flex items-center justify-center">
              <div class="orbit-ring absolute w-[250px] h-[250px] rounded-full border border-dashed border-sand-border"></div>
              <div class="orbit-ring orbit-ring-reverse absolute w-[190px] h-[190px] rounded-full border border-dashed border-sand-border/70"></div>
              <div class="orbit-ring absolute w-[130px] h-[130px] rounded-full border border-sand-border/60"></div>
              <div class="relative z-10 w-24 h-24 rounded-3xl theme-bg-primary flex items-center justify-center shadow-2xl">
                <${Icon} name="layers" class="w-10 h-10 text-black" />
              </div>
              <div class="orbit-dot absolute w-8 h-8 rounded-lg bg-[#efbcd5] flex items-center justify-center text-black"><${Icon} name="palette" class="w-4 h-4" /></div>
              <div class="orbit-dot orbit-dot-slow absolute w-8 h-8 rounded-lg bg-[#bcefd5] flex items-center justify-center text-black"><${Icon} name="component" class="w-4 h-4" /></div>
              <div class="orbit-dot orbit-dot-slower absolute w-8 h-8 rounded-lg bg-[#bcd5ef] flex items-center justify-center text-black"><${Icon} name="box" class="w-4 h-4" /></div>
            </div>
          </div>
        </div>
      </section>

      <section class="ui-section space-y-6">
        <${SectionTitle} title="Featured modules" hint="App icons, not list cards. Hover to wake them up." icon="folder-kanban" />
        <div class="grid grid-cols-2 sm:grid-cols-5 gap-x-4 gap-y-8 py-2">
          ${apps.map((app, index) => html`<${AppIcon} key=${app.id} app=${app} index=${index} href="/demo/apps" />`)}
        </div>
      </section>

      <section class="ui-section grid grid-cols-1 lg:grid-cols-3 gap-5">
        <${StatTile} label="Theme palettes" value=${palettes.length} icon="palette" accent="petal" />
        <${StatTile} label="Reusable blocks" value="24" icon="blocks" accent="mint" />
        <${StatTile} label="Ideas with a demo path" value="3 stages" icon="lightbulb" accent="sky" />
      </section>

      <section class="ui-section grid grid-cols-1 lg:grid-cols-2 gap-5">
        <${Card}>
          <div class="space-y-4">
            <${SectionTitle} title="Live palettes" hint="Switch the entire system from one place." icon="palette" />
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              ${palettes.map(key => {
                const palette = window.themePalettes[key];
                return html`
                  <button key=${key} onClick=${() => choosePalette(key)} class="p-3 rounded-xl bg-black border border-sand-border hover:border-sand-borderHover text-left transition cursor-pointer">
                    <div class="w-full h-8 rounded-lg mb-2" style=${'background:' + palette.primary}></div>
                    <div class="text-[11px] font-semibold text-white capitalize">${key}</div>
                    <div class="font-mono text-[10px] text-sand-secondary">${palette.primary}</div>
                  </button>
                `;
              })}
            </div>
          </div>
        <//>

        <${Card}>
          <div class="space-y-4">
            <${SectionTitle} title="Where to go next" hint="Everything links back to something else." icon="git-branch" />
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <${Link} to="/demo/toolkit" class="p-3 rounded-xl bg-black border border-sand-border hover:border-sand-borderHover text-sand-secondary hover:text-white transition">Build toolkit</${Link}>
              <${Link} to="/demo/studio" class="p-3 rounded-xl bg-black border border-sand-border hover:border-sand-borderHover text-sand-secondary hover:text-white transition">Component studio</${Link}>
              <${Link} to="/demo/web-elements" class="p-3 rounded-xl bg-black border border-sand-border hover:border-sand-borderHover text-sand-secondary hover:text-white transition">HTML elements</${Link}>
              <${Link} to="/demo/elements" class="p-3 rounded-xl bg-black border border-sand-border hover:border-sand-borderHover text-sand-secondary hover:text-white transition">More UI elements</${Link}>
              <${Link} to="/demo/everything" class="p-3 rounded-xl bg-black border border-sand-border hover:border-sand-borderHover text-sand-secondary hover:text-white transition">One of every element</${Link}>
              <${Link} to="/demo/components" class="p-3 rounded-xl bg-black border border-sand-border hover:border-sand-borderHover text-sand-secondary hover:text-white transition">Full components demo</${Link}>
              <${Link} to="/demo/examples" class="p-3 rounded-xl bg-black border border-sand-border hover:border-sand-borderHover text-sand-secondary hover:text-white transition">Focused examples</${Link}>
              <${Link} to="/demo/more-demos" class="p-3 rounded-xl bg-black border border-sand-border hover:border-sand-borderHover text-sand-secondary hover:text-white transition">More demos</${Link}>
              <${Link} to="/demo/ideas" class="p-3 rounded-xl bg-black border border-sand-border hover:border-sand-borderHover text-sand-secondary hover:text-white transition">User ideas and status</${Link}>
            </div>
            <div class="p-3.5 rounded-xl bg-black border border-sand-border text-xs text-sand-secondary leading-relaxed">
              Most ideas get a demo before they are implemented. Submit yours, then watch its status move from submitted to demo made to implemented.
            </div>
          </div>
        <//>
      </section>
    </div>
  `;
}
