/* Reusable interactive UI primitives for the sandUI SPA.
   Each primitive is keyboard accessible, theme aware and usable without a backend. */
import { useState, useEffect, useRef, useMemo } from 'https://esm.sh/preact@10.26.4/hooks';
import { html, Icon, Button, Icon as SharedIcon, routeLink, useId } from './shared.js';
import { useDialogFocus } from './overlay.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const ids = value => Array.isArray(value) ? value.map(item => item && item.id).filter(Boolean) : [];

function quantizeRating(raw, step, max) {
  const number = Number(raw);
  const value = Number.isFinite(number) ? number : 0;
  const snapped = Math.round(clamp(value, 0, max) / step) * step;
  return Math.round(snapped * 1000) / 1000;
}

function formatRating(value) {
  return String(Number(Number(value).toFixed(2)));
}

function normalizeHex(value) {
  const raw = String(value || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(raw)) return '#' + raw.split('').map(char => char + char).join('').toUpperCase();
  if (/^[0-9a-f]{6}$/i.test(raw)) return '#' + raw.toUpperCase();
  return null;
}

function classNames() {
  return Array.prototype.slice.call(arguments).filter(Boolean).join(' ');
}

export function CommandPalette({ open, onClose, items = [], placeholder = 'Search pages and actions...' }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const dialogRef = useRef(null);
  const uid = useId('sand-command');
  useDialogFocus(open, dialogRef, onClose);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    const focus = window.setTimeout(() => inputRef.current && inputRef.current.focus(), 0);
    return () => window.clearTimeout(focus);
  }, [open]);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter(item => {
      const haystack = [item.label, item.description, item.key, item.href].filter(Boolean).join(' ').toLowerCase();
      return haystack.includes(needle);
    });
  }, [items, query]);

  useEffect(() => { setActive(0); }, [query]);

  if (!open) return null;

  const choose = item => {
    if (!item) return;
    if (onClose) onClose();
    if (item.action) item.action();
    else if (item.href && window.sandNavigate) window.sandNavigate(item.href);
  };

  const onKeyDown = event => {
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive(index => (index + 1) % Math.max(1, results.length)); return; }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActive(index => (index - 1 + Math.max(1, results.length)) % Math.max(1, results.length)); return; }
    if (event.key === 'Enter') { event.preventDefault(); choose(results[active]); }
  };

  return html`
    <div class="sand-modal-backdrop sand-command-backdrop" onMouseDown=${event => { if (event.target === event.currentTarget && onClose) onClose(); }}>
      <div ref=${dialogRef} class="sand-card sand-command-dialog" role="dialog" aria-modal="true" aria-label="Command palette" tabindex="-1">
        <div class="flex items-center gap-3 px-4">
          <${Icon} name="search" class="w-4 h-4 text-sand-muted" />
          <input
            ref=${inputRef}
            class="sand-command-input"
            value=${query}
            onInput=${event => setQuery(event.currentTarget.value)}
            onKeyDown=${onKeyDown}
            placeholder=${placeholder}
            role="combobox"
            aria-expanded="true"
            aria-controls=${uid + '-results'}
            aria-activedescendant=${results[active] ? uid + '-option-' + active : null}
            aria-label="Search pages and actions"
          />
          <kbd class="text-[10px] font-mono text-sand-muted border border-sand-border rounded px-1.5 py-0.5">Esc</kbd>
        </div>
        <div id=${uid + '-results'} class="p-2 max-h-[360px] overflow-y-auto" role="listbox" aria-label="Results">
          ${results.length === 0 ? html`<div class="px-3 py-6 text-center text-xs text-sand-secondary">No matches for <span class="font-mono text-white">${query}</span></div>` : null}
          ${results.map((item, index) => html`
            <button
              key=${item.href || item.label + index}
              id=${uid + '-option-' + index}
              type="button"
              role="option"
              aria-selected=${index === active ? 'true' : 'false'}
              class=${classNames('sand-command-row', index === active ? 'is-highlighted' : '')}
              onMouseEnter=${() => setActive(index)}
              onClick=${() => choose(item)}
            >
              <${Icon} name=${item.icon || 'arrow-right'} class="w-4 h-4 theme-text-primary" />
              <span class="min-w-0 flex-1">
                <span class="block text-sm font-semibold text-white">${item.label}</span>
                ${item.description ? html`<span class="block text-[11px] text-sand-secondary truncate">${item.description}</span>` : null}
              </span>
              ${item.hint ? html`<span class="text-[10px] font-mono text-sand-muted">${item.hint}</span>` : null}
            </button>
          `)}
        </div>
        <div class="px-4 pb-3 flex items-center gap-4 text-[10px] font-mono text-sand-muted">
          <span>Up / Down navigate</span><span>Enter open</span><span>Esc close</span>
        </div>
      </div>
    </div>
  `;
}

