/* Shared Preact building blocks for the sandUI SPA.
   Every component keeps backwards-compatible defaults while exposing a small,
   consistent variant API: variant, size, disabled, loading and class. */
import { h } from 'https://esm.sh/preact@10.26.4';
import { useEffect, useRef } from 'https://esm.sh/preact@10.26.4/hooks';
import htm from 'https://esm.sh/htm@3.1.1';
import { useDialogFocus } from './overlay.js';

const htmlBound = htm.bind(h);

const HTML_ENTITY_MAP = {
  '&rarr;': '→', '&RightArrow;': '→',
  '&larr;': '←', '&LeftArrow;': '←',
  '&harr;': '↔', '&hArr;': '↔',
  '&nbsp;': '\u00a0', '&ndash;': '–', '&mdash;': '—', '&hellip;': '…'
};
const HTML_ENTITY_RE = /&(?:rarr|RightArrow|larr|LeftArrow|harr|hArr|nbsp|ndash|mdash|hellip);/gi;

function decodeHtmlEntities(text) {
  return text.replace(HTML_ENTITY_RE, match => HTML_ENTITY_MAP[match.toLowerCase()] || match);
}

/* htm parses template strings itself, so HTML entities would otherwise appear
   as literal text. Decode the small set used by this project before binding. */
export function html(strings, ...values) {
  const decoded = strings.map(decodeHtmlEntities);
  decoded.raw = decoded;
  return htmlBound(decoded, ...values);
}

export function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    try { window.lucide.createIcons(); }
    catch (err) { console.warn('Icon refresh failed', err); }
  }
}

let idCounter = 0;
export function useId(prefix = 'sand') {
  const ref = useRef(null);
  if (!ref.current) {
    idCounter += 1;
    ref.current = prefix + '-' + idCounter;
  }
  return ref.current;
}

export function useIcons(deps) {
  useEffect(() => {
    refreshIcons();
  }, deps || []);
}

export function Icon({ name, class: cls = 'w-4 h-4', title, decorative = true }) {
  return html`<i data-lucide=${name} class=${cls} role=${decorative ? null : 'img'} aria-label=${decorative ? null : title} aria-hidden=${decorative ? 'true' : null}></i>`;
}

function classNames() {
  return Array.prototype.slice.call(arguments).filter(Boolean).join(' ');
}

export function Card({
  children,
  class: cls = '',
  variant = 'default',
  interactive = false,
  filter = true,
  as = 'div',
  id,
  role
}) {
  const resolved = interactive && variant === 'default' ? 'interactive' : variant;
  const Tag = as;
  return html`
    <${Tag}
      id=${id}
      role=${role}
      class=${classNames('sand-card sand-card--' + resolved, cls, filter ? 'filterable-item' : null)}
    >${children}<//>
  `;
}

export function PageHead({ eyebrow, title, description, icon, breadcrumb }) {
  const crumbs = Array.isArray(breadcrumb) && breadcrumb.length ? breadcrumb : [{ label: 'Overview', to: '/' }, { label: title }];
  return html`
    <div class="space-y-3">
      <nav aria-label="Breadcrumb" class="flex flex-wrap items-center gap-2 text-[11px] text-sand-muted">
        ${crumbs.map((item, index) => html`
          <span key=${index} class="flex items-center gap-2">
            ${index > 0 ? html`<span aria-hidden="true">/</span>` : null}
            ${item.to ? html`<${Link} to=${item.to} class="hover:text-white transition">${item.label}</${Link}>` : html`<span class="theme-text-primary" aria-current="page">${item.label}</span>`}
          </span>
        `)}
      </nav>
      <div class="flex items-start gap-3">
        ${icon ? html`<div class="sand-icon-box theme-icon-active w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"><${Icon} name=${icon} class="w-5 h-5" /></div>` : null}
        <div class="space-y-1.5 min-w-0">
          ${eyebrow ? html`<div class="text-[10.5px] uppercase tracking-[0.16em] font-mono theme-text-primary">${eyebrow}</div>` : null}
          <h1 class="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-white">${title}</h1>
          ${description ? html`<p class="text-sand-secondary text-[15px] max-w-3xl leading-relaxed">${description}</p>` : null}
        </div>
      </div>
    </div>
  `;
}

