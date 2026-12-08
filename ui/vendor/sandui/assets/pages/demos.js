/* ==========================================================================
   sandUI DEMO PAGE HELPERS
   Shared helpers for the eight interactive demo pages and the demo hub.
   showToast, safeCopy and sandRefreshIcons live in assets/core.js.
   ========================================================================== */

const DEMO_ORDER = [
  { key: 'demo-navigation', href: 'demo-navigation.html', label: 'Navigation Patterns', icon: 'compass', desc: 'Breadcrumbs, sidebar pills, tabs and a stepper.' },
  { key: 'demo-dashboard', href: 'demo-dashboard.html', label: 'Dashboard', icon: 'layout-dashboard', desc: 'Stat tiles, gauges, chart bars and activity.' },
  { key: 'demo-files', href: 'demo-files.html', label: 'File Manager', icon: 'folder-open', desc: 'Selectable files, view toggle and storage meter.' },
  { key: 'demo-settings', href: 'demo-settings.html', label: 'Settings', icon: 'settings-2', desc: 'Switches, range, select and a save action.' },
  { key: 'demo-profile', href: 'demo-profile.html', label: 'Profile', icon: 'user-round', desc: 'Profile header, stats, badges and tab panels.' },
  { key: 'demo-media', href: 'demo-media.html', label: 'Media Gallery', icon: 'images', desc: 'Pastel placeholders, favorites and filters.' },
  { key: 'demo-chat', href: 'demo-chat.html', label: 'Chat', icon: 'messages-square', desc: 'Message bubbles, composer and live append.' },
  { key: 'demo-kanban', href: 'demo-kanban.html', label: 'Kanban Board', icon: 'columns-3', desc: 'Three columns with movable task cards.' }
];

function renderDemoNav(page) {
  const mount = document.getElementById('demoNav');
  if (!mount) return;
  const idx = DEMO_ORDER.findIndex(item => item.key === page);
  if (idx === -1) return;
  const prev = idx > 0 ? DEMO_ORDER[idx - 1] : DEMO_ORDER[DEMO_ORDER.length - 1];
  const next = idx < DEMO_ORDER.length - 1 ? DEMO_ORDER[idx + 1] : DEMO_ORDER[0];

  mount.innerHTML =
    '<div class="max-w-[1380px] w-full mx-auto px-4 sm:px-8 pb-2">' +
      '<div class="sand-card p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">' +
        '<a href="' + prev.href + '" class="flex items-center gap-3 p-2.5 rounded-xl hover:bg-sand-surface transition min-w-0">' +
          '<i data-lucide="arrow-left" class="w-4 h-4 text-sand-muted flex-shrink-0"></i>' +
          '<span class="min-w-0"><span class="block text-[10.5px] text-sand-muted uppercase tracking-wide">Previous demo</span><span class="block text-xs font-semibold text-white truncate">' + prev.label + '</span></span>' +
        '</a>' +
        '<a href="more-demos.html" class="px-3.5 py-2 rounded-lg bg-sand-surface border border-sand-border text-xs font-semibold text-sand-secondary hover:text-white hover:border-sand-borderHover transition text-center">All demos</a>' +
        '<a href="' + next.href + '" class="flex items-center justify-end gap-3 p-2.5 rounded-xl hover:bg-sand-surface transition min-w-0">' +
          '<span class="min-w-0 text-right"><span class="block text-[10.5px] text-sand-muted uppercase tracking-wide">Next demo</span><span class="block text-xs font-semibold text-white truncate">' + next.label + '</span></span>' +
          '<i data-lucide="arrow-right" class="w-4 h-4 text-sand-muted flex-shrink-0"></i>' +
        '</a>' +
      '</div>' +
    '</div>';
}