export function ColorPicker({ value = '#efbcd5', onChange, label = 'Accent color', showPresets = true }) {
  const [draft, setDraft] = useState(normalizeHex(value) || '#EFBCD5');
  const uid = useId('sand-color');
  const hex = normalizeHex(draft);
  useEffect(() => { setDraft(normalizeHex(value) || '#EFBCD5'); }, [value]);

  const commit = raw => {
    const text = String(raw || '').toUpperCase().slice(0, 7);
    const next = normalizeHex(text);
    setDraft(next || text);
    if (next && onChange) onChange(next);
  };

  const presets = ['#EFBCD5', '#BCEFD5', '#BCD5EF', '#EFDFBC', '#BE97C6', '#D7AACE'];

  return html`
    <div class="space-y-3">
      <label class="sand-field-label" for=${uid + '-hex'}>${label}</label>
      <div class="flex flex-wrap items-center gap-3">
        <input id=${uid + '-hex'} class="sand-input flex-1 min-w-[150px] font-mono" value=${draft} onInput=${event => commit(event.currentTarget.value)} aria-label=${label + ' hex value'} aria-invalid=${hex ? null : 'true'} aria-describedby=${hex ? null : uid + '-error'} spellcheck="false" />
        <input type="color" class="w-11 h-10 rounded-lg bg-black border border-sand-border cursor-pointer" value=${hex || '#EFBCD5'} onInput=${event => commit(event.currentTarget.value)} aria-label=${label + ' picker'} />
        <div class="sand-color-preview flex-1 min-w-[180px]" style=${'background:' + (hex || '#EFBCD5')} role="img" aria-label=${'Preview of ' + (hex || 'the current color')}></div>
      </div>
      ${showPresets ? html`
        <div class="flex flex-wrap gap-2" role="group" aria-label="Preset colors">
          ${presets.map(color => html`
            <button key=${color} type="button" class="w-7 h-7 rounded-lg border-2 ${hex === color ? 'border-white' : 'border-sand-border'}" style=${'background:' + color} title=${color} aria-label=${'Use ' + color} aria-pressed=${hex === color ? 'true' : 'false'} onClick=${() => commit(color)}></button>
          `)}
        </div>
      ` : null}
      ${!hex ? html`<p id=${uid + '-error'} class="text-[11px] text-[#efbcd5]" role="status">Enter a valid 3 or 6 digit hex color.</p>` : null}
    </div>
  `;
}

export function Combobox({ options = [], value, onChange, label = 'Choose an option', placeholder = 'Type to filter', id, disabled = false }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef(null);
  const uid = useId('sand-combobox');
  const controlId = id || uid;

  useEffect(() => {
    if (disabled) setOpen(false);
    const close = event => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('touchstart', close);
    };
  }, [disabled]);

  const selected = options.find(option => String(option.value) === String(value));
  const filtered = options.filter(option => String(option.label).toLowerCase().includes(query.toLowerCase()));

  const choose = option => {
    if (!option || option.disabled || disabled) return;
    if (onChange) onChange(option.value);
    setQuery('');
    setOpen(false);
  };

  const onKeyDown = event => {
    if (disabled) return;
    if (event.key === 'Escape') { setOpen(false); setQuery(''); return; }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActive(index => {
        const next = event.key === 'ArrowDown' ? index + 1 : index - 1;
        return (next + filtered.length) % Math.max(1, filtered.length);
      });
      return;
    }
    if (event.key === 'Enter' && open) { event.preventDefault(); choose(filtered[active]); }
  };

  return html`
    <div class="sand-combobox" ref=${rootRef}>
      <label class="sand-field-label" for=${controlId}>${label}</label>
      <input
        id=${controlId}
        class="sand-input"
        role="combobox"
        disabled=${disabled}
        aria-disabled=${disabled ? 'true' : null}
        aria-expanded=${open && !disabled ? 'true' : 'false'}
        aria-controls=${controlId + '-listbox'}
        aria-autocomplete="list"
        aria-activedescendant=${open && filtered[active] ? controlId + '-option-' + active : null}
        value=${open ? query : (selected ? selected.label : '')}
        placeholder=${placeholder}
        onFocus=${() => { if (disabled) return; setOpen(true); setQuery(''); setActive(0); }}
        onBlur=${event => {
          if (rootRef.current && event.relatedTarget && !rootRef.current.contains(event.relatedTarget)) {
            setOpen(false);
            setQuery('');
          }
        }}
        onInput=${event => { if (disabled) return; setQuery(event.currentTarget.value); setOpen(true); setActive(0); }}
        onKeyDown=${onKeyDown}
      />
      ${open && !disabled ? html`
        <div id=${controlId + '-listbox'} class="sand-combobox-panel w-full" role="listbox" aria-label=${label}>
          ${filtered.length === 0 ? html`<div class="px-2 py-3 text-xs text-sand-secondary">No options</div>` : null}
          ${filtered.map((option, index) => html`
            <button
              key=${option.value}
              id=${controlId + '-option-' + index}
              type="button"
              role="option"
              aria-selected=${String(option.value) === String(value) ? 'true' : 'false'}
              aria-disabled=${option.disabled ? 'true' : null}
              class=${classNames('sand-option-row', index === active ? 'is-highlighted' : '')}
              onMouseDown=${event => event.preventDefault()}
              onMouseEnter=${() => setActive(index)}
              onClick=${() => choose(option)}
            >${option.label}</button>
          `)}
        </div>
      ` : null}
    </div>
  `;
}