export function SectionTitle({ title, hint, icon, action }) {
  return html`
    <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
      <div>
        <h2 class="text-lg font-bold text-white flex items-center gap-2">
          ${icon ? html`<${Icon} name=${icon} class="w-4 h-4 theme-text-primary" />` : null}
          ${title}
        </h2>
        ${hint ? html`<p class="text-xs text-sand-secondary mt-1">${hint}</p>` : null}
      </div>
      ${action || null}
    </div>
  `;
}

export function StatTile({ label, value, icon, accent = 'petal', hint, trend }) {
  return html`
    <${Card} class="sand-stat-tile">
      <div class="flex items-start justify-between gap-4">
        <div class="space-y-2 min-w-0">
          <div class="text-[11px] text-sand-muted">${label}</div>
          <div class="text-2xl font-bold font-mono text-white break-words">${value}</div>
          ${hint ? html`<div class="text-[11px] text-sand-secondary">${hint}</div>` : null}
          ${trend ? html`<div class="text-[10.5px] font-mono theme-text-primary">${trend}</div>` : null}
        </div>
        ${icon ? html`<div class=${'sand-icon-box ' + accent}><${Icon} name=${icon} class="w-4 h-4" /></div>` : null}
      </div>
    <//>
  `;
}

export function StatusBadge({ status, tone }) {
  const map = {
    submitted: { label: 'Submitted', cls: 'bg-sand-pill border border-sand-border text-sand-secondary' },
    demo: { label: 'Demo made', cls: 'bg-[#bcd5ef]/15 text-[#bcd5ef]' },
    implemented: { label: 'Implemented', cls: 'bg-[#bcefd5]/15 text-[#bcefd5]' }
  };
  const tones = {
    neutral: 'bg-sand-pill border border-sand-border text-sand-secondary',
    primary: 'theme-chip',
    success: 'bg-[#bcefd5]/15 text-[#bcefd5]',
    warning: 'bg-[#efdfbc]/15 text-[#efdfbc]',
    error: 'bg-[#c22887]/15 text-[#efbcd5]',
    info: 'bg-[#bcd5ef]/15 text-[#bcd5ef]'
  };
  const item = map[status] || { label: status || 'Status', cls: tones.neutral };
  return html`<span class=${'inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold ' + (tone ? tones[tone] || tones.neutral : item.cls)}>${item.label}</span>`;
}

export function Button({
  children,
  onClick,
  accent = false,
  variant,
  size = 'md',
  class: cls = '',
  type = 'button',
  disabled = false,
  loading = false,
  fullWidth = false,
  icon,
  iconPosition = 'left',
  title,
  ariaLabel,
  id,
  radius
}) {
  const resolved = variant || (accent ? 'primary' : 'secondary');
  const inactive = disabled || loading;
  const handleClick = event => {
    if (inactive) {
      event.preventDefault();
      return;
    }
    if (onClick) onClick(event);
  };
  const glyph = icon ? html`<${Icon} name=${icon} class="w-4 h-4" />` : null;
  const radiusStyle = radius == null ? null : { borderRadius: Math.max(0, Math.min(24, radius)) + 'px' };

  return html`
    <button
      id=${id}
      type=${type}
      title=${title}
      aria-label=${ariaLabel}
      aria-busy=${loading ? 'true' : null}
      disabled=${inactive}
      onClick=${handleClick}
      style=${radiusStyle}
      class=${classNames(
        'sand-btn sand-btn--' + resolved,
        'sand-btn--' + size,
        fullWidth ? 'sand-btn--full' : null,
        loading ? 'is-loading' : null,
        cls
      )}
    >
      ${loading ? html`<${Spinner} pattern="ring" size="xs" speed="fast" />` : null}
      ${!loading && icon && iconPosition !== 'right' ? glyph : null}
      <span>${children}</span>
      ${!loading && icon && iconPosition === 'right' ? glyph : null}
    </button>
  `;
}

