/* Component Library page interactions. */

function switchDemoTab(tabKey, btn) {
  document.querySelectorAll('.demo-tab-btn').forEach(b => {
    b.className = 'demo-tab-btn py-1.5 px-2 rounded-lg font-medium text-sand-secondary hover:text-white transition cursor-pointer';
  });
  btn.className = 'demo-tab-btn py-1.5 px-2 rounded-lg font-medium bg-sand-pill text-white transition cursor-pointer';

  const panel = document.getElementById('demoTabPanel');
  if (!panel) return;
  if (tabKey === 'overview') {
    panel.innerHTML = '<div class="text-white font-sans font-medium">Cluster Latency: 11.4ms</div><div>p99 jitter: 1.2ms &bull; packet loss: 0.00%</div>';
  } else if (tabKey === 'logs') {
    panel.innerHTML = '<div class="text-white font-sans font-medium">[14:40:02] Mesh sync complete</div><div>6 nodes verified &bull; 0 warnings</div>';
  } else {
    panel.innerHTML = '<div class="text-white font-sans font-medium">Runtime Profile</div><div>SAND_UI_RADIUS=12px &bull; LUCIDE_STROKE=1.75</div>';
  }
  sandRefreshIcons();
}

let replicaCount = 3;
function stepReplica(delta) {
  replicaCount = Math.max(1, Math.min(16, replicaCount + delta));
  const out = document.getElementById('replicaCountVal');
  if (out) out.innerText = replicaCount;
}

let accordionOpen = true;
function toggleAccordion() {
  accordionOpen = !accordionOpen;
  const body = document.getElementById('accordionBody');
  const chev = document.getElementById('accordionChevron');
  if (body) body.classList.toggle('hidden', !accordionOpen);
  if (chev) chev.style.transform = accordionOpen ? 'rotate(0deg)' : 'rotate(-90deg)';
  sandRefreshIcons();
}

function copyComponentBlueprint() {
  const code = document.getElementById('componentBlueprintCode');
  if (!code) return;
  safeCopy(code.innerText);
  showToast('Copied sandUI component blueprint', 'petal');
}