export function DataTable({ columns = [], rows = [], searchable = true, sortable = true, selectable = false, pageSize = 5, empty = 'No rows match this search.', onSelectionChange }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState(null);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState([]);
  const uid = useId('sand-table');
  const size = Math.max(1, Math.floor(Number(pageSize) || 5));
  const rowIds = useMemo(() => ids(rows), [rows]);
  const rowKey = rowIds.join('|');

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const result = needle ? rows.filter(row => columns.some(column => String(row[column.key] == null ? '' : row[column.key]).toLowerCase().includes(needle))) : rows.slice();
    if (sort) {
      result.sort((a, b) => {
        const value = String(a[sort.key]).localeCompare(String(b[sort.key]), undefined, { numeric: true });
        return sort.direction === 'asc' ? value : -value;
      });
    }
    return result;
  }, [rows, columns, query, sort]);

  useEffect(() => {
    setPage(0);
    setSelected(current => {
      const next = current.filter(id => rowIds.indexOf(id) >= 0);
      if (next.length !== current.length && onSelectionChange) onSelectionChange(next);
      return next;
    });
  }, [query, sort, rowKey]);

  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const currentPage = Math.min(page, pages - 1);
  const visible = filtered.slice(currentPage * size, (currentPage + 1) * size);

  const toggleSort = column => {
    if (!sortable || column.sortable === false) return;
    setSort(current => !current || current.key !== column.key ? { key: column.key, direction: 'asc' } : { key: column.key, direction: current.direction === 'asc' ? 'desc' : 'asc' });
  };

  const toggleRow = id => {
    setSelected(current => {
      const next = current.indexOf(id) >= 0 ? current.filter(item => item !== id) : current.concat([id]);
      if (onSelectionChange) onSelectionChange(next);
      return next;
    });
  };

  return html`
    <div class="space-y-3">
      ${searchable ? html`
        <label class="relative block max-w-xs" htmlFor=${uid + '-search'}>
          <${Icon} name="search" class="w-4 h-4 absolute left-3 top-3 text-sand-muted" />
          <input id=${uid + '-search'} class="sand-input pl-9" value=${query} onInput=${event => setQuery(event.currentTarget.value)} placeholder="Search rows..." aria-label="Search table rows" />
        </label>
      ` : null}
      <div class="sand-table-wrap" role="region" aria-label="Data table" tabindex="0">
        <table class="sand-table">
          <thead>
            <tr>
              ${selectable ? html`<th scope="col"><span class="sr-only">Select</span></th>` : null}
              ${columns.map(column => html`
                <th key=${column.key} scope="col" aria-sort=${sort && sort.key === column.key ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  ${sortable && column.sortable !== false ? html`
                    <button type="button" class="sand-table-sort" onClick=${() => toggleSort(column)}>${column.label}<span aria-hidden="true"> ${sort && sort.key === column.key ? (sort.direction === 'asc' ? 'up' : 'down') : 'sort'}</span></button>
                  ` : column.label}
                </th>
              `)}
            </tr>
          </thead>
          <tbody>
            ${visible.length === 0 ? html`<tr><td colSpan=${columns.length + (selectable ? 1 : 0)} class="py-8 text-center text-xs text-sand-secondary">${empty}</td></tr>` : null}
            ${visible.map(row => html`
              <tr key=${row.id} class=${selected.indexOf(row.id) >= 0 ? 'is-selected' : ''}>
                ${selectable ? html`<td><input type="checkbox" checked=${selected.indexOf(row.id) >= 0} onChange=${() => toggleRow(row.id)} aria-label=${'Select row ' + row.id} /></td>` : null}
                ${columns.map(column => html`<td key=${column.key}>${column.render ? column.render(row) : row[column.key]}</td>`)}
              </tr>
            `)}
          </tbody>
        </table>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3 text-[11px] text-sand-secondary">
        <span aria-live="polite">${filtered.length} row${filtered.length === 1 ? '' : 's'} · page ${currentPage + 1} of ${pages}</span>
        <div class="flex items-center gap-2">
          <${Button} size="sm" disabled=${currentPage === 0} onClick=${() => setPage(value => Math.max(0, value - 1))}>Previous</${Button}>
          <${Button} size="sm" disabled=${currentPage >= pages - 1} onClick=${() => setPage(value => Math.min(pages - 1, value + 1))}>Next</${Button}>
        </div>
      </div>
    </div>
  `;
}