export function PillButton({ active = false, children, onClick, class: cls = '', ariaLabel, disabled = false }) {
  return html`
    <button
      type="button"
      aria-pressed=${active ? 'true' : 'false'}
      aria-label=${ariaLabel}
      disabled=${disabled}
      onClick=${onClick}
      class=${classNames('sand-pill-button', active ? 'active' : '', cls)}
    >${children}</button>
  `;
}

export function Switch({ checked = false, onChange, label, disabled = false, id, showLabel = false }) {
  const change = value => {
    if (!disabled && typeof onChange === 'function') onChange(value);
  };
  const control = html`
    <button
      id=${id}
      type="button"
      role="switch"
      aria-checked=${checked ? 'true' : 'false'}
      aria-label=${label || 'Toggle'}
      disabled=${disabled}
      onClick=${() => change(!checked)}
      class=${classNames('sand-switch', 'has-thumb', checked ? 'on' : '', disabled ? 'is-disabled' : '')}
    ><span class="sand-switch-thumb" aria-hidden="true"></span></button>
  `;
  if (!showLabel) return control;
  return html`<span class="inline-flex items-center gap-2.5">${control}<label htmlFor=${id} class="text-xs text-sand-secondary">${label}</label></span>`;
}

export function Progress({ value, label, color = 'theme-bg-primary', variant = 'primary', size = 'md', showValue = true }) {
  const safe = Math.max(0, Math.min(100, Number(value) || 0));
  return html`
    <div class="space-y-1.5 sand-progress sand-progress--${variant} sand-progress--${size}">
      ${label || showValue ? html`
        <div class="flex justify-between text-xs">
          <span class="text-sand-secondary">${label}</span>
          ${showValue ? html`<span class="font-mono text-white">${safe}%</span>` : null}
        </div>
      ` : null}
      <div
        class="w-full h-2 rounded-full bg-black border border-sand-border overflow-hidden"
        role="progressbar"
        aria-label=${label || 'Progress'}
        aria-valuemin="0"
        aria-valuemax="100"
        aria-valuenow=${safe}
      >
        <div class=${'h-full rounded-full ' + color} style=${'width:' + safe + '%'}></div>
      </div>
    </div>
  `;
}

export const SPINNER_PATTERNS = [
  { value: 'ring', label: 'Ring', description: 'The classic accent arc with a soft track.' },
  { value: 'orbit', label: 'Orbit', description: 'Eight dots circling the accent color.' },
  { value: 'comet', label: 'Comet', description: 'A bright arc with a trailing highlight.' },
  { value: 'dots', label: 'Dots', description: 'Three bouncing dots.' },
  { value: 'bars', label: 'Bars', description: 'Five animated equalizer bars.' },
  { value: 'wave', label: 'Wave', description: 'A travelling sine wave of dots.' },
  { value: 'grid', label: 'Grid', description: 'A 3 by 3 fading matrix.' },
  { value: 'pulse', label: 'Pulse', description: 'Concentric breathing circles.' },
  { value: 'spiral', label: 'Spiral', description: 'A masked conic-gradient spiral.' },
  { value: 'flip', label: 'Flip', description: 'A soft rotating square.' }
];

const SPINNER_PARTS = {
  ring: 0,
  orbit: 8,
  comet: 3,
  dots: 3,
  bars: 5,
  wave: 5,
  grid: 9,
  pulse: 2,
  spiral: 1,
  flip: 1
};

function spinnerSizeValue(size) {
  const presets = { xs: 12, sm: 16, md: 24, lg: 40, xl: 56 };
  if (presets[size]) return presets[size];
  const numeric = Number(size);
  return Number.isFinite(numeric) && numeric > 0 ? Math.min(96, numeric) : presets.md;
}

