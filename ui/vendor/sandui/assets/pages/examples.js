/* ==========================================================================
   sandUI EXAMPLE PAGE HELPERS
   Small inline-handler helpers shared by the five example pages.
   showToast, copyHex, safeCopy, setThemePalette and sandRefreshIcons all live
   in assets/core.js and are used here, never redefined.
   ========================================================================== */

/* Toggle a .sand-switch and announce the new state. */
function toggleSwitch(el) {
  if (!el) return;
  const on = el.classList.toggle('on');
  el.setAttribute('aria-checked', on ? 'true' : 'false');
  const name = el.getAttribute('data-switch-label') || 'Setting';
  showToast(name + (on ? ' enabled' : ' disabled'), on ? 'mint' : 'petal');
}

/* Select one option inside a pill group or segmented control. */
function selectSegment(btn, group) {
  if (!btn) return;
  const scope = btn.closest('[data-segment-scope]') || document;
  const selector = '[data-segment-group="' + group + '"]';
  scope.querySelectorAll(selector).forEach(el => {
    const active = el === btn;
    el.classList.toggle('theme-icon-active', active);
    el.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  const label = btn.getAttribute('data-label') || btn.innerText.trim();
  showToast('Selected ' + label, 'lavender');
}

/* Mirror a range input into a text label and an optional progress track. */
function updateRange(el, outId) {
  if (!el) return;
  const out = document.getElementById(outId);
  if (out) out.innerText = el.value + (el.getAttribute('data-suffix') || '');
  const trackId = el.getAttribute('data-range-track');
  const track = trackId ? document.getElementById(trackId) : null;
  if (track && Number(el.max) > Number(el.min)) {
    const pct = ((Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min))) * 100;
    track.style.width = pct + '%';
  }
}

/* Validate and "save" the forms demo without leaving the page. */
function submitDemoForm() {
  const form = document.getElementById('demoForm');
  if (!form) return;
  if (!form.checkValidity()) {
    showToast('Please complete the required fields', 'magenta');
    form.reportValidity();
    return;
  }
  const data = new FormData(form);
  const name = String(data.get('name') || '').trim();
  showToast('Saved settings' + (name ? ' for ' + name : '') + ' successfully', 'mint');
  sandRefreshIcons();
}

/* Restore the forms demo to its original state. */
function resetDemoForm() {
  const form = document.getElementById('demoForm');
  if (!form) return;
  form.reset();
  const range = form.querySelector('input[type="range"]');
  if (range) updateRange(range, 'rangeValue');
  form.querySelectorAll('.sand-switch').forEach(el => {
    const initial = el.getAttribute('data-initial-on') === 'true';
    el.classList.toggle('on', initial);
    el.setAttribute('aria-checked', initial ? 'true' : 'false');
  });
  form.querySelectorAll('[data-segment-group]').forEach(el => {
    const initial = el.getAttribute('data-initial-active') === 'true';
    el.classList.toggle('theme-icon-active', initial);
    el.setAttribute('aria-pressed', initial ? 'true' : 'false');
  });
  showToast('Demo form reset to defaults', 'sky');
  sandRefreshIcons();
}

/* Filter the demo table by any visible cell text. */
function filterTable(query) {
  const q = String(query || '').toLowerCase().trim();
  const rows = document.querySelectorAll('#demoTable tbody tr[data-filter-row]');
  let visible = 0;
  rows.forEach(row => {
    const match = row.innerText.toLowerCase().indexOf(q) !== -1;
    row.style.display = match ? '' : 'none';
    if (match) visible++;
  });
  const empty = document.getElementById('tableEmpty');
  if (empty) empty.style.display = visible ? 'none' : 'flex';
  const count = document.getElementById('tableCount');
  if (count) count.innerText = visible + ' of ' + rows.length + ' rows';
  const clear = document.getElementById('tableClear');
  if (clear) clear.style.display = q ? '' : 'none';
}

function clearTableFilter() {
  const input = document.getElementById('tableFilter');
  if (input) {
    input.value = '';
    input.focus();
  }
  filterTable('');
}

/* Copy the text of a code block with the shared clipboard helper. */
function copyCode(id) {
  const el = document.getElementById(id);
  if (!el) return;
  safeCopy(el.innerText || el.textContent || '');
  showToast('Code snippet copied to clipboard', 'sky');
}

/* Fire a themed toast from the feedback examples. */
function showDemoToast(accent) {
  const labels = {
    petal: 'Petal', lavender: 'Lavender', purple: 'Purple', magenta: 'Magenta',
    indigo: 'Indigo', mint: 'Mint', sky: 'Sky', butter: 'Butter'
  };
  showToast((labels[accent] || 'Demo') + ' notification fired', accent || 'petal');
}

/* Swap a button into a temporary loading state, then restore it. */
function simulateLoading(btn) {
  if (!btn || btn.disabled) return;
  const original = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Working...</span>';
  sandRefreshIcons();
  showToast('Background task started', 'butter');
  setTimeout(function () {
    btn.innerHTML = original;
    btn.disabled = false;
    sandRefreshIcons();
    showToast('Task complete — controls are ready again', 'mint');
  }, 1400);
}

/* Switch the skeleton demo between loading and loaded content. */
function toggleSkeletons() {
  const area = document.getElementById('skeletonArea');
  if (!area) return;
  const loading = area.getAttribute('data-loading') === 'true';
  area.setAttribute('data-loading', loading ? 'false' : 'true');
  area.querySelectorAll('.skeleton-line').forEach(el => {
    el.style.display = loading ? 'none' : '';
  });
  const loaded = document.getElementById('loadedContent');
  if (loaded) loaded.style.display = loading ? '' : 'none';
  showToast(loading ? 'Content loaded successfully' : 'Loading content again...', loading ? 'mint' : 'butter');
  sandRefreshIcons();
}

/* Dismiss a callout banner by id. */
function dismissBanner(id) {
  const el = typeof id === 'string' ? document.getElementById(id) : id;
  if (!el) return;
  el.style.display = 'none';
  showToast('Notice dismissed', 'sky');
}

/* Expose helpers for inline HTML handlers. */
window.toggleSwitch = toggleSwitch;
window.selectSegment = selectSegment;
window.updateRange = updateRange;
window.submitDemoForm = submitDemoForm;
window.resetDemoForm = resetDemoForm;
window.filterTable = filterTable;
window.clearTableFilter = clearTableFilter;
window.copyCode = copyCode;
window.showDemoToast = showDemoToast;
window.simulateLoading = simulateLoading;
window.toggleSkeletons = toggleSkeletons;
window.dismissBanner = dismissBanner;