function pad(value) { return String(value).padStart(2, '0'); }
function toIso(date) { return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()); }
function parseIso(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return new Date();
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

const WEEKDAYS = [
  { short: 'M', long: 'Monday' }, { short: 'T', long: 'Tuesday' }, { short: 'W', long: 'Wednesday' },
  { short: 'T', long: 'Thursday' }, { short: 'F', long: 'Friday' }, { short: 'S', long: 'Saturday' }, { short: 'S', long: 'Sunday' }
];

export function DatePicker({ value, onChange, label = 'Date', id }) {
  const selected = value ? parseIso(value) : null;
  const [cursor, setCursor] = useState(() => selected ? new Date(selected.getFullYear(), selected.getMonth(), 1) : new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const gridRef = useRef(null);
  const uid = useId('sand-date');
  const controlId = id || uid;
  const today = toIso(new Date());

  useEffect(() => {
    if (value) {
      const date = parseIso(value);
      setCursor(new Date(date.getFullYear(), date.getMonth(), 1));
    }
  }, [value]);

  const shiftMonth = amount => setCursor(current => new Date(current.getFullYear(), current.getMonth() + amount, 1));
  const monthLabel = cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const firstOffset = (cursor.getDay() + 6) % 7;
  const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: firstOffset + daysInMonth }, (_, index) => index < firstOffset ? null : index - firstOffset + 1);
  const weeks = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));

  const choose = day => {
    const iso = toIso(new Date(cursor.getFullYear(), cursor.getMonth(), day));
    if (onChange) onChange(iso);
  };

  const focusDay = day => {
    window.setTimeout(() => {
      const target = gridRef.current && gridRef.current.querySelector('[data-day="' + day + '"]');
      if (target) target.focus();
    }, 0);
  };

  const onKeyDown = event => {
    const current = Number(event.currentTarget.getAttribute('data-day') || 0);
    if (!current) return;
    let day = current;
    if (event.key === 'ArrowRight') day += 1;
    else if (event.key === 'ArrowLeft') day -= 1;
    else if (event.key === 'ArrowDown') day += 7;
    else if (event.key === 'ArrowUp') day -= 7;
    else if (event.key === 'Home') day = 1;
    else if (event.key === 'End') day = daysInMonth;
    else if (event.key === 'PageUp') { shiftMonth(-1); focusDay(current); return; }
    else if (event.key === 'PageDown') { shiftMonth(1); focusDay(current); return; }
    else return;
    event.preventDefault();
    if (day < 1) { shiftMonth(-1); focusDay(1); }
    else if (day > daysInMonth) { shiftMonth(1); focusDay(day - daysInMonth); }
    else { choose(day); focusDay(day); }
  };

  return html`
    <div class="space-y-3">
      <label class="sand-field-label" id=${controlId + '-label'}>${label}</label>
      <div class="sand-card p-4 max-w-[320px] space-y-3" role="group" aria-labelledby=${controlId + '-label'}>
        <div class="flex items-center justify-between gap-2">
          <${Button} size="xs" ariaLabel="Previous month" onClick=${() => shiftMonth(-1)}><${Icon} name="chevron-left" class="w-3.5 h-3.5" /></${Button}>
          <span class="text-sm font-semibold text-white" aria-live="polite">${monthLabel}</span>
          <${Button} size="xs" ariaLabel="Next month" onClick=${() => shiftMonth(1)}><${Icon} name="chevron-right" class="w-3.5 h-3.5" /></${Button}>
        </div>
        <div class="sand-date-grid" ref=${gridRef} role="grid" aria-label=${monthLabel}>
          <div class="sand-date-row" role="row">
            ${WEEKDAYS.map((day, index) => html`<div key=${'h' + index} class="text-center text-[10px] text-sand-muted" role="columnheader" aria-label=${day.long}>${day.short}</div>`)}
          </div>
          ${weeks.map((week, weekIndex) => html`
            <div key=${'w' + weekIndex} class="sand-date-row" role="row">
              ${week.map((day, dayIndex) => {
                if (!day) return html`<span key=${'e' + dayIndex} role="gridcell"></span>`;
                const iso = toIso(new Date(cursor.getFullYear(), cursor.getMonth(), day));
                const labelText = new Date(cursor.getFullYear(), cursor.getMonth(), day)
                  .toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
                return html`
                  <button
                    key=${iso}
                    type="button"
                    data-day=${day}
                    role="gridcell"
                    class=${classNames('sand-date-cell', iso === value ? 'is-selected' : '', iso === today ? 'is-today' : '')}
                    aria-selected=${iso === value ? 'true' : 'false'}
                    aria-label=${labelText}
                    tabindex=${iso === value || (!value && day === 1) ? '0' : '-1'}
                    onClick=${() => choose(day)}
                    onKeyDown=${onKeyDown}
                  >${day}</button>
                `;
              })}
            </div>
          `)}
        </div>
        <div class="flex items-center justify-between text-[11px]">
          <span class="text-sand-secondary">${value ? 'Selected: ' + value : 'No date selected'}</span>
          ${value ? html`<button type="button" class="text-sand-muted hover:text-white" onClick=${() => onChange && onChange('')}>Clear</button>` : null}
        </div>
      </div>
    </div>
  `;
}

