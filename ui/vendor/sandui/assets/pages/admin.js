/* ==========================================================================
   Admin idea review page
   The admin IP is claimed by the first IP that successfully submits an idea.
   Login uses server-configured credentials. All API calls use absolute /api paths so
   this page works from /, /demo/admin and /files/admin.html.
   ========================================================================== */

const ADMIN_API = '/api/admin';
let adminState = { adminClaimed: false, isAdminIp: false, canLogin: false, currentIp: '', authenticated: false };

function adminApi(method, rest, body) {
  const options = {
    method: method,
    credentials: 'same-origin',
    headers: { Accept: 'application/json' }
  };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  return fetch(ADMIN_API + rest, options).then(response => {
    return response.json().then(data => ({ ok: response.ok, data: data }));
  });
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = String(value);
}

function formatDate(value) {
  const date = new Date(value);
  if (isNaN(date.getTime())) return 'Unknown time';
  return date.toLocaleString();
}

function renderAdminStatus(data) {
  adminState = data;
  setText('adminCurrentIp', data.currentIp || 'unknown');
  setText('adminClaimed', data.adminClaimed ? 'Claimed' : 'Not claimed yet');
  setText('adminIpMatch', data.isAdminIp ? 'This IP submitted the idea' : 'Claim belongs to another IP');
  setText('adminSession', data.authenticated ? 'Logged in as ' + data.username : 'Not logged in');

  const hint = document.getElementById('adminHint');
  if (hint) {
    if (!data.adminClaimed) {
      hint.textContent = 'No admin IP yet. The next IP to submit an idea becomes admin.';
    } else if (!data.authenticated) {
      hint.textContent = 'The admin claim belongs to the first idea submitter. Sign in with the server-configured credentials from any IP to see all ideas.';
    } else {
      hint.textContent = 'Admin session active. All ideas from every IP are listed below.';
    }
  }

  const loginPanel = document.getElementById('adminLoginPanel');
  if (loginPanel) loginPanel.classList.toggle('hidden', data.authenticated);

  const logoutBtn = document.getElementById('adminLogoutBtn');
  if (logoutBtn) logoutBtn.classList.toggle('hidden', !data.authenticated);

  const emptyLogin = document.getElementById('adminLockedMessage');
  if (emptyLogin) emptyLogin.classList.toggle('hidden', data.authenticated);

  if (data.authenticated) loadAllIdeas();
  else clearAdminIdeas();
}

function refreshAdminStatus() {
  return adminApi('GET', '/status').then(result => {
    if (result.ok && result.data.ok) renderAdminStatus(result.data);
    else showToast(result.data.error || 'Could not load admin status', 'magenta');
  }).catch(() => {
    showToast('Could not reach the admin API', 'magenta');
  });
}

function adminLogin() {
  const username = document.getElementById('adminUsername');
  const password = document.getElementById('adminPassword');
  if (!username || !password) return;

  return adminApi('POST', '/login', {
    username: username.value.trim(),
    password: password.value
  }).then(result => {
    if (!result.ok || !result.data.ok) {
      showToast(result.data.error || 'Admin login failed', 'magenta');
      return;
    }
    password.value = '';
    showToast('Admin session started', 'mint');
    refreshAdminStatus();
  }).catch(() => {
    showToast('Could not reach the admin API', 'magenta');
  });
}

function adminLogout() {
  return adminApi('POST', '/logout').then(result => {
    if (!result.ok || !result.data.ok) {
      showToast(result.data.error || 'Could not end admin session', 'magenta');
      return;
    }
    clearAdminIdeas();
    showToast('Admin session ended', 'sky');
    refreshAdminStatus();
  }).catch(() => {
    showToast('Could not reach the admin API', 'magenta');
  });
}

function clearAdminIdeas() {
  setText('adminTotal', '0');
  setText('adminIpCount', '0');
  const list = document.getElementById('adminIdeaList');
  if (list) {
    list.textContent = '';
    const empty = document.createElement('div');
    empty.className = 'py-8 text-center text-xs text-sand-muted';
    empty.textContent = 'Log in as admin to see all ideas.';
    list.appendChild(empty);
  }
  const summary = document.getElementById('adminIpSummary');
  if (summary) summary.textContent = '';
}

function loadAllIdeas() {
  return adminApi('GET', '/ideas').then(result => {
    if (!result.ok || !result.data.ok) {
      showToast(result.data.error || 'Could not load all ideas', 'magenta');
      return;
    }
    renderAllIdeas(result.data);
  }).catch(() => {
    showToast('Could not reach the admin API', 'magenta');
  });
}

function renderAllIdeas(data) {
  setText('adminTotal', data.totalSubmissions);
  setText('adminIpCount', Object.keys(data.countsByIp || {}).length);

  const summary = document.getElementById('adminIpSummary');
  if (summary) {
    summary.textContent = '';
    Object.keys(data.countsByIp || {}).forEach(ip => {
      const row = document.createElement('div');
      row.className = 'flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-black border border-sand-border';
      const label = document.createElement('span');
      label.className = 'font-mono text-[11px] text-sand-secondary break-all';
      label.textContent = ip;
      const count = document.createElement('span');
      count.className = 'font-mono text-xs font-semibold text-white';
      count.textContent = String(data.countsByIp[ip]);
      row.appendChild(label);
      row.appendChild(count);
      summary.appendChild(row);
    });
  }

  const list = document.getElementById('adminIdeaList');
  if (!list) return;
  list.textContent = '';

  if (!data.ideas.length) {
    const empty = document.createElement('div');
    empty.className = 'py-8 text-center text-xs text-sand-muted';
    empty.textContent = 'No ideas have been submitted yet.';
    list.appendChild(empty);
    return;
  }

  data.ideas.forEach((idea, index) => {
    const row = document.createElement('div');
    row.className = 'p-4 rounded-xl bg-black border border-sand-border space-y-2';

    const top = document.createElement('div');
    top.className = 'flex flex-wrap items-center justify-between gap-2';

    const title = document.createElement('div');
    title.className = 'text-xs font-semibold text-white';
    title.textContent = 'Idea ' + (index + 1);

    const meta = document.createElement('div');
    meta.className = 'text-[10.5px] font-mono text-sand-muted break-all';
    meta.textContent = idea.ip + ' / ' + idea.chars + ' chars / ' + formatDate(idea.createdAt);

    const text = document.createElement('p');
    text.className = 'text-[13px] text-sand-secondary leading-relaxed whitespace-pre-wrap break-words';
    text.textContent = idea.text;

    top.appendChild(title);
    top.appendChild(meta);
    row.appendChild(top);
    row.appendChild(text);
    list.appendChild(row);
  });
}

function refreshAllIdeas() {
  if (!adminState.authenticated) {
    showToast('Log in as admin first', 'magenta');
    return;
  }
  loadAllIdeas();
  showToast('Idea list refreshed', 'sky');
}

window.adminLogin = adminLogin;
window.adminLogout = adminLogout;
window.refreshAdminStatus = refreshAdminStatus;
window.refreshAllIdeas = refreshAllIdeas;

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('adminLoginForm');
  if (form) {
    form.addEventListener('submit', event => {
      event.preventDefault();
      adminLogin();
    });
  }
  refreshAdminStatus();
});
