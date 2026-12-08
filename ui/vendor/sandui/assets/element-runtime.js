/* ==========================================================================
   sandUI ELEMENT RUNTIME
   Drop-in custom element toolkit for plain HTML pages.

   <script src="/assets/core.js"></script>
   <link rel="stylesheet" href="/assets/styles.css">
   <script src="/assets/element-runtime.js"></script>

   <element data="button" variant="primary" icon="arrow-right">Continue</element>

   The runtime upgrades <element>, <sand-element>, [data-sand-element] and all
   <sand-*> named elements. It is dependency-free apart from the shared CSS and
   the optional Lucide icon/CDN + core.js helpers, which it loads when missing.
   ========================================================================== */
(function () {
  'use strict';

  var script = document.currentScript;
  var base = '';
  try {
    base = new URL('.', script && script.src ? script.src : location.href).href;
    if (!/\/$/.test(base)) base += '/';
  } catch (err) { base = '/'; }

  function assetUrl(path) {
    return new URL(path, base).href;
  }

  function sameUrl(left, right) {
    try { return new URL(left, location.href).href === new URL(right, location.href).href; }
    catch (err) { return left === right; }
  }

  function ensureStylesheet(href) {
    var links = document.querySelectorAll('link[rel="stylesheet"]');
    for (var i = 0; i < links.length; i += 1) {
      if (sameUrl(links[i].href, href)) return;
    }
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
  }

  function ensureScript(src, onload, ready) {
    var scripts = document.querySelectorAll('script[src]');
    for (var i = 0; i < scripts.length; i += 1) {
      if (!sameUrl(scripts[i].src, src)) continue;
      if (ready && ready()) {
        if (onload) onload();
      } else if (scripts[i].dataset && scripts[i].dataset.sanduiFailed === '1') {
        scripts[i].remove();
        var replacement = document.createElement('script');
        replacement.src = src;
        if (onload) replacement.addEventListener('load', onload, { once: true });
        replacement.addEventListener('error', function () { replacement.dataset.sanduiFailed = '1'; }, { once: true });
        document.head.appendChild(replacement);
      } else {
        if (onload) scripts[i].addEventListener('load', onload, { once: true });
        scripts[i].addEventListener('error', function () { scripts[i].dataset.sanduiFailed = '1'; }, { once: true });
      }
      return;
    }
    var tag = document.createElement('script');
    tag.src = src;
    if (onload) tag.addEventListener('load', onload, { once: true });
    tag.addEventListener('error', function () { tag.dataset.sanduiFailed = '1'; }, { once: true });
    document.head.appendChild(tag);
  }

  ensureStylesheet(assetUrl('styles.css'));
  if (!window.showToast) ensureScript(assetUrl('core.js'), null, function () { return Boolean(window.showToast); });
  if (!window.lucide) ensureScript('https://unpkg.com/lucide@0.468.0/dist/umd/lucide.min.js', refreshIcons, function () { return Boolean(window.lucide); });

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      try { window.lucide.createIcons(); }
      catch (err) { console.warn('Icon refresh failed', err); }
    }
  }

  function toast(message, accent) {
    if (typeof window.showToast === 'function') {
      window.showToast(message, accent || 'mint');
      return;
    }
    var box = document.getElementById('toastContainer');
    if (!box) {
      box = document.createElement('div');
      box.id = 'toastContainer';
      box.setAttribute('role', 'status');
      box.setAttribute('aria-live', 'polite');
      box.className = 'fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none';
      document.body.appendChild(box);
    }
    var item = document.createElement('div');
    item.className = 'sand-card px-4 py-3 text-xs text-white shadow-lg';
    item.textContent = message;
    box.appendChild(item);
    window.setTimeout(function () { item.remove(); }, 3200);
  }

  function make(tag, className, text, attrs) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = String(text);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        if (attrs[key] == null) return;
        if (key === 'style') node.setAttribute('style', attrs[key]);
        else if (key === 'dataset') {
          Object.keys(attrs[key]).forEach(function (dataKey) { node.dataset[dataKey] = attrs[key][dataKey]; });
        } else node.setAttribute(key, String(attrs[key]));
      });
    }
    return node;
  }

  function glyph(name, cls) {
    var icon = make('i', cls || 'w-4 h-4');
    icon.setAttribute('data-lucide', name || 'circle');
    icon.setAttribute('aria-hidden', 'true');
    return icon;
  }

  function attr(node, name, fallback) {
    var value = node.getAttribute(name);
    return value == null || value === '' ? fallback : value;
  }

  function bool(node, name, fallback) {
    var value = node.getAttribute(name);
    if (value == null) return !!fallback;
    return value !== 'false' && value !== '0' && value !== 'off';
  }

  function bodyText(node, attribute, fallback) {
    var value = attr(node, attribute, null);
    if (value != null) return value;
    var text = node.textContent.trim();
    return text || fallback;
  }

  function number(node, name, fallback, min, max) {
    var raw = Number(attr(node, name, fallback));
    if (!isFinite(raw)) raw = Number(fallback);
    return Math.max(min, Math.min(max, raw));
  }

  var MAX_LIST_ITEMS = 200;
  function splitList(value, separator) {
    return String(value == null ? '' : value).split(separator).slice(0, MAX_LIST_ITEMS);
  }

  function clampNumber(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function formatRating(value) {
    return String(Number(Number(value).toFixed(2)));
  }

  function token(value, allowed, fallback) {
    var text = String(value || '').toLowerCase();
    return allowed.indexOf(text) >= 0 ? text : fallback;
  }

  function iconToken(value) {
    var text = String(value || '').toLowerCase();
    return /^[a-z0-9-]{1,40}$/.test(text) ? text : null;
  }

  function safeHref(value) {
    var text = String(value || '').trim();
    if (!text || /[\u0000-\u001f\u007f]/.test(text) || text.charAt(0) === '/' && text.charAt(1) === '/') return '#';
    if (/^[a-z][a-z0-9+.-]*:/i.test(text)) {
      if (/^https?:\/\//i.test(text) || /^mailto:[^\s<>"']+$/i.test(text)) return text;
      return '#';
    }
    return text;
  }

  var BUTTON_VARIANTS = ['primary', 'secondary', 'outline', 'ghost', 'danger', 'success'];
  var SIZES = ['xs', 'sm', 'md', 'lg', 'xl'];
  var TONES = ['neutral', 'primary', 'success', 'warning', 'error', 'info'];

  var SPINNER_PATTERNS = ['ring', 'orbit', 'comet', 'dots', 'bars', 'wave', 'grid', 'pulse', 'spiral', 'flip'];
  var SPINNER_PARTS = { ring: 0, orbit: 8, comet: 3, dots: 3, bars: 5, wave: 5, grid: 9, pulse: 2, spiral: 1, flip: 1 };
  var COMET_POINTS = [[40, 4], [82, 40], [50, 84]];

  function spinnerSize(value) {
    var presets = { xs: 12, sm: 16, md: 24, lg: 40, xl: 56 };
    var key = String(value || '').toLowerCase();
    if (Object.prototype.hasOwnProperty.call(presets, key)) return presets[key];
    var numeric = Number(value);
    if (!isFinite(numeric) || numeric <= 0) return presets.md;
    return Math.min(96, Math.round(numeric));
  }

  function spinnerDuration(value) {
    var presets = { slow: 1.8, normal: 1, fast: 0.55 };
    var key = String(value || '').toLowerCase();
    if (Object.prototype.hasOwnProperty.call(presets, key)) return presets[key];
    var numeric = Number(value);
    if (!isFinite(numeric) || numeric <= 0) return 1;
    return Math.min(4, Math.max(0.2, numeric));
  }

  function safeColor(value) {
    var color = String(value || '').trim();
    if (/^#[0-9a-f]{3,8}$/i.test(color)) return color;
    if (/^rgb\([\d\s,%.]+\)$/i.test(color)) return color;
    if (/^var\(--[a-z0-9-]+\)$/i.test(color)) return color;
    if (/^[a-z]+$/i.test(color)) return color;
    return null;
  }

  function createSpinner(options) {
    var settings = options || {};
    var requested = String(settings.pattern || 'orbit').toLowerCase();
    var pattern = SPINNER_PATTERNS.indexOf(requested) >= 0 ? requested : 'orbit';
    var count = SPINNER_PARTS[pattern];
    var spinner = make('span', 'sand-spinner sand-spinner--' + pattern, null, { 'data-pattern': pattern });
    spinner.style.setProperty('--spinner-size', spinnerSize(settings.size || 'md') + 'px');
    spinner.style.setProperty('--spinner-duration', spinnerDuration(settings.speed || 1) + 's');
    spinner.style.setProperty('--spinner-direction', settings.reverse ? 'reverse' : 'normal');
    var color = safeColor(settings.color);
    if (color) spinner.style.color = color;
    if (settings.label) {
      spinner.setAttribute('role', 'status');
      spinner.setAttribute('aria-label', String(settings.label));
    } else {
      spinner.setAttribute('aria-hidden', 'true');
    }
    var stage = make('span', 'sand-spinner-stage');
    for (var index = 0; index < count; index += 1) {
      var part = make('span', 'sand-spinner-part');
      part.style.setProperty('--i', index);
      if (pattern === 'grid') {
        part.style.setProperty('--x', index % 3);
        part.style.setProperty('--y', Math.floor(index / 3));
      }
      if (pattern === 'comet') {
        part.style.setProperty('--cx', COMET_POINTS[index % COMET_POINTS.length][0] + '%');
        part.style.setProperty('--cy', COMET_POINTS[index % COMET_POINTS.length][1] + '%');
      }
      stage.appendChild(part);
    }
    spinner.appendChild(stage);
    return spinner;
  }

  function wrap(node, children, className) {
    node.replaceChildren.apply(node, children);
    if (className) node.classList.add(className);
    node.classList.add('sand-web-element');
    node.setAttribute('data-rendered', node.getAttribute('data') || node.tagName.toLowerCase().replace('sand-', ''));
  }

  var RENDERERS = {};

  RENDERERS.button = function (node) {
    var text = bodyText(node, 'label', 'Button');
    var variant = token(attr(node, 'variant', 'primary'), BUTTON_VARIANTS, 'primary');
    var size = token(attr(node, 'size', 'md'), SIZES, 'md');
    var icon = iconToken(attr(node, 'icon', null));
    var disabled = bool(node, 'disabled', false);
    var loading = bool(node, 'loading', false);
    var button = make('button', 'sand-btn sand-btn--' + variant + ' sand-btn--' + size, null, { type: 'button', disabled: disabled ? '' : null, 'aria-busy': loading ? 'true' : null });
    if (loading) {
      button.appendChild(createSpinner({ pattern: attr(node, 'spinner-pattern', 'ring'), size: 'xs', speed: attr(node, 'spinner-speed', 'fast') }));
    } else if (icon) button.appendChild(glyph(icon));
    button.appendChild(make('span', null, text));
    button.addEventListener('click', function () { toast(text + ' pressed', accentFor(variant)); });
    wrap(node, [button], 'sand-web-element--button');
  };
  RENDERERS['primary-button'] = RENDERERS.button;
  RENDERERS.action = RENDERERS.button;

  RENDERERS.card = function (node) {
    var title = bodyText(node, 'title', 'Card title');
    var text = attr(node, 'body', node.textContent.trim() || 'Reusable sandUI card surface.');
    var card = make('div', 'sand-card sand-card--' + token(attr(node, 'variant', 'default'), ['default', 'elevated', 'outlined', 'transparent'], 'default') + ' p-5 space-y-3');
    var iconBox = make('div', 'sand-icon-box lavender');
    iconBox.appendChild(glyph(iconToken(attr(node, 'icon', 'layers')) || 'layers'));
    card.appendChild(iconBox);
    card.appendChild(make('h3', 'text-base font-bold text-white', title));
    card.appendChild(make('p', 'text-xs text-sand-secondary leading-relaxed', text));
    wrap(node, [card], 'sand-web-element--card');
  };

  RENDERERS.pill = function (node) {
    var label = bodyText(node, 'label', 'Pill');
    var active = bool(node, 'active', true);
    var button = make('button', 'sand-pill-button' + (active ? ' active' : ''), label, { type: 'button', 'aria-pressed': active ? 'true' : 'false' });
    var current = active;
    button.addEventListener('click', function () {
      current = !current;
      button.classList.toggle('active', current);
      button.setAttribute('aria-pressed', current ? 'true' : 'false');
      toast(label + (current ? ' enabled' : ' disabled'), 'sky');
    });
    wrap(node, [button], 'sand-web-element--pill');
  };
  RENDERERS['pill-button'] = RENDERERS.pill;

  RENDERERS.switch = function (node) {
    var label = bodyText(node, 'label', 'Enabled');
    var checked = bool(node, 'checked', true);
    var row = make('div', 'flex items-center gap-3');
    var button = make('button', 'sand-switch has-thumb' + (checked ? ' on' : ''), null, { type: 'button', role: 'switch', 'aria-checked': checked ? 'true' : 'false', 'aria-label': label });
    button.appendChild(make('span', 'sand-switch-thumb', null, { 'aria-hidden': 'true' }));
    var caption = make('span', 'text-xs text-sand-secondary', checked ? 'On' : 'Off');
    button.addEventListener('click', function () {
      checked = !checked;
      button.classList.toggle('on', checked);
      button.setAttribute('aria-checked', checked ? 'true' : 'false');
      caption.textContent = checked ? 'On' : 'Off';
      toast(label + ' ' + (checked ? 'enabled' : 'disabled'), checked ? 'mint' : 'magenta');
    });
    row.appendChild(button);
    row.appendChild(caption);
    wrap(node, [row], 'sand-web-element--switch');
  };
  RENDERERS.toggle = RENDERERS.switch;

  RENDERERS.progress = function (node) {
    var value = number(node, 'value', 68, 0, 100);
    var label = bodyText(node, 'label', 'Progress');
    var stack = make('div', 'w-full max-w-sm space-y-2');
    var meta = make('div', 'flex justify-between text-[11px]');
    meta.appendChild(make('span', 'text-sand-secondary', label));
    var output = make('span', 'font-mono text-white', value + '%');
    meta.appendChild(output);
    var track = make('div', 'w-full h-2 rounded-full bg-black border border-sand-border overflow-hidden', null, { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(value), 'aria-label': label });
    var fill = make('div', 'h-full rounded-full theme-bg-primary');
    fill.style.width = value + '%';
    track.appendChild(fill);
    stack.appendChild(meta);
    stack.appendChild(track);
    if (bool(node, 'interactive', false)) {
      var range = make('input', 'sand-color-slider w-full', null, { type: 'range', min: '0', max: '100', value: String(value), 'aria-label': label + ' value' });
      range.addEventListener('input', function () {
        value = Number(range.value);
        fill.style.width = value + '%';
        output.textContent = value + '%';
        track.setAttribute('aria-valuenow', String(value));
      });
      stack.appendChild(range);
    }
    wrap(node, [stack], 'sand-web-element--progress');
  };

  RENDERERS.input = function (node) {
    var label = bodyText(node, 'label', 'Text field');
    var field = make('label', 'sand-field w-full max-w-sm');
    field.appendChild(make('span', 'sand-field-label', label));
    var input = make('input', 'sand-input', null, { type: attr(node, 'type', 'text'), value: attr(node, 'value', ''), placeholder: attr(node, 'placeholder', 'Enter a value') });
    field.appendChild(input);
    wrap(node, [field], 'sand-web-element--input');
  };
  RENDERERS['text-input'] = RENDERERS.input;

  RENDERERS.textarea = function (node) {
    var field = make('label', 'sand-field w-full max-w-sm');
    field.appendChild(make('span', 'sand-field-label', bodyText(node, 'label', 'Message')));
    var area = make('textarea', 'sand-textarea', null, { rows: attr(node, 'rows', '3'), maxlength: attr(node, 'maxlength', '400'), placeholder: attr(node, 'placeholder', 'Write something') });
    area.textContent = attr(node, 'value', '');
    field.appendChild(area);
    wrap(node, [field], 'sand-web-element--textarea');
  };

  RENDERERS.select = function (node) {
    var options = splitList(attr(node, 'options', 'OLED black,Elevated graphite,Graphite border'), ',');
    var field = make('label', 'sand-field w-full max-w-sm');
    field.appendChild(make('span', 'sand-field-label', bodyText(node, 'label', 'Choose an option')));
    var select = make('select', 'sand-select', null, { 'aria-label': attr(node, 'label', 'Choose an option') });
    options.forEach(function (option) {
      var value = option.trim();
      var item = make('option', null, value, { value: value });
      if (value === attr(node, 'value', null)) item.selected = true;
      select.appendChild(item);
    });
    field.appendChild(select);
    wrap(node, [field], 'sand-web-element--select');
  };

  RENDERERS.checkbox = function (node) {
    var label = bodyText(node, 'label', 'Notify me');
    var box = make('input', 'sand-check', null, { type: 'checkbox', id: 'sand-check-' + Math.random().toString(36).slice(2, 8) });
    box.checked = bool(node, 'checked', false);
    var row = make('label', 'flex items-center gap-2 text-xs text-sand-secondary cursor-pointer', null, { 'for': box.id });
    row.appendChild(box);
    row.appendChild(make('span', null, label));
    wrap(node, [row], 'sand-web-element--checkbox');
  };

  RENDERERS.range = function (node) {
    var value = number(node, 'value', 50, 0, 100);
    var stack = make('div', 'w-full max-w-sm space-y-2');
    var output = make('span', 'font-mono text-xs text-white', String(value));
    var range = make('input', 'sand-range w-full', null, { type: 'range', min: attr(node, 'min', '0'), max: attr(node, 'max', '100'), value: String(value), 'aria-label': bodyText(node, 'label', 'Range') });
    range.addEventListener('input', function () { output.textContent = range.value; });
    stack.appendChild(range);
    stack.appendChild(output);
    wrap(node, [stack], 'sand-web-element--range');
  };

  RENDERERS.alert = function (node) {
    var tone = token(attr(node, 'tone', 'info'), ['success', 'warning', 'error', 'info'], 'info');
    var colors = { success: '#bcefd5', warning: '#efdfbc', error: '#efbcd5', info: '#bcd5ef' };
    var alert = make('div', 'sand-alert sand-alert-' + tone + ' w-full max-w-lg');
    var dot = make('span', 'w-2 h-2 rounded-full mt-1.5 flex-shrink-0');
    dot.style.background = Object.prototype.hasOwnProperty.call(colors, tone) ? colors[tone] : colors.info;
    alert.appendChild(dot);
    var content = make('div', 'space-y-1');
    content.appendChild(make('strong', 'text-white text-xs', bodyText(node, 'title', 'Notice')));
    content.appendChild(make('p', 'text-[11px] text-sand-secondary', attr(node, 'body', 'A short status message.')));
    alert.appendChild(content);
    wrap(node, [alert], 'sand-web-element--alert');
  };

  RENDERERS.badge = function (node) {
    var badge = make('span', 'sand-chip ' + (bool(node, 'accent', true) ? 'sand-chip-accent' : ''), bodyText(node, 'label', 'Status'));
    wrap(node, [badge], 'sand-web-element--badge');
  };
  RENDERERS['status-badge'] = RENDERERS.badge;

  RENDERERS.chip = function (node) {
    var chip = make('span', 'sand-chip sand-chip-accent');
    chip.appendChild(make('span', null, bodyText(node, 'label', 'Label')));
    var remove = make('button', 'sand-chip-remove', 'x', { type: 'button', 'aria-label': 'Remove chip' });
    remove.addEventListener('click', function () { chip.remove(); toast('Chip removed', 'sky'); });
    chip.appendChild(remove);
    wrap(node, [chip], 'sand-web-element--chip');
  };

  RENDERERS.avatar = function (node) {
    var size = token(attr(node, 'size', 'md'), SIZES, 'md');
    var avatar = make('span', 'sand-avatar sand-avatar-' + size + (bool(node, 'presence', false) ? ' theme-bg-primary' : ''), bodyText(node, 'label', 'SU'));
    if (bool(node, 'presence', false)) avatar.appendChild(make('span', 'sand-presence online'));
    var avatarColor = safeColor(attr(node, 'color', null));
    if (avatarColor) avatar.style.background = avatarColor;
    wrap(node, [avatar], 'sand-web-element--avatar');
  };

  RENDERERS.stat = function (node) {
    var card = make('div', 'sand-card p-5 space-y-2');
    card.appendChild(make('div', 'text-[11px] text-sand-muted', bodyText(node, 'label', 'Metric')));
    card.appendChild(make('div', 'text-2xl font-bold font-mono text-white', attr(node, 'value', '0')));
    if (attr(node, 'hint', null)) card.appendChild(make('div', 'text-[11px] text-sand-secondary', attr(node, 'hint')));
    wrap(node, [card], 'sand-web-element--stat');
  };
  RENDERERS['stat-tile'] = RENDERERS.stat;

  RENDERERS.tabs = function (node) {
    var tabs = splitList(attr(node, 'items', 'Overview,Activity,Settings'), ',').map(function (item) { return item.trim(); });
    var wrapper = make('div', 'space-y-2');
    var bar = make('div', 'sand-tabs', null, { role: 'tablist' });
    var panel = make('p', 'text-[11px] text-sand-muted', tabs[0]);
    tabs.forEach(function (name, index) {
      var button = make('button', 'sand-tab' + (index === 0 ? ' active' : ''), name, { type: 'button', role: 'tab', 'aria-selected': index === 0 ? 'true' : 'false' });
      button.addEventListener('click', function () {
        Array.prototype.forEach.call(bar.children, function (child) { child.classList.remove('active'); child.setAttribute('aria-selected', 'false'); });
        button.classList.add('active');
        button.setAttribute('aria-selected', 'true');
        panel.textContent = name;
      });
      bar.appendChild(button);
    });
    wrapper.appendChild(bar);
    wrapper.appendChild(panel);
    wrap(node, [wrapper], 'sand-web-element--tabs');
  };

  RENDERERS.divider = function (node) {
    wrap(node, [make('div', 'sand-divider w-full max-w-sm')], 'sand-web-element--divider');
  };

  RENDERERS.skeleton = function (node) {
    var stack = make('div', 'w-full max-w-sm space-y-2');
    stack.appendChild(make('div', 'sand-skeleton h-3 w-3/5'));
    stack.appendChild(make('div', 'sand-skeleton h-3 w-4/5'));
    wrap(node, [stack], 'sand-web-element--skeleton');
  };

  RENDERERS.spinner = function (node) {
    var row = make('div', 'flex items-center gap-3');
    row.appendChild(createSpinner({
      pattern: attr(node, 'pattern', attr(node, 'data-pattern', 'orbit')),
      size: attr(node, 'size', 'md'),
      speed: attr(node, 'speed', 1),
      reverse: bool(node, 'reverse', false),
      color: attr(node, 'color', null)
    }));
    row.appendChild(make('span', 'text-xs text-sand-secondary', bodyText(node, 'label', 'Loading')));
    wrap(node, [row], 'sand-web-element--spinner');
  };

  RENDERERS.ring = function (node) {
    var value = number(node, 'value', 72, 0, 100);
    var ring = make('div', 'sand-ring', String(value) + '%', { style: '--value:' + value });
    wrap(node, [ring], 'sand-web-element--ring');
  };
  RENDERERS['progress-ring'] = RENDERERS.ring;

  RENDERERS.icon = function (node) {
    var row = make('div', 'flex items-center gap-3');
    var box = make('div', 'sand-icon-box theme-icon-active');
    box.appendChild(glyph(attr(node, 'icon', 'sparkles')));
    row.appendChild(box);
    row.appendChild(make('span', 'text-xs text-sand-secondary', bodyText(node, 'label', attr(node, 'icon', 'sparkles'))));
    wrap(node, [row], 'sand-web-element--icon');
  };

  RENDERERS.link = function (node) {
    var link = make('a', 'theme-text-primary hover:underline text-sm', bodyText(node, 'label', 'Open link'), { href: safeHref(attr(node, 'href', '#')) });
    wrap(node, [link], 'sand-web-element--link');
  };

  RENDERERS.code = function (node) {
    var block = make('div', 'sand-code-block w-full max-w-lg');
    var bar = make('div', 'flex items-center justify-between text-[10px] font-mono text-sand-muted');
    bar.appendChild(make('span', null, attr(node, 'filename', 'example.txt')));
    var copy = make('button', 'sand-code-action', 'Copy', { type: 'button' });
    var code = bodyText(node, 'code', 'const value = "sandUI";');
    copy.appendChild(glyph('copy', 'w-3 h-3'));
    copy.addEventListener('click', function () {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(function () { toast('Copied code', 'mint'); });
      else toast('Clipboard unavailable in this context', 'magenta');
    });
    bar.appendChild(copy);
    var pre = make('pre', 'whitespace-pre-wrap font-mono text-[11px] text-sand-secondary', code);
    block.appendChild(bar);
    block.appendChild(pre);
    wrap(node, [block], 'sand-web-element--code');
  };
  RENDERERS['code-block'] = RENDERERS.code;

  RENDERERS.empty = function (node) {
    var box = make('div', 'py-8 text-center space-y-2');
    var iconBox = make('div', 'sand-icon-box lavender mx-auto');
    iconBox.appendChild(glyph('inbox'));
    box.appendChild(iconBox);
    box.appendChild(make('div', 'text-sm font-semibold text-white', bodyText(node, 'title', 'Nothing here yet')));
    box.appendChild(make('p', 'text-xs text-sand-secondary', attr(node, 'body', 'Empty states keep the same spacing as filled cards.')));
    wrap(node, [box], 'sand-web-element--empty');
  };
  RENDERERS['empty-state'] = RENDERERS.empty;

  RENDERERS.pagination = function (node) {
    var page = number(node, 'page', 2, 1, 99);
    var total = number(node, 'total', 4, 1, 99);
    var row = make('div', 'flex items-center gap-2');
    var label = make('span', 'text-[11px] font-mono text-sand-secondary', page + '/' + total);
    var prev = make('button', 'sand-btn sand-btn-sm', 'Prev', { type: 'button' });
    var next = make('button', 'sand-btn sand-btn-sm', 'Next', { type: 'button' });
    function sync() {
      label.textContent = page + '/' + total;
      prev.disabled = page <= 1;
      next.disabled = page >= total;
    }
    prev.addEventListener('click', function () { if (page > 1) { page -= 1; sync(); } });
    next.addEventListener('click', function () { if (page < total) { page += 1; sync(); } });
    sync();
    row.appendChild(prev);
    row.appendChild(label);
    row.appendChild(next);
    wrap(node, [row], 'sand-web-element--pagination');
  };

  RENDERERS.steps = function (node) {
    var row = make('div', 'flex items-center gap-2');
    var current = number(node, 'current', 1, 1, 5);
    for (var i = 1; i <= 3; i += 1) {
      row.appendChild(make('span', 'sand-step' + (i <= current ? ' done' : ''), String(i)));
      if (i < 3) row.appendChild(make('span', 'w-6 h-px bg-sand-border'));
    }
    wrap(node, [row], 'sand-web-element--steps');
  };

  RENDERERS.tooltip = function (node) {
    var span = make('span', 'sand-tooltip');
    span.appendChild(make('button', 'sand-btn', bodyText(node, 'label', 'Target'), { type: 'button' }));
    span.appendChild(make('span', 'sand-tooltip-content', attr(node, 'content', 'A short explanation.')));
    wrap(node, [span], 'sand-web-element--tooltip');
  };

  RENDERERS.popover = function (node) {
    var root = make('div', 'relative');
    var button = make('button', 'sand-btn', bodyText(node, 'label', 'Menu'), { type: 'button', 'aria-expanded': 'false' });
    var panel = make('div', 'absolute left-0 z-20 mt-2 w-44 p-2 rounded-xl bg-sand-elevated border border-sand-border text-xs text-sand-secondary hidden', attr(node, 'content', 'Popover content'));
    button.addEventListener('click', function () {
      var open = panel.classList.toggle('hidden') === false;
      button.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    root.appendChild(button);
    root.appendChild(panel);
    wrap(node, [root], 'sand-web-element--popover');
  };

  RENDERERS.dialog = function (node) {
    var button = make('button', 'sand-btn', bodyText(node, 'label', 'Open dialog'), { type: 'button' });
    button.addEventListener('click', function () {
      var restoreTo = document.activeElement;
      var previousOverflow = document.body.style.overflow;
      var backdrop = make('div', 'sand-modal-backdrop');
      var card = make('div', 'sand-card sand-modal', null, { role: 'dialog', 'aria-modal': 'true', 'aria-label': attr(node, 'title', 'Dialog surface'), tabindex: '-1' });
      var heading = make('h2', 'text-lg font-bold text-white', attr(node, 'title', 'Dialog surface'));
      var text = make('p', 'text-xs text-sand-secondary', attr(node, 'body', 'A reusable dialog surface.'));
      var dismissButton = make('button', 'sand-btn sand-btn--primary', 'Close', { type: 'button' });
      card.appendChild(heading);
      card.appendChild(text);
      card.appendChild(dismissButton);
      backdrop.appendChild(card);

      var inerted = [];
      function closeDialog() {
        document.removeEventListener('keydown', onKey);
        inerted.forEach(function (entry) {
          try { entry.node.inert = entry.inert; } catch (err) { /* Unsupported browser. */ }
          if (entry.hidden === null) entry.node.removeAttribute('aria-hidden');
          else entry.node.setAttribute('aria-hidden', entry.hidden);
        });
        document.body.style.overflow = previousOverflow;
        backdrop.remove();
        if (restoreTo && typeof restoreTo.focus === 'function') restoreTo.focus();
      }
      function onKey(event) {
        if (event.key === 'Escape') { event.preventDefault(); closeDialog(); return; }
        if (event.key !== 'Tab') return;
        var items = Array.prototype.slice.call(card.querySelectorAll('button, a[href], input, select, textarea'));
        if (!items.length) return;
        var first = items[0];
        var last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }

      dismissButton.addEventListener('click', closeDialog);
      backdrop.addEventListener('mousedown', function (event) { if (event.target === backdrop) closeDialog(); });
      document.body.style.overflow = 'hidden';
      Array.prototype.forEach.call(document.body.children, function (child) {
        if (child === backdrop || child.id === 'toastContainer') return;
        var hidden = child.getAttribute('aria-hidden');
        var wasInert = child.inert;
        try { child.inert = true; } catch (err) { /* Unsupported browser. */ }
        child.setAttribute('aria-hidden', 'true');
        inerted.push({ node: child, hidden: hidden, inert: wasInert });
      });
      document.body.appendChild(backdrop);
      document.addEventListener('keydown', onKey);
      dismissButton.focus();
    });
    wrap(node, [button], 'sand-web-element--dialog');
  };
  RENDERERS.modal = RENDERERS.dialog;

  RENDERERS.toast = function (node) {
    var button = make('button', 'sand-btn', bodyText(node, 'label', 'Show toast'), { type: 'button' });
    button.addEventListener('click', function () { toast(attr(node, 'message', 'Saved without leaving the page'), attr(node, 'accent', 'mint')); });
    wrap(node, [button], 'sand-web-element--toast');
  };

  RENDERERS.search = function (node) {
    var row = make('div', 'flex gap-2 w-full max-w-sm');
    var input = make('input', 'sand-input flex-1', null, { type: 'search', placeholder: attr(node, 'placeholder', 'Search'), 'aria-label': 'Search' });
    var clear = make('button', 'sand-btn sand-btn-sm', 'Clear', { type: 'button' });
    clear.addEventListener('click', function () { input.value = ''; input.focus(); toast('Search cleared', 'sky'); });
    row.appendChild(input);
    row.appendChild(clear);
    wrap(node, [row], 'sand-web-element--search');
  };
  RENDERERS['search-field'] = RENDERERS.search;

  RENDERERS.table = function (node) {
    var rows = splitList(attr(node, 'rows', 'Alpha|ready|core,Beta|building|dev,Gamma|paused|ops'), ',');
    var wrapper = make('div', 'sand-table-wrap w-full');
    var table = make('table', 'sand-table');
    var thead = make('thead');
    var headRow = make('tr');
    ['Name', 'Status', 'Owner'].forEach(function (label) { headRow.appendChild(make('th', null, label, { scope: 'col' })); });
    thead.appendChild(headRow);
    var tbody = make('tbody');
    rows.forEach(function (row) {
      var cells = row.split('|');
      var tr = make('tr');
      cells.forEach(function (cell) { tr.appendChild(make('td', null, cell.trim())); });
      tbody.appendChild(tr);
    });
    table.appendChild(thead);
    table.appendChild(tbody);
    wrapper.appendChild(table);
    wrap(node, [wrapper], 'sand-web-element--table');
  };
  RENDERERS['data-table'] = RENDERERS.table;

  RENDERERS.upload = function (node) {
    var input = make('input', 'sr-only', null, { type: 'file', multiple: bool(node, 'multiple', true) ? '' : null, 'aria-label': 'Choose files' });
    var zone = make('div', 'sand-upload-zone w-full max-w-md', null, { role: 'button', tabindex: '0' });
    zone.appendChild(glyph('upload-cloud', 'w-6 h-6 theme-text-primary mx-auto mb-2'));
    zone.appendChild(make('div', 'text-sm font-semibold text-white', bodyText(node, 'label', 'Drop files here')));
    zone.appendChild(make('p', 'text-[11px] text-sand-secondary mt-1', 'Click, drag and drop, or press Enter.'));
    var list = make('ul', 'mt-3 space-y-1 text-xs text-sand-secondary');
    zone.addEventListener('click', function () { input.click(); });
    zone.addEventListener('keydown', function (event) { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); input.click(); } });
    zone.addEventListener('dragover', function (event) { event.preventDefault(); zone.classList.add('is-dragging'); });
    zone.addEventListener('dragleave', function () { zone.classList.remove('is-dragging'); });
    zone.addEventListener('drop', function (event) {
      event.preventDefault();
      zone.classList.remove('is-dragging');
      Array.prototype.forEach.call(event.dataTransfer.files, function (file) { list.appendChild(make('li', null, file.name)); });
      toast('Files received in the browser', 'mint');
    });
    input.addEventListener('change', function () {
      Array.prototype.forEach.call(input.files, function (file) { list.appendChild(make('li', null, file.name)); });
    });
    var stack = make('div', 'space-y-2');
    stack.appendChild(input);
    stack.appendChild(zone);
    stack.appendChild(list);
    wrap(node, [stack], 'sand-web-element--upload');
  };
  RENDERERS['file-uploader'] = RENDERERS.upload;

  RENDERERS.color = function (node) {
    var value = attr(node, 'value', '#efbcd5');
    var stack = make('div', 'w-full max-w-md space-y-3');
    var row = make('div', 'flex items-center gap-3');
    var text = make('input', 'sand-input font-mono flex-1', null, { type: 'text', value: value.replace('#', ''), 'aria-label': 'Hex color' });
    var picker = make('input', 'w-11 h-10 rounded-lg border border-sand-border bg-black cursor-pointer', null, { type: 'color', value: value, 'aria-label': 'Color picker' });
    var preview = make('div', 'sand-color-preview flex-1');
    preview.style.background = value;
    function update(next) {
      text.value = next.replace('#', '');
      picker.value = next;
      preview.style.background = next;
      toast('Color ' + next, 'lavender');
    }
    picker.addEventListener('input', function () { update(picker.value); });
    text.addEventListener('input', function () { if (/^#?[0-9a-f]{6}$/i.test(text.value)) update('#' + text.value.replace('#', '')); });
    row.appendChild(text);
    row.appendChild(picker);
    stack.appendChild(row);
    stack.appendChild(preview);
    wrap(node, [stack], 'sand-web-element--color');
  };
  RENDERERS['color-picker'] = RENDERERS.color;

  RENDERERS.breadcrumb = function (node) {
    var row = make('nav', 'flex items-center gap-2 text-[11px] text-sand-secondary', null, { 'aria-label': 'Breadcrumb' });
    splitList(bodyText(node, 'items', 'Overview/Index'), '/').forEach(function (part, index, all) {
      if (index > 0) row.appendChild(make('span', null, '/'));
      if (index === all.length - 1) row.appendChild(make('span', 'theme-text-primary', part.trim()));
      else row.appendChild(make('a', 'hover:text-white', part.trim(), { href: '#' }));
    });
    wrap(node, [row], 'sand-web-element--breadcrumb');
  };

  RENDERERS.keyboard = function (node) {
    var row = make('div', 'flex items-center gap-1.5');
    splitList(bodyText(node, 'keys', 'Ctrl,K'), ',').forEach(function (key) { row.appendChild(make('span', 'sand-kbd', key.trim())); });
    wrap(node, [row], 'sand-web-element--keyboard');
  };
  RENDERERS.kbd = RENDERERS.keyboard;

  RENDERERS.file = function (node) {
    var tile = make('div', 'sand-file-tile w-full max-w-sm');
    var box = make('div', 'sand-icon-box lavender');
    box.appendChild(glyph('file-code'));
    var content = make('div', 'flex-1');
    content.appendChild(make('div', 'text-xs font-semibold text-white', bodyText(node, 'label', 'app.js')));
    content.appendChild(make('div', 'text-[10.5px] text-sand-muted', attr(node, 'body', 'Source file')));
    tile.appendChild(box);
    tile.appendChild(content);
    wrap(node, [tile], 'sand-web-element--file');
  };
  RENDERERS['file-tile'] = RENDERERS.file;

  RENDERERS.list = function (node) {
    var row = make('div', 'flex items-center gap-3 p-3 rounded-xl bg-black border border-sand-border w-full max-w-sm');
    row.appendChild(make('span', 'sand-avatar sand-avatar-sm sand-icon-box mint', bodyText(node, 'initials', 'MK')));
    var content = make('div', 'flex-1');
    content.appendChild(make('div', 'text-xs font-semibold text-white', attr(node, 'title', 'Mint Kit')));
    content.appendChild(make('div', 'text-[10.5px] text-sand-muted', attr(node, 'body', 'Component review')));
    row.appendChild(content);
    row.appendChild(make('span', 'text-[10px] font-mono text-sand-muted', attr(node, 'meta', 'Now')));
    wrap(node, [row], 'sand-web-element--list');
  };
  RENDERERS['list-row'] = RENDERERS.list;

  RENDERERS.media = function (node) {
    var tile = make('div', 'h-24 w-full max-w-xs rounded-xl theme-card-gradient flex items-center justify-center');
    tile.appendChild(glyph('image', 'w-6 h-6'));
    wrap(node, [tile], 'sand-web-element--media');
  };
  RENDERERS['media-tile'] = RENDERERS.media;

  RENDERERS.swatch = function (node) {
    var row = make('div', 'flex items-center gap-3');
    var color = make('span', 'w-10 h-10 rounded-xl border border-sand-border theme-bg-primary');
    if (attr(node, 'color', null)) color.style.background = attr(node, 'color');
    row.appendChild(color);
    row.appendChild(make('code', 'text-[10.5px] font-mono text-sand-muted', bodyText(node, 'label', '--theme-primary')));
    wrap(node, [row], 'sand-web-element--swatch');
  };

  RENDERERS.timeline = function (node) {
    var stack = make('div', 'space-y-2 text-[11px] text-sand-secondary w-full max-w-xs');
    splitList(bodyText(node, 'items', 'Submitted,Under review,Implemented'), ',').forEach(function (item, index) {
      var row = make('div', 'flex items-center gap-2');
      row.appendChild(make('span', index === 0 ? 'sand-notification-dot' : 'w-1.5 h-1.5 rounded-full bg-sand-muted'));
      row.appendChild(make('span', null, item.trim()));
      stack.appendChild(row);
    });
    wrap(node, [stack], 'sand-web-element--timeline');
  };

  RENDERERS.accordion = function (node) {
    var box = make('div', 'rounded-xl bg-black border border-sand-border overflow-hidden w-full max-w-sm');
    var button = make('button', 'w-full text-left px-3 py-2 text-xs text-white flex items-center justify-between', bodyText(node, 'label', 'Details'), { type: 'button', 'aria-expanded': 'false' });
    button.appendChild(glyph('chevron-down', 'w-3.5 h-3.5'));
    var panel = make('div', 'px-3 pb-3 text-[11px] text-sand-secondary hidden', attr(node, 'body', 'Accordion body content.'));
    button.addEventListener('click', function () {
      var open = panel.classList.toggle('hidden') === false;
      button.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    box.appendChild(button);
    box.appendChild(panel);
    wrap(node, [box], 'sand-web-element--accordion');
  };

  RENDERERS.rating = function (node) {
    var max = Math.round(number(node, 'max', 5, 1, 10));
    var splits = Math.round(number(node, 'splits', 1, 1, 10));
    var step = 1 / splits;
    var value = Math.round(clampNumber(number(node, 'value', 4, 0, max) / step, 0, max / step)) * step;
    value = Math.round(value * 1000) / 1000;
    var row = make('div', 'flex items-center gap-1', null, {
      role: 'slider', tabindex: '0',
      'aria-label': attr(node, 'label', 'Rating'),
      'aria-valuemin': '0', 'aria-valuemax': String(max),
      'aria-valuenow': formatRating(value),
      'aria-valuetext': formatRating(value) + ' out of ' + max + ' stars'
    });
    var readout = make('span', 'text-[10px] font-mono text-sand-secondary', formatRating(value) + ' / ' + max);
    var stars = [];

    function renderStars() {
      row.setAttribute('aria-valuenow', formatRating(value));
      row.setAttribute('aria-valuetext', formatRating(value) + ' out of ' + max + ' stars');
      readout.textContent = formatRating(value) + ' / ' + max;
      stars.forEach(function (item, index) {
        var fill = clampNumber(value - index, 0, 1);
        item.clip.style.clipPath = 'inset(0 ' + Math.round((1 - fill) * 100) + '% 0 0)';
      });
    }

    function setValue(raw) {
      var next = Math.round(clampNumber(raw / step, 0, max / step)) * step;
      next = Math.round(next * 1000) / 1000;
      if (next === value) return;
      value = next;
      renderStars();
      toast('Rated ' + formatRating(value), 'butter');
    }

    function valueFromPointer(event) {
      var box = row.getBoundingClientRect();
      if (!box.width) return value;
      return clampNumber((event.clientX - box.left) / box.width, 0, 1) * max;
    }

    function beginDrag(event) {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      row.focus();
      dragging = true;
      if (row.setPointerCapture) {
        try { row.setPointerCapture(event.pointerId); }
        catch (err) { /* Synthetic events may not support pointer capture. */ }
      }
      setValue(valueFromPointer(event));
    }

    function moveDrag(event) {
      if (!dragging) return;
      event.preventDefault();
      setValue(valueFromPointer(event));
    }

    function endDrag(event) {
      dragging = false;
      if (event && row.releasePointerCapture) {
        try { row.releasePointerCapture(event.pointerId); }
        catch (err) { /* Capture may already have been released. */ }
      }
    }

    function onKeyDown(event) {
      var changes = {
        ArrowRight: value + step, ArrowUp: value + step,
        ArrowLeft: value - step, ArrowDown: value - step,
        PageUp: value + 1, PageDown: value - 1,
        Home: 0, End: max
      };
      if (!Object.prototype.hasOwnProperty.call(changes, event.key)) return;
      event.preventDefault();
      setValue(changes[event.key]);
    }

    var dragging = false;
    for (var star = 1; star <= max; star += 1) {
      var shell = make('span', 'relative inline-flex w-4 h-4', null, { 'aria-hidden': 'true' });
      shell.appendChild(glyph('star', 'absolute inset-0 w-4 h-4 text-sand-muted'));
      var clip = make('span', 'absolute inset-0 overflow-hidden', null, { 'aria-hidden': 'true' });
      clip.appendChild(glyph('star', 'w-4 h-4 theme-text-primary'));
      shell.appendChild(clip);
      row.appendChild(shell);
      stars.push({ clip: clip });
    }
    row.addEventListener('pointerdown', beginDrag);
    row.addEventListener('pointermove', moveDrag);
    row.addEventListener('pointerup', endDrag);
    row.addEventListener('pointercancel', endDrag);
    row.addEventListener('lostpointercapture', endDrag);
    row.addEventListener('keydown', onKeyDown);

    var wrapper = make('div', 'flex items-center gap-2');
    wrapper.appendChild(row);
    wrapper.appendChild(readout);
    renderStars();
    wrap(node, [wrapper], 'sand-web-element--rating');
  };

  RENDERERS['notification-dot'] = function (node) {
    var row = make('div', 'flex items-center gap-2 text-xs text-sand-secondary');
    row.appendChild(make('span', 'sand-notification-dot'));
    row.appendChild(make('span', null, bodyText(node, 'label', 'New activity')));
    wrap(node, [row], 'sand-web-element--notification-dot');
  };

  RENDERERS.combobox = function (node) {
    var options = splitList(attr(node, 'options', 'Preact,React,Vanilla JS,Vue'), ',');
    var field = make('div', 'sand-combobox w-full max-w-sm');
    field.appendChild(make('label', 'sand-field-label', bodyText(node, 'label', 'Runtime')));
    var input = make('input', 'sand-input', null, { type: 'text', role: 'combobox', placeholder: attr(node, 'placeholder', 'Type to filter'), 'aria-expanded': 'false', 'aria-label': 'Runtime' });
    var panel = make('div', 'sand-combobox-panel w-full hidden', null, { role: 'listbox' });
    function renderOptions(filter) {
      panel.replaceChildren();
      options.map(function (option) { return option.trim(); }).filter(function (option) { return option.toLowerCase().indexOf(filter.toLowerCase()) >= 0; }).forEach(function (option) {
        var row = make('button', 'sand-option-row', option, { type: 'button', role: 'option' });
        row.addEventListener('click', function () { input.value = option; panel.classList.add('hidden'); input.setAttribute('aria-expanded', 'false'); toast('Runtime: ' + option, 'sky'); });
        panel.appendChild(row);
      });
    }
    input.addEventListener('focus', function () { renderOptions(''); panel.classList.remove('hidden'); input.setAttribute('aria-expanded', 'true'); });
    input.addEventListener('input', function () { renderOptions(input.value); panel.classList.remove('hidden'); });
    field.appendChild(input);
    field.appendChild(panel);
    wrap(node, [field], 'sand-web-element--combobox');
  };

  RENDERERS.split = function (node) {
    var root = make('div', 'sand-split sand-card', null, { style: 'height:220px;overflow:hidden' });
    var left = make('div', 'sand-split-pane p-5 flex items-center justify-center text-xs text-sand-secondary', bodyText(node, 'start', 'Left pane'));
    var divider = make('div', 'sand-split-divider', null, { role: 'separator', tabindex: '0', 'aria-orientation': 'vertical', 'aria-label': 'Resize panels' });
    var right = make('div', 'sand-split-pane p-5 flex items-center justify-center text-xs text-sand-secondary flex-1', attr(node, 'end', 'Right pane'));
    var percent = 50;
    function apply() {
      left.style.width = percent + '%';
      divider.setAttribute('aria-valuenow', String(Math.round(percent)));
    }
    divider.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowLeft') percent = Math.max(20, percent - 3);
      else if (event.key === 'ArrowRight') percent = Math.min(80, percent + 3);
      else return;
      event.preventDefault();
      apply();
    });
    var dragging = false;
    divider.addEventListener('mousedown', function () { dragging = true; });
    window.addEventListener('mouseup', function () { dragging = false; });
    window.addEventListener('mousemove', function (event) {
      if (!dragging) return;
      var box = root.getBoundingClientRect();
      percent = Math.max(20, Math.min(80, ((event.clientX - box.left) / box.width) * 100));
      apply();
    });
    apply();
    root.appendChild(left);
    root.appendChild(divider);
    root.appendChild(right);
    wrap(node, [root], 'sand-web-element--split');
  };
  RENDERERS['split-panels'] = RENDERERS.split;

  RENDERERS.command = function (node) {
    var field = make('div', 'space-y-2 w-full max-w-md');
    var input = make('input', 'sand-command-input border border-sand-border rounded-xl', null, { type: 'text', placeholder: attr(node, 'placeholder', 'Search commands...'), 'aria-label': 'Command search' });
    var list = make('div', 'sand-card p-2 space-y-1');
    var items = splitList(attr(node, 'items', 'Open overview,Open toolkit,Switch theme,Submit idea'), ',');
    function render(filter) {
      list.replaceChildren();
      items.map(function (item) { return item.trim(); }).filter(function (item) { return item.toLowerCase().indexOf(filter.toLowerCase()) >= 0; }).forEach(function (item) {
        var row = make('button', 'sand-command-row', item, { type: 'button' });
        row.addEventListener('click', function () { toast('Selected: ' + item, 'mint'); });
        list.appendChild(row);
      });
    }
    input.addEventListener('input', function () { render(input.value); });
    render('');
    field.appendChild(input);
    field.appendChild(list);
    wrap(node, [field], 'sand-web-element--command');
  };
  RENDERERS['command-palette'] = RENDERERS.command;

  RENDERERS.date = function (node) {
    var field = make('label', 'sand-field w-full max-w-xs');
    field.appendChild(make('span', 'sand-field-label', bodyText(node, 'label', 'Date')));
    field.appendChild(make('input', 'sand-input', null, { type: 'date', value: attr(node, 'value', '') }));
    wrap(node, [field], 'sand-web-element--date');
  };
  RENDERERS['date-picker'] = RENDERERS.date;

  RENDERERS.tree = function (node) {
    var tree = make('ul', 'sand-card p-3 space-y-1 w-full max-w-sm', null, { role: 'tree', 'aria-label': 'Tree view' });
    splitList(attr(node, 'items', 'assets,components,shared.js,ui-kit.js,app.js'), ',').forEach(function (item) {
      var row = make('li', 'sand-tree-node', null, { role: 'treeitem', tabindex: '0' });
      row.appendChild(glyph(item.indexOf('.') >= 0 ? 'file' : 'folder'));
      row.appendChild(make('span', null, item.trim()));
      row.addEventListener('click', function () { toast('Selected ' + item.trim(), 'sky'); });
      tree.appendChild(row);
    });
    wrap(node, [tree], 'sand-web-element--tree');
  };
  RENDERERS['tree-view'] = RENDERERS.tree;

  function accentFor(variant) {
    if (variant === 'success') return 'mint';
    if (variant === 'danger') return 'magenta';
    if (variant === 'warning') return 'butter';
    return 'lavender';
  }

  var INLINE_TYPES = new Set([
    'button', 'primary-button', 'action', 'pill', 'pill-button', 'switch', 'toggle',
    'badge', 'status-badge', 'chip', 'avatar', 'stat', 'stat-tile', 'icon', 'link',
    'breadcrumb', 'keyboard', 'kbd', 'notification-dot', 'toast'
  ]);

  function renderElement(node) {
    if (!node || node.getAttribute('data-rendered')) return;
    var type = node.getAttribute('data') || node.getAttribute('data-sand-element');
    if (!type && /^sand-/i.test(node.tagName)) type = node.tagName.toLowerCase().replace(/^sand-/, '');
    type = String(type || 'card').toLowerCase();
    var renderer = RENDERERS[type];
    if (!renderer) {
      type = 'card';
      renderer = RENDERERS.card;
    }
    try {
      renderer(node);
      node.setAttribute('data-element-type', type);
      node.style.display = INLINE_TYPES.has(type) ? 'inline-flex' : 'block';
    } catch (err) {
      node.textContent = 'This element could not be rendered.';
      node.classList.add('sand-web-element--error');
      node.setAttribute('data-rendered', 'error');
      console.error('sandUI element runtime:', err);
    }
  }

  function isElementNode(node) {
    if (!node || node.nodeType !== 1 || node.hasAttribute('data-rendered')) return false;
    var tag = node.tagName.toLowerCase();
    return tag === 'element' || tag === 'sand-element' || node.hasAttribute('data-sand-element') || tag.indexOf('sand-') === 0;
  }

  function collectNodes(scope) {
    var found = [];
    var selector = 'element:not([data-rendered]), sand-element:not([data-rendered]), [data-sand-element]:not([data-rendered])';
    Array.prototype.forEach.call(scope.querySelectorAll(selector), function (node) { found.push(node); });
    Array.prototype.forEach.call(scope.querySelectorAll('*'), function (node) {
      if (/^sand-/i.test(node.tagName) && isElementNode(node) && found.indexOf(node) < 0) found.push(node);
    });
    if (isElementNode(scope) && found.indexOf(scope) < 0) found.push(scope);
    return found;
  }

  function upgrade(root) {
    var scope = root || document;
    var nodes = collectNodes(scope);
    Array.prototype.forEach.call(nodes, renderElement);
    refreshIcons();
    return nodes.length;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { upgrade(); }, { once: true });
  else upgrade();

  if (typeof MutationObserver === 'function') {
    var observer = new MutationObserver(function (records) {
      var found = false;
      records.forEach(function (record) {
        Array.prototype.forEach.call(record.addedNodes, function (added) {
          if (added.nodeType !== 1) return;
          if (isElementNode(added)) found = true;
          if (added.querySelector && added.querySelector('element, sand-element, [data-sand-element]')) found = true;
          if (added.querySelectorAll) {
            var descendants = added.querySelectorAll('*');
            for (var i = 0; i < descendants.length; i += 1) {
              if (/^sand-/i.test(descendants[i].tagName) && isElementNode(descendants[i])) { found = true; break; }
            }
          }
        });
      });
      if (found) upgrade();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  var NAMED_TYPES = Object.keys(RENDERERS).filter(function (name) { return /^[a-z][a-z0-9-]*$/.test(name); });
  if (window.customElements) {
    NAMED_TYPES.forEach(function (type) {
      var name = 'sand-' + type;
      try {
        if (window.customElements.get(name)) return;
        window.customElements.define(name, class extends HTMLElement {
          connectedCallback() {
            if (!this.hasAttribute('data')) this.setAttribute('data', type);
            renderElement(this);
          }
        });
      } catch (err) { /* duplicate definition or reserved name */ }
    });
  }

  window.SandElements = {
    upgrade: upgrade,
    render: renderElement,
    types: Object.keys(RENDERERS).filter(function (name, index, all) { return all.indexOf(name) === index; }).sort(),
    spinner: createSpinner,
    spinnerPatterns: SPINNER_PATTERNS.slice(),
    toast: toast
  };
})();