export function FileUploader({ onFiles, accept, multiple = true, label = 'Drop files here' }) {
  const [dragging, setDragging] = useState(false);
  const [files, setFiles] = useState([]);
  const inputRef = useRef(null);
  const uid = useId('sand-upload');

  const acceptFiles = list => {
    const next = Array.prototype.slice.call(list || []);
    setFiles(next);
    if (onFiles) onFiles(next);
  };

  return html`
    <div class="space-y-3">
      <input
        ref=${inputRef}
        id=${uid + '-input'}
        type="file"
        class="sr-only"
        accept=${accept}
        multiple=${multiple}
        onChange=${event => acceptFiles(event.currentTarget.files)}
        aria-label=${label}
      />
      <div
        class=${classNames('sand-upload-zone', dragging ? 'is-dragging' : '')}
        role="button"
        tabindex="0"
        aria-label=${label + '. Activate to choose files.'}
        onClick=${() => inputRef.current && inputRef.current.click()}
        onKeyDown=${event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); inputRef.current && inputRef.current.click(); } }}
        onDragOver=${event => { event.preventDefault(); setDragging(true); }}
        onDragLeave=${() => setDragging(false)}
        onDrop=${event => { event.preventDefault(); setDragging(false); acceptFiles(event.dataTransfer.files); }}
      >
        <${Icon} name="upload-cloud" class="w-7 h-7 theme-text-primary mx-auto mb-3" />
        <div class="text-sm font-semibold text-white">${label}</div>
        <p class="text-[11px] text-sand-secondary mt-1">Click, drag and drop, or press Enter. Files stay in your browser.</p>
      </div>
      ${files.length ? html`
        <ul class="space-y-2" aria-live="polite">
          ${files.map((file, index) => html`
            <li key=${index} class="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-sand-surface border border-sand-border text-xs">
              <span class="flex items-center gap-2 min-w-0"><${Icon} name="file" class="w-3.5 h-3.5 text-sand-muted" /><span class="truncate text-white">${file.name}</span></span>
              <span class="font-mono text-sand-muted">${Math.max(1, Math.round(file.size / 1024))} KB</span>
            </li>
          `)}
        </ul>
      ` : null}
    </div>
  `;
}

