/* App Shelf page: playful, animated app icons with no list cards. */

let currentAppCategory = 'all';

function renderAppShelf() {
  const container = document.getElementById('appShelfContainer');
  if (!container) return;
  container.textContent = '';
  container.className = 'grid grid-cols-3 sm:grid-cols-5 gap-x-4 gap-y-8 py-3';

  const filtered = currentAppCategory === 'all'
    ? appsData
    : appsData.filter(app => app.category === currentAppCategory);

  filtered.forEach((app, idx) => {
    const tile = document.createElement('div');
    tile.className = 'sand-app-tile flex flex-col items-center gap-2.5 cursor-pointer filterable-item';
    tile.onclick = () => selectShelfApp(app, tile);
    tile.innerHTML =
      '<div class="sand-app-icon w-20 h-20 sm:w-24 sm:h-24 flex items-center justify-center text-black" ' +
        'style="background:linear-gradient(145deg,' + app.innerBg + ' 0%,' + app.outerBg + ' 130%);' +
        'animation-delay:' + (idx * 0.35).toFixed(2) + 's;' +
        'box-shadow:inset 0 1px 0 rgba(255,255,255,0.35), 0 10px 24px -14px rgba(0,0,0,0.9);">' +
        '<span class="absolute inset-x-3 top-2 h-1 rounded-full bg-black/20"></span>' +
        '<span class="sand-app-glyph w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center bg-black/10">' +
          '<i data-lucide="' + app.icon + '" class="w-7 h-7 sm:w-8 sm:h-8 stroke-[1.75]"></i>' +
        '</span>' +
      '</div>' +
      '<div class="sand-app-label text-center">' +
        '<div class="text-[13px] font-semibold text-white">' + app.name + '</div>' +
        '<div class="text-[11px] text-sand-secondary capitalize">' + app.category + '</div>' +
      '</div>';
    container.appendChild(tile);
  });

  sandRefreshIcons();
}

function selectShelfApp(app, tile) {
  if (tile) {
    const icon = tile.querySelector('.sand-app-icon');
    if (icon) {
      icon.classList.remove('pop');
      void icon.offsetWidth;
      icon.classList.add('pop');
      setTimeout(() => icon.classList.remove('pop'), 500);
    }
  }

  const name = document.getElementById('selectedAppName');
  const desc = document.getElementById('selectedAppDesc');
  if (name) name.textContent = app.name;
  if (desc) desc.textContent = app.desc;

  showToast(app.name + ' launched', 'lavender');
}

function filterShelfCategory(cat, btn) {
  currentAppCategory = cat;
  document.querySelectorAll('.shelf-cat-btn').forEach(b => {
    b.className = 'shelf-cat-btn px-3 py-1.5 rounded-lg text-xs font-medium text-sand-secondary hover:text-white bg-sand-surface transition cursor-pointer';
  });
  if (btn) btn.className = 'shelf-cat-btn px-3 py-1.5 rounded-lg text-xs font-medium bg-sand-pill text-white transition cursor-pointer';
  renderAppShelf();
}

renderAppShelf();
