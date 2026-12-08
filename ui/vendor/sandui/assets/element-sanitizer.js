/* Strict allowlist sanitizer for the HTML Elements workbench.
   Pure and dependency-free: the browser supplies DOM node builders, while tests
   can pass plain fixture objects with the same small API. */

export const SAFE_TAGS = new Set([
  'div', 'span', 'p', 'strong', 'em', 'b', 'i', 'small', 'code', 'pre',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li',
  'button', 'a', 'label', 'input', 'select', 'option', 'textarea',
  'table', 'thead', 'tbody', 'tr', 'th', 'td', 'br', 'hr',
  'section', 'article', 'header', 'footer', 'nav', 'main', 'aside', 'figure', 'figcaption'
]);

const SAFE_ATTRS = new Set([
  'class', 'title', 'href', 'target', 'rel', 'type', 'name', 'checked',
  'disabled', 'selected', 'multiple', 'placeholder', 'value', 'label',
  'message', 'variant', 'size', 'tone', 'color', 'pattern', 'speed',
  'max', 'step', 'splits',
  'reverse', 'icon', 'options', 'items', 'rows', 'active', 'current',
  'showlabel', 'showlabel', 'data', 'id'
]);

const SAFE_ARIA = new Set([
  'aria-label', 'aria-hidden', 'aria-pressed', 'aria-checked',
  'aria-expanded', 'aria-current', 'aria-valuenow', 'aria-valuemin',
  'aria-valuemax', 'aria-live', 'aria-controls'
]);

const SAFE_DATA_ATTRS = new Set([
  'data-sand-element', 'data-lucide', 'data-pattern', 'data-icon',
  'data-size', 'data-variant', 'data-tone', 'data-color', 'data-label',
  'data-message', 'data-checked', 'data-active', 'data-disabled',
  'data-options', 'data-items', 'data-rows', 'data-speed', 'data-reverse'
]);

const TEXT_ATTRS = new Set([
  'title', 'placeholder', 'value', 'label', 'message', 'options', 'items',
  'rows', 'data-label', 'data-message', 'data-options', 'data-items', 'data-rows'
]);

const COLOR_NAMES = new Set([
  'transparent', 'currentcolor', 'inherit', 'initial', 'unset',
  'black', 'white', 'red', 'green', 'blue', 'yellow', 'pink', 'purple',
  'gray', 'grey', 'orange', 'teal', 'cyan', 'magenta', 'silver', 'gold'
]);