function spinnerDurationValue(speed) {
  const presets = { slow: 1.8, normal: 1, fast: 0.55 };
  if (presets[speed]) return presets[speed];
  const numeric = Number(speed);
  return Number.isFinite(numeric) && numeric > 0 ? Math.min(4, Math.max(0.2, numeric)) : 1;
}

export function Spinner({
  pattern = 'orbit',
  size = 'md',
  speed = 1,
  reverse = false,
  color,
  label,
  class: cls = ''
}) {
  const resolved = SPINNER_PARTS[pattern] ? pattern : 'orbit';
  const count = SPINNER_PARTS[resolved];
  const parts = [];
  const cometPoints = [[40, 4], [82, 40], [50, 84]];
  for (let index = 0; index < count; index += 1) {
    const style = ['--i:' + index];
    if (resolved === 'grid') style.push('--x:' + (index % 3), '--y:' + Math.floor(index / 3));
    if (resolved === 'comet') {
      style.push('--cx:' + cometPoints[index % cometPoints.length][0] + '%');
      style.push('--cy:' + cometPoints[index % cometPoints.length][1] + '%');
    }
    parts.push(html`<span key=${index} class="sand-spinner-part" style=${style.join(';')}></span>`);
  }
  const style = [
    '--spinner-size:' + spinnerSizeValue(size) + 'px',
    '--spinner-duration:' + spinnerDurationValue(speed) + 's',
    '--spinner-direction:' + (reverse ? 'reverse' : 'normal'),
    color ? 'color:' + color : null
  ].filter(Boolean).join(';');
  return html`
    <span
      class=${classNames('sand-spinner', 'sand-spinner--' + resolved, cls)}
      data-pattern=${resolved}
      style=${style}
      role=${label ? 'status' : null}
      aria-label=${label || null}
      aria-hidden=${label ? null : 'true'}
    >
      <span class="sand-spinner-stage" aria-hidden="true">${parts}</span>
      ${label ? html`<span class="sr-only">${label}</span>` : null}
    </span>
  `;
}

export function CodeBlock({ code, id, filename, language = 'text', download = true, wrap = true }) {
  const text = String(code == null ? '' : code);
  const copy = () => {
    const ok = window.safeCopy ? window.safeCopy(text) : false;
    if (window.showToast) {
      window.showToast(ok ? 'Copied code block' : 'Copy failed. Select the text and copy manually.', ok ? 'mint' : 'magenta');
    }
  };
  const downloadCode = () => {
    try {
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename || 'sandui-example.txt';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      if (window.showToast) window.showToast('Downloaded ' + link.download, 'mint');
    } catch (err) {
      if (window.showToast) window.showToast('Download failed in this browser', 'magenta');
    }
  };
  return html`
    <div class="sand-code-block">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="text-[11px] font-mono text-sand-muted">${filename || id || language}</span>
          <span class="text-[10px] uppercase tracking-wide text-sand-muted">${language}</span>
        </div>
        <div class="flex items-center gap-3">
          <button type="button" onClick=${copy} class="sand-code-action"><${Icon} name="copy" class="w-3.5 h-3.5" />Copy</button>
          ${download ? html`<button type="button" onClick=${downloadCode} class="sand-code-action"><${Icon} name="download" class="w-3.5 h-3.5" />Download</button>` : null}
        </div>
      </div>
      <pre tabindex="0" class=${classNames('font-mono text-[11px] text-sand-secondary leading-relaxed', wrap ? 'whitespace-pre-wrap' : 'overflow-x-auto')}>${text}</pre>
    </div>
  `;
}

export function routeLink(event) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const href = event.currentTarget.getAttribute('href');
  if (!href || /^(https?:)?\/\//.test(href)) return;
  if (window.sandNavigate) {
    event.preventDefault();
    window.sandNavigate(href);
  }
}

function stripTrailingArrow(value) {
  if (typeof value === 'string') return value.replace(/(?:\s*(?:→|&(?:rarr|RightArrow);))\s*$/i, '');
  if (Array.isArray(value)) return value.map(stripTrailingArrow);
  return value;
}