export function TreeView({ nodes = [], selected, onSelect, label = 'File tree' }) {
  const [expanded, setExpanded] = useState(() => {
    const initial = {};
    nodes.forEach(node => { if (node.children && node.children.length) initial[node.id] = !!node.defaultOpen; });
    return initial;
  });
  const [activeId, setActiveId] = useState(() => nodes[0] && nodes[0].id);
  const rootRef = useRef(null);
  const parentOf = {};
  const flat = [];
  const flatten = (list, parent) => {
    list.forEach(node => {
      if (!node) return;
      parentOf[node.id] = parent;
      flat.push(node);
      if (node.children && expanded[node.id]) flatten(node.children, node.id);
    });
  };
  flatten(nodes, null);

  const focusNode = nodeId => {
    setActiveId(nodeId);
    window.setTimeout(() => {
      const target = rootRef.current && rootRef.current.querySelector('[data-tree-id="' + String(nodeId).replace(/"/g, '') + '"]');
      if (target) target.focus();
    }, 0);
  };

  const activate = node => {
    if (onSelect) onSelect(node.id);
  };

  const renderNode = (node, depth, index, siblings) => {
    const hasChildren = !!(node.children && node.children.length);
    const isOpen = !!expanded[node.id];
    return html`
      <li key=${node.id} role="none">
        <div
          data-tree-id=${node.id}
          class=${classNames('sand-tree-node', selected === node.id ? 'is-selected' : '')}
          role="treeitem"
          aria-expanded=${hasChildren ? (isOpen ? 'true' : 'false') : null}
          aria-selected=${selected === node.id ? 'true' : 'false'}
          aria-level=${depth + 1}
          aria-posinset=${index + 1}
          aria-setsize=${siblings}
          tabindex=${activeId === node.id ? '0' : '-1'}
          style=${'padding-left:' + (6 + depth * 16) + 'px'}
          onFocus=${() => setActiveId(node.id)}
          onClick=${() => { setActiveId(node.id); if (hasChildren) setExpanded(current => Object.assign({}, current, { [node.id]: !current[node.id] })); activate(node); }}
          onKeyDown=${event => {
            const position = flat.findIndex(item => item.id === node.id);
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); activate(node); }
            if (event.key === 'ArrowDown') { event.preventDefault(); if (flat[position + 1]) focusNode(flat[position + 1].id); }
            if (event.key === 'ArrowUp') { event.preventDefault(); if (flat[position - 1]) focusNode(flat[position - 1].id); }
            if (event.key === 'Home') { event.preventDefault(); if (flat[0]) focusNode(flat[0].id); }
            if (event.key === 'End') { event.preventDefault(); if (flat[flat.length - 1]) focusNode(flat[flat.length - 1].id); }
            if (event.key === 'ArrowRight' && hasChildren) {
              event.preventDefault();
              if (!isOpen) setExpanded(current => Object.assign({}, current, { [node.id]: true }));
              else if (node.children[0]) focusNode(node.children[0].id);
            }
            if (event.key === 'ArrowLeft') {
              event.preventDefault();
              if (hasChildren && isOpen) setExpanded(current => Object.assign({}, current, { [node.id]: false }));
              else if (parentOf[node.id]) focusNode(parentOf[node.id]);
            }
          }}
        >
          ${hasChildren ? html`<${Icon} name=${isOpen ? 'chevron-down' : 'chevron-right'} class="w-3.5 h-3.5 text-sand-muted" />` : html`<span class="w-3.5"></span>`}
          <${Icon} name=${node.icon || (hasChildren ? 'folder' : 'file')} class="w-3.5 h-3.5 theme-text-primary" />
          <span>${node.label}</span>
        </div>
        ${hasChildren && isOpen ? html`<ul role="group">${node.children.map((child, childIndex) => renderNode(child, depth + 1, childIndex, node.children.length))}</ul>` : null}
      </li>
    `;
  };

  return html`<ul ref=${rootRef} class="sand-card p-3 space-y-0.5" role="tree" aria-label=${label}>${nodes.map((node, index) => renderNode(node, 0, index, nodes.length))}</ul>`;
}

/* Rating is a slider so every fraction of a star is selectable and exposed as
   one accessible value. `splits` is the number of choices inside each star. */
export function Rating({ value, defaultValue = 0, max = 5, splits = 1, onChange, label = 'Rating', disabled = false, compact = false }) {
  const safeMax = clamp(Math.round(Number(max) || 5), 1, 10);
  const safeSplits = clamp(Math.round(Number(splits) || 1), 1, 10);
  const step = 1 / safeSplits;
  const [fallback, setFallback] = useState(() => quantizeRating(defaultValue, step, safeMax));
  const current = value === undefined ? fallback : quantizeRating(value, step, safeMax);
  const dragging = useRef(false);

  const commit = raw => {
    const next = quantizeRating(raw, step, safeMax);
    if (next === current) return;
    if (value === undefined) setFallback(next);
    if (typeof onChange === 'function') onChange(next);
  };

  const valueFromPointer = event => {
    const box = event.currentTarget.getBoundingClientRect();
    if (!box.width) return current;
    return clamp((event.clientX - box.left) / box.width, 0, 1) * safeMax;
  };

  const beginDrag = event => {
    if (disabled || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    event.currentTarget.focus();
    dragging.current = true;
    if (event.currentTarget.setPointerCapture) {
      try { event.currentTarget.setPointerCapture(event.pointerId); }
      catch (err) { /* Synthetic events may not support pointer capture. */ }
    }
    commit(valueFromPointer(event));
  };

  const moveDrag = event => {
    if (!dragging.current || disabled) return;
    event.preventDefault();
    commit(valueFromPointer(event));
  };

  const endDrag = event => {
    dragging.current = false;
    if (event && event.currentTarget && event.currentTarget.releasePointerCapture) {
      try { event.currentTarget.releasePointerCapture(event.pointerId); }
      catch (err) { /* Capture may already have been released. */ }
    }
  };

  const onKeyDown = event => {
    if (disabled) return;
    const changes = {
      ArrowRight: current + step, ArrowUp: current + step,
      ArrowLeft: current - step, ArrowDown: current - step,
      PageUp: current + 1, PageDown: current - 1,
      Home: 0, End: safeMax
    };
    if (!Object.prototype.hasOwnProperty.call(changes, event.key)) return;
    event.preventDefault();
    commit(changes[event.key]);
  };

  const stars = Array.from({ length: safeMax }, (_, index) => index + 1);

  return html`
    <div class="inline-flex items-center gap-2">
      <div
        class=${classNames('inline-flex items-center gap-1 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70',
          disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer')}
        role="slider"
        tabindex=${disabled ? '-1' : '0'}
        aria-label=${label}
        aria-valuemin="0"
        aria-valuemax=${safeMax}
        aria-valuenow=${formatRating(current)}
        aria-valuetext=${formatRating(current) + ' out of ' + safeMax + ' stars'}
        aria-disabled=${disabled ? 'true' : null}
        onPointerDown=${beginDrag}
        onPointerMove=${moveDrag}
        onPointerUp=${endDrag}
        onPointerCancel=${endDrag}
        onLostPointerCapture=${endDrag}
        onKeyDown=${onKeyDown}
      >
        ${stars.map(star => {
          const fill = clamp(current - (star - 1), 0, 1);
          const clip = 'clip-path: inset(0 ' + Math.round((1 - fill) * 100) + '% 0 0)';
          return html`
            <span key=${star} class="relative inline-flex w-4 h-4" aria-hidden="true">
              <${Icon} name="star" class="absolute inset-0 w-4 h-4 text-sand-muted" />
              <span class="absolute inset-0 overflow-hidden" style=${clip}>
                <${Icon} name="star" class="w-4 h-4 theme-text-primary" />
              </span>
            </span>
          `;
        })}
      </div>
      ${compact ? null : html`<span class="text-[10px] font-mono text-sand-secondary">${formatRating(current)} / ${safeMax}</span>`}
    </div>
  `;
}

export function SplitPanels({ direction = 'horizontal', initial = 50, min = 20, max = 80, start, end, height = 320, label = 'Resizable split panels' }) {
  const [size, setSize] = useState(clamp(Number(initial) || 50, min, max));
  const vertical = direction === 'vertical';
  const dragging = useRef(false);
  const rootRef = useRef(null);
  const savedUserSelect = useRef('');
  const slug = String(label).replace(/[^a-z0-9]/gi, '-').toLowerCase();
  const uid = useId('sand-split');

  useEffect(() => {
    const move = event => {
      if (!dragging.current || !rootRef.current) return;
      event.preventDefault();
      const box = rootRef.current.getBoundingClientRect();
      const raw = vertical ? ((event.clientY - box.top) / box.height) * 100 : ((event.clientX - box.left) / box.width) * 100;
      setSize(clamp(raw, min, max));
    };
    const stop = () => {
      if (!dragging.current) return;
      dragging.current = false;
      document.body.style.userSelect = savedUserSelect.current;
    };
    const finishAll = () => {
      dragging.current = false;
      document.body.style.userSelect = savedUserSelect.current;
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('blur', finishAll);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('blur', finishAll);
      finishAll();
    };
  }, [vertical, min, max]);

  const onKey = event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); setSize(value => clamp(value - 2, min, max)); }
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); setSize(value => clamp(value + 2, min, max)); }
    if (event.key === 'Home') { event.preventDefault(); setSize(min); }
    if (event.key === 'End') { event.preventDefault(); setSize(max); }
  };

  const beginDrag = event => {
    event.preventDefault();
    dragging.current = true;
    savedUserSelect.current = document.body.style.userSelect;
    document.body.style.userSelect = 'none';
    if (event.target.setPointerCapture && event.pointerId !== undefined) event.target.setPointerCapture(event.pointerId);
  };

  return html`
    <div
      ref=${rootRef}
      data-split-root=${uid}
      class=${classNames('sand-split', vertical ? 'sand-split--vertical' : '')}
      style=${'height:' + height + 'px'}
    >
      <div class="sand-split-pane" style=${vertical ? 'height:' + size + '%' : 'width:' + size + '%'}>${start}</div>
      <div
        id=${uid + '-divider'}
        class="sand-split-divider"
        role="separator"
        tabindex="0"
        aria-orientation=${vertical ? 'horizontal' : 'vertical'}
        aria-valuemin=${min}
        aria-valuemax=${max}
        aria-valuenow=${Math.round(size)}
        aria-label=${label + ' (' + slug + ')'}
        onPointerDown=${beginDrag}
        onKeyDown=${onKey}
        style=${vertical ? 'height:8px;width:100%' : 'width:8px;height:100%'}
      ></div>
      <div class="sand-split-pane flex-1">${end}</div>
    </div>
  `;
}