/* Select one tab button within a [data-tab-scope] container. */
function selectDemoTab(btn) {
  if (!btn) return;
  const scope = btn.closest('[data-tab-scope]') || document;
  const group = btn.getAttribute('data-tab-group') || 'default';
  const targetId = btn.getAttribute('data-tab-target');
  scope.querySelectorAll('[data-tab-group="' + group + '"]').forEach(el => {
    const active = el === btn;
    el.classList.toggle('theme-icon-active', active);
    el.classList.toggle('text-sand-secondary', !active);
    el.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  scope.querySelectorAll('[data-tab-panel="' + group + '"]').forEach(panel => {
    panel.style.display = panel.id === targetId ? '' : 'none';
  });
  const label = btn.getAttribute('data-tab-label') || btn.innerText.trim();
  showToast('Selected tab: ' + label, 'lavender');
}

/* Toggle a .sand-switch and announce the new state. */
function toggleDemoSwitch(el) {
  if (!el) return;
  const on = el.classList.toggle('on');
  el.setAttribute('aria-checked', on ? 'true' : 'false');
  const name = el.getAttribute('data-switch-label') || 'Setting';
  showToast(name + (on ? ' enabled' : ' disabled'), on ? 'mint' : 'petal');
}

/* Mirror a range input to a value label and optional track. */
function updateDemoRange(el, outId) {
  if (!el) return;
  const out = document.getElementById(outId);
  const suffix = el.getAttribute('data-suffix') || '';
  if (out) out.innerText = el.value + suffix;
  const trackId = el.getAttribute('data-range-track');
  const track = trackId ? document.getElementById(trackId) : null;
  if (track && Number(el.max) > Number(el.min)) {
    const pct = ((Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min))) * 100;
    track.style.width = pct + '%';
  }
}

/* Append a user message in the chat demo. */
function sendChatMessage() {
  const input = document.getElementById('chatInput');
  const list = document.getElementById('chatMessages');
  if (!input || !list) return;
  const text = String(input.value || '').trim();
  if (!text) {
    showToast('Type a message before sending', 'magenta');
    input.focus();
    return;
  }
  const wrap = document.createElement('div');
  wrap.className = 'flex justify-end';
  wrap.innerHTML =
    '<div class="max-w-[78%] space-y-1">' +
      '<div class="px-3.5 py-2.5 rounded-2xl rounded-br-md theme-bg-primary text-sm leading-relaxed">' + escapeDemoText(text) + '</div>' +
      '<div class="text-[10px] text-sand-muted text-right font-mono">Just now</div>' +
    '</div>';
  list.appendChild(wrap);
  input.value = '';
  list.scrollTop = list.scrollHeight;
  showToast('Message sent', 'mint');
}

function escapeDemoText(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* Move a kanban card one column left or right. */
function moveKanbanCard(btn, direction) {
  if (!btn) return;
  const card = btn.closest('[data-kanban-card]');
  if (!card) return;
  const col = card.closest('[data-kanban-column]');
  const board = card.closest('[data-kanban-board]');
  if (!col || !board) return;
  const cols = Array.from(board.querySelectorAll('[data-kanban-column]'));
  const idx = cols.indexOf(col);
  const nextIdx = idx + direction;
  if (nextIdx < 0 || nextIdx >= cols.length) {
    showToast(direction < 0 ? 'Card is already in the first column' : 'Card is already in the last column', 'butter');
    return;
  }
  const target = cols[nextIdx];
  const list = target.querySelector('[data-kanban-list]');
  if (!list) return;
  list.appendChild(card);
  updateKanbanCounts(board);
  updateKanbanButtons(card, nextIdx, cols.length);
  showToast('Moved card to ' + (target.getAttribute('data-column-label') || 'column'), 'sky');
  sandRefreshIcons();
}

function updateKanbanCounts(board) {
  board.querySelectorAll('[data-kanban-column]').forEach(col => {
    const count = col.querySelectorAll('[data-kanban-card]').length;
    const badge = col.querySelector('[data-kanban-count]');
    if (badge) badge.innerText = String(count);
  });
}

function updateKanbanButtons(card, colIndex, totalCols) {
  const left = card.querySelector('[data-kanban-move="left"]');
  const right = card.querySelector('[data-kanban-move="right"]');
  if (left) {
    left.disabled = colIndex === 0;
    left.classList.toggle('opacity-40', colIndex === 0);
    left.classList.toggle('cursor-not-allowed', colIndex === 0);
  }
  if (right) {
    const atEnd = colIndex === totalCols - 1;
    right.disabled = atEnd;
    right.classList.toggle('opacity-40', atEnd);
    right.classList.toggle('cursor-not-allowed', atEnd);
  }
}

/* Toggle file selection in the files demo. */
function toggleFileSelection(el) {
  if (!el) return;
  const row = el.closest('[data-file-row]');
  if (!row) return;
  const selected = !el.classList.contains('theme-icon-active');
  el.classList.toggle('theme-icon-active', selected);
  el.classList.toggle('text-sand-muted', !selected);
  el.setAttribute('aria-pressed', selected ? 'true' : 'false');
  row.classList.toggle('border-sand-borderHover', selected);
  row.classList.toggle('bg-sand-surfaceHover', selected);
  const name = row.getAttribute('data-file-name') || 'File';
  updateFileSelectionCount();
  showToast((selected ? 'Selected ' : 'Deselected ') + name, selected ? 'mint' : 'sky');
  sandRefreshIcons();
}

function updateFileSelectionCount() {
  const countEl = document.getElementById('fileSelectionCount');
  if (!countEl) return;
  const selected = document.querySelectorAll('[data-file-select].theme-icon-active').length;
  countEl.innerText = selected + ' selected';
}

/* Toggle favorite state in the media demo. */
function toggleMediaFavorite(el) {
  if (!el) return;
  const active = !el.classList.contains('text-[#efbcd5]');
  el.classList.toggle('text-[#efbcd5]', active);
  el.classList.toggle('text-white/70', !active);
  const icon = el.querySelector('[data-lucide], svg');
  if (icon) {
    icon.setAttribute('fill', active ? 'currentColor' : 'none');
  }
  el.setAttribute('aria-pressed', active ? 'true' : 'false');
  const label = el.getAttribute('data-media-label') || 'Media item';
  showToast((active ? 'Favorited ' : 'Removed favorite from ') + label, active ? 'petal' : 'sky');
  sandRefreshIcons();
}

/* Copy a code snippet by element id. */
function copyDemoCode(id) {
  const el = document.getElementById(id);
  if (!el) return;
  safeCopy(el.innerText || el.textContent || '');
  showToast('Code snippet copied to clipboard', 'sky');
}

/* Switch file demo between grid and list views. */
function setDemoView(mode) {
  const grid = document.getElementById('filesGridView');
  const list = document.getElementById('filesListView');
  if (!grid || !list) return;
  const isGrid = mode === 'grid';
  grid.style.display = isGrid ? '' : 'none';
  list.style.display = isGrid ? 'none' : '';
  document.querySelectorAll('[data-view-btn]').forEach(btn => {
    const active = btn.getAttribute('data-view-btn') === mode;
    btn.classList.toggle('theme-icon-active', active);
    btn.classList.toggle('text-sand-secondary', !active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  showToast(isGrid ? 'Grid view enabled' : 'List view enabled', 'lavender');
}

/* Filter media cards by category. */
function filterMedia(category, btn) {
  const cards = document.querySelectorAll('[data-media-card]');
  cards.forEach(card => {
    const cat = card.getAttribute('data-media-category') || 'all';
    const show = category === 'all' || cat === category;
    card.style.display = show ? '' : 'none';
  });
  if (btn) {
    const scope = btn.closest('[data-filter-scope]') || document;
    scope.querySelectorAll('[data-media-filter]').forEach(el => {
      const active = el === btn;
      el.classList.toggle('theme-icon-active', active);
      el.classList.toggle('text-sand-secondary', !active);
      el.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }
  showToast('Showing ' + category + ' media', 'mint');
}

function initDemoPage() {
  const page = document.body.getAttribute('data-page') || '';
  renderDemoNav(page);

  const board = document.querySelector('[data-kanban-board]');
  if (board) {
    const cols = Array.from(board.querySelectorAll('[data-kanban-column]'));
    updateKanbanCounts(board);
    cols.forEach((col, colIndex) => {
      col.querySelectorAll('[data-kanban-card]').forEach(card => updateKanbanButtons(card, colIndex, cols.length));
    });
  }

  updateFileSelectionCount();

  document.querySelectorAll('input[type="range"][data-demo-range]').forEach(el => {
    const outId = el.getAttribute('data-range-output');
    if (outId) updateDemoRange(el, outId);
  });

  sandRefreshIcons();
}

window.DEMO_ORDER = DEMO_ORDER;
window.renderDemoNav = renderDemoNav;
window.selectDemoTab = selectDemoTab;
window.toggleDemoSwitch = toggleDemoSwitch;
window.updateDemoRange = updateDemoRange;
window.sendChatMessage = sendChatMessage;
window.moveKanbanCard = moveKanbanCard;
window.toggleFileSelection = toggleFileSelection;
window.toggleMediaFavorite = toggleMediaFavorite;
window.copyDemoCode = copyDemoCode;
window.setDemoView = setDemoView;
window.filterMedia = filterMedia;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initDemoPage);
} else {
  initDemoPage();
}