export function Link({ to, children, class: cls = 'theme-text-primary hover:underline', ariaLabel, title, external = false, arrow = true }) {
  const isExternal = external || /^(https?:)?\/\//.test(String(to || ''));
  return html`
    <a
      href=${to}
      aria-label=${ariaLabel}
      title=${title}
      onClick=${isExternal ? null : routeLink}
      target=${isExternal ? '_blank' : null}
      rel=${isExternal ? 'noopener noreferrer' : null}
      class=${cls}
    >${stripTrailingArrow(children)}${arrow ? html`<span aria-hidden="true" class="inline-block ml-0.5">→</span>` : null}</a>
  `;
}

export function EmptyState({ title, description, icon = 'inbox', action }) {
  return html`
    <div class="py-10 text-center space-y-2">
      <div class="sand-icon-box lavender w-10 h-10 rounded-xl flex items-center justify-center mx-auto"><${Icon} name=${icon} class="w-5 h-5" /></div>
      <div class="text-sm font-semibold text-white">${title}</div>
      <p class="text-xs text-sand-secondary">${description}</p>
      ${action || null}
    </div>
  `;
}

export function Tooltip({ content, children, label = 'More information' }) {
  return html`
    <span class="sand-tooltip">
      ${children}
      <span role="tooltip" class="sand-tooltip-content">${content}</span>
      <span class="sr-only">${label}</span>
    </span>
  `;
}

export function Tabs({ items, value, onChange, label = 'Tabs', class: cls = '' }) {
  const uid = useId('sand-tabs');
  const list = Array.isArray(items) ? items : [];
  const select = index => {
    const item = list[(index + list.length) % list.length];
    if (item && onChange) onChange(item.value != null ? item.value : item.label);
  };
  const handleKey = event => {
    const current = event.currentTarget.getAttribute('data-tab-index');
    const index = Number(current || 0);
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); select(index + 1); }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); select(index - 1); }
    if (event.key === 'Home') { event.preventDefault(); select(0); }
    if (event.key === 'End') { event.preventDefault(); select(list.length - 1); }
  };
  return html`
    <div role="tablist" aria-label=${label} class=${classNames('sand-tabs', cls)}>
      ${list.map((item, index) => {
        const itemValue = item.value != null ? item.value : item.label;
        const active = value === itemValue;
        return html`
          <button
            key=${itemValue + index}
            type="button"
            role="tab"
            id=${item.id || (uid + '-' + index)}
            aria-selected=${active ? 'true' : 'false'}
            aria-controls=${item.panelId || (uid + '-panel-' + index)}
            tabindex=${active ? '0' : '-1'}
            data-tab-index=${index}
            onKeyDown=${handleKey}
            onClick=${() => select(index)}
            class=${classNames('sand-tab', active ? 'active' : '')}
          >${item.label}</button>
        `;
      })}
    </div>
  `;
}

export function Modal({ open, onClose, title, description, children, footer, size = 'md' }) {
  const backdropRef = useRef(null);
  const uid = useId('sand-modal');
  useDialogFocus(open, backdropRef, onClose);

  if (!open) return null;
  return html`
    <div ref=${backdropRef} class="sand-modal-backdrop" onMouseDown=${event => { if (event.target === event.currentTarget) onClose && onClose(); }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby=${uid + '-title'}
        aria-describedby=${description ? uid + '-description' : null}
        tabindex="-1"
        class=${'sand-card sand-modal sand-modal--' + size}
      >
        <div class="flex items-start justify-between gap-3">
          <div class="space-y-1">
            <h2 id=${uid + '-title'} class="text-lg font-bold text-white">${title}</h2>
            ${description ? html`<p id=${uid + '-description'} class="text-xs text-sand-secondary">${description}</p>` : null}
          </div>
          <button type="button" class="sand-chip-remove" aria-label="Close dialog" onClick=${onClose}>x</button>
        </div>
        <div class="pt-2">${children}</div>
        ${footer ? html`<div class="flex justify-end gap-2 pt-2">${footer}</div>` : null}
      </div>
    </div>
  `;
}