export const uiKitComponents = {
  CommandPalette,
  ColorPicker,
  Combobox,
  DataTable,
  DatePicker,
  FileUploader,
  Rating,
  TreeView,
  SplitPanels
};

export { SharedIcon, routeLink };

export function Avatar({ initials, color, presence, size = 'md' }) {
  return html`
    <span class=${'sand-avatar sand-avatar-' + size + ' ' + color}>
      ${initials}
      ${presence ? html`<span class=${'sand-presence ' + presence}></span>` : null}
    </span>
  `;
}

export function LikeButton({ liked = true, count = 0 }) {
  const [active, setActive] = useState(liked);
  return html`
    <${Button}
      aria-pressed=${active ? 'true' : 'false'}
      class=${'sand-btn sand-btn--text sand-btn--sm sand-btn--' + (active ? 'primary' : 'secondary')}
      onClick=${() => setActive(a => !a)}
    >
      <${Icon} name=${active ? 'heart' : 'heart'} class="w-3.5 h-3.5" />${active ? html`<span class="text-[10px]">${count}</span>` : ''}
    </${Button}>
  `;
}

export function ReactionPicker({ reactions = ['like', 'heart'] }) {
  const reactionLabels = { like: 'Like', heart: 'Heart', laugh: 'Loud laugh', wow: 'Wow', sad: 'Sad', angry: 'Angry' };
  return html`
    <div class="flex flex-wrap gap-2">
      ${reactions.map((r, i) => html`
        <${Button}
          key=${r}
          class=${'sand-btn sand-btn--plain sand-btn---xs'}
          aria-label=${reactionLabels[r]}
          onClick=${() => window.showToast && window.showToast('Reacted with ' + r, 'mint')}
        >
          <${Icon} name=${r} class="w-3.5 h-3.5" />
        </${Button}>
      `)}
    </div>
  `;
}