export function escapeText(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function safeHref(value) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw || /[\u0000-\u001f\u007f]/.test(raw)) return '#';
  if (raw.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(raw)) {
    if (/^https?:\/\//i.test(raw)) return raw;
    if (/^mailto:[^\s<>"']+$/i.test(raw)) return raw;
    return '#';
  }
  if (!raw.startsWith('/') && !raw.startsWith('#') && /\s/.test(raw)) return '#';
  return raw;
}

export function safeColor(value) {
  const text = String(value == null ? '' : value).trim().toLowerCase();
  if (/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/.test(text)) return text;
  if (/^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/.test(text)) return text;
  if (/^var\(--[a-z0-9-]+\)$/.test(text)) return text;
  if (COLOR_NAMES.has(text)) return text;
  return '';
}

export function safeClass(value) {
  const denied = /^(?:fixed|absolute|sticky|inset(?:-|$)|z(?:-|$)|top(?:-|$)|right(?:-|$)|bottom(?:-|$)|left(?:-|$)|pointer-events(?:-|$)|overflow(?:-|$)|opacity(?:-|$)|bg-\[|w-screen|h-screen|min-h-screen)/i;
  return String(value == null ? '' : value).split(/\s+/).filter(Boolean).slice(0, 24)
    .filter(token => /^[a-z0-9_:/.!\[\]()#%+-]+$/i.test(token) && !denied.test(token))
    .join(' ');
}

function attributeNames(node) {
  if (node.attributes && typeof node.attributes.forEach === 'function') {
    const names = [];
    node.attributes.forEach(attr => names.push(attr.name));
    return names;
  }
  if (node.attributes && typeof node.attributes === 'object') return Object.keys(node.attributes);
  return typeof node.getAttributeNames === 'function' ? node.getAttributeNames() : [];
}

function getAttribute(node, name) {
  if (typeof node.getAttribute === 'function') return node.getAttribute(name);
  return node.attributes && node.attributes[name];
}

function sanitizeAttribute(name, rawValue, tag) {
  const lower = String(name).toLowerCase();
  const value = String(rawValue == null ? '' : rawValue);
  if (lower.startsWith('on') || lower === 'style' || lower === 'srcdoc' || lower === 'formaction') return null;
  if (lower === 'id') return null;
  if (lower === 'href') return { name: lower, value: safeHref(value) };
  if (lower === 'class') return { name: lower, value: safeClass(value) };
  if (lower === 'color') return { name: lower, value: safeColor(value) || '#efbcd5' };
  if (lower === 'value' && (safeColor(value) || /^#[0-9a-f]{3}/i.test(value))) return { name: lower, value: safeColor(value) };
  if (lower === 'target') return value === '_blank' ? { name: lower, value } : null;
  if (lower === 'rel') return { name: lower, value: value.split(/\s+/).filter(token => ['noopener', 'noreferrer', 'nofollow'].includes(token)).join(' ') };
  if (SAFE_ARIA.has(lower)) return { name: lower, value: escapeText(value).slice(0, 300) };
  if (SAFE_DATA_ATTRS.has(lower)) {
    if (lower === 'data-color') return { name: lower, value: safeColor(value) || '#efbcd5' };
    return { name: lower, value: escapeText(value).slice(0, 2000) };
  }
  if (SAFE_ATTRS.has(lower) || (tag === 'element' && lower === 'data')) {
    if (TEXT_ATTRS.has(lower)) return { name: lower, value: escapeText(value).slice(0, 2000) };
    if (lower === 'type') return ['button', 'text', 'color', 'range', 'checkbox', 'email', 'number', 'search'].includes(value.toLowerCase()) ? { name: lower, value: value.toLowerCase() } : null;
    if (['checked', 'disabled', 'selected', 'multiple', 'reverse', 'active', 'showlabel'].includes(lower)) return { name: lower, value: value === '' || value === 'true' ? '' : null };
    if (lower === 'size' || lower === 'speed' || lower === 'current' || lower === 'data-size' || lower === 'data-speed') {
      return /^\d+(?:\.\d+)?$/.test(value) ? { name: lower, value } : null;
    }
    if (lower === 'max' || lower === 'step' || lower === 'splits') {
      return /^\d+(?:\.\d+)?$/.test(value) && Number(value) > 0 ? { name: lower, value } : null;
    }
    return { name: lower, value: escapeText(value).slice(0, 300) };
  }
  return null;
}

/* Sanitize one parsed node into a fresh node. `api` must provide
   createElement(tag) and createTextNode(text). Returns null when the node is
   not allowed. */
export function sanitizeNode(node, api, depth, budget) {
  const state = budget || { count: 0 };
  if (depth > 40 || state.count > 5000 || !node || typeof node !== 'object') return null;
  if (node.nodeType === 3 || node.nodeName === '#text') {
    const text = String(node.nodeValue == null ? node.textContent || '' : node.nodeValue);
    if (!text) return null;
    state.count += 1;
    return api.createTextNode(text.slice(0, 10000));
  }
  if (node.nodeType !== 1 && !node.tagName && !node.nodeName) return null;

  const originalTag = String(node.tagName || node.nodeName || '').toLowerCase();
  const isElementTag = originalTag === 'element' || originalTag === 'sand-element' || originalTag.startsWith('sand-');
  if (!isElementTag && !SAFE_TAGS.has(originalTag)) return null;
  if (['script', 'iframe', 'object', 'embed', 'link', 'meta', 'base', 'form'].includes(originalTag)) return null;

  state.count += 1;
  const safe = api.createElement(isElementTag ? 'element' : originalTag);
  if (isElementTag) safe.setAttribute('data', originalTag === 'element' || originalTag === 'sand-element' ? String(getAttribute(node, 'data') || '').slice(0, 60) : originalTag.slice(5));

  attributeNames(node).forEach(name => {
    if (name.toLowerCase() === 'data') return;
    const result = sanitizeAttribute(name, getAttribute(node, name), originalTag);
    if (result && result.value !== null && result.value !== '') {
      if (typeof safe.setAttribute === 'function') safe.setAttribute(result.name, result.value);
      else safe.attributes[result.name] = result.value;
    }
  });

  const children = node.childNodes || node.children || [];
  Array.from(children).forEach(child => {
    const clean = sanitizeNode(child, api, (depth || 0) + 1, state);
    if (clean && typeof safe.appendChild === 'function') safe.appendChild(clean);
  });
  return safe;
}

export function sanitizeFragment(nodes, api) {
  const result = api.createDocumentFragment ? api.createDocumentFragment() : [];
  const state = { count: 0 };
  Array.from(nodes || []).forEach(node => {
    const clean = sanitizeNode(node, api, 0, state);
    if (clean) {
      if (result.appendChild) result.appendChild(clean);
      else result.push(clean);
    }
  });
  return result;
}
