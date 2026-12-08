/* Devices & Nodes page. */

function renderDevices() {
  const grid = document.getElementById('devicesGrid');
  if (!grid) return;
  grid.innerHTML = '';

  let onlineCount = 0;
  let totalPorts = 0;

  devicesData.forEach(dev => {
    if (dev.online) {
      onlineCount++;
      totalPorts += dev.ports;
    }

    const sideDot = document.getElementById('side-dot-' + dev.id);
    if (sideDot) {
      sideDot.className = dev.online
        ? 'w-2 h-2 rounded-full theme-dot-primary'
        : 'w-2 h-2 rounded-full bg-sand-muted';
    }

    const card = document.createElement('div');
    card.id = 'node-' + dev.id;
    card.onclick = () => toggleDeviceState(dev.id);
    card.className = 'sand-card sand-card-interactive p-5 cursor-pointer filterable-item';
    card.innerHTML =
      '<div class="flex items-center justify-between mb-4">' +
        '<div class="sand-icon-box ' + (dev.online ? 'theme-icon-active' : '') + '"><i data-lucide="monitor" class="w-4 h-4"></i></div>' +
        '<span class="text-[11px] font-mono ' + (dev.online ? 'theme-text-primary' : 'text-sand-muted') + '">' + (dev.online ? 'ACTIVE' : 'IDLE') + '</span>' +
      '</div>' +
      '<div class="font-bold text-base text-white mb-0.5">' + dev.name + '</div>' +
      '<div class="text-xs text-sand-secondary mb-5">' + dev.os + '</div>' +
      '<div class="flex items-center justify-between text-xs">' +
        '<span class="flex items-center gap-2 ' + (dev.online ? 'text-white font-medium' : 'text-sand-muted') + '">' +
          '<span class="w-2 h-2 rounded-full ' + (dev.online ? 'theme-dot-primary' : 'bg-sand-muted') + '"></span>' + dev.lastSeen +
        '</span>' +
        '<span class="' + (dev.ports > 0 ? 'text-sand-secondary' : 'text-sand-muted') + '">' + dev.ports + ' ports</span>' +
      '</div>';
    grid.appendChild(card);
  });

  const summary = document.getElementById('deviceSummaryText');
  if (summary) summary.innerText = onlineCount + ' of ' + devicesData.length + ' online · ' + totalPorts + ' ports forwarded';
  const badge = document.getElementById('sidebarOnlineBadge');
  if (badge) badge.innerText = onlineCount + '/' + devicesData.length;
  sandRefreshIcons();
}

function toggleDeviceState(id) {
  const dev = devicesData.find(d => d.id === id);
  if (!dev) return;
  dev.online = !dev.online;
  dev.lastSeen = dev.online ? 'Online · Just now' : 'Offline · Just now';
  dev.ports = dev.online ? 1 : 0;
  renderDevices();
  showToast('Node #' + (id + 1) + ' is now ' + (dev.online ? 'Online' : 'Offline'), dev.online ? activePaletteKey : 'magenta');
}

function pingAllDevices() {
  devicesData.forEach((d, idx) => {
    if (idx < 3) {
      d.online = true;
      d.lastSeen = 'Online · Ping 14ms';
      d.ports = idx === 0 ? 2 : 1;
    }
  });
  renderDevices();
  showToast('Pinged all nodes — 3 active responses');
}

window.addEventListener('sand:themechange', renderDevices);
renderDevices();