export function FollowButton({ following = true }) {
  const [active, setActive] = useState(following);
  return html`
    <${Button}
      aria-pressed=${active ? 'true' : 'false'}
      class=${'sand-pill-button ' + (active ? 'active' : '')}
      onClick=${() => setActive(a => !a)}
    >
      ${active ? 'Following' : 'Follow'}
    </${Button}>
  `;
}

export function MessageItem({ author = 'User', time = '2m', content = '' }) {
  return html`
    <${Card} class="p-3 space-y-1">
      <div class="flex items-start gap-3">
        <${Icon} name="user" class="w-3.5 h-3.5 text-sand-muted" />
        <div class="flex-1">
          <div class="text-[10px] text-sand-secondary">${time}</div>
          <strong>${author}</strong>
          <p class="text-[10px] text-sand-secondary">${content}</p>
        </div>
      </div>
    </${Card}>
  `;
}

export function MessageComposer({ placeholder = 'Type a message...' }) {
  const [value, setValue] = useState('');
  return html`
    <${Textarea}
      placeholder=${placeholder}
      value=${value}
      onInput=${event => setValue(event.currentTarget.value)}
      class="sand-textarea w-full"
      rows={3}
    />
  `;
}

export function TypingIndicator({ active = false }) {
  return html`
    <${Card} class="p-3 text-[10px] text-sand-secondary">
      ${active ? 'Someone is typing...' : ''}
    </${Card}>
  `;
}

export function AlertList({ alerts = 0 }) {
  return html`
    <${Card} class="p-3">
      <strong class="text-[10px] text-sand-secondary">${alerts} alerts</strong>
    </${Card}>
  `;
}

export function Textarea({ placeholder = '', value = '', onChange, rows = 3, class: cls = '' }) {
  return html`
    <textarea
      placeholder=${placeholder}
      value=${value}
      onInput=${event => onChange && onChange(event.currentTarget.value)}
      class=${cls}
      rows=${rows}
    />
  `;
}
