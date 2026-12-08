/* User ideas and admin review pages for the Preact SPA. */
import { useState, useEffect } from 'https://esm.sh/preact@10.26.4/hooks';
import { html, Icon, Card, Button, StatusBadge, Link, PageHead, EmptyState, useIcons } from './shared.js';

async function api(method, url, body) {
  const options = { method, credentials: 'same-origin', headers: { Accept: 'application/json' } };
  if (method !== 'GET' && method !== 'HEAD') options.headers['Content-Type'] = 'application/json';
  if (body !== undefined) {
    options.body = JSON.stringify(body);
  }
  const response = await fetch(url, options);
  const data = await response.json();
  return { ok: response.ok, data };
}

function StatusLegend() {
  return html`
    <div class="flex flex-wrap items-center gap-2 text-[11px] text-sand-muted">
      <span class="mr-1">Status flow:</span><${StatusBadge} status="submitted" /><span>&rarr;</span><${StatusBadge} status="demo" /><span>&rarr;</span><${StatusBadge} status="implemented" />
    </div>
  `;
}

export function IdeasPage() {
  const [ideas, setIdeas] = useState([]);
  const [text, setText] = useState('');
  const [remaining, setRemaining] = useState(5);
  const [unlimited, setUnlimited] = useState(false);
  const [total, setTotal] = useState(0);
  const [message, setMessage] = useState('Loading ideas...');
  const [busy, setBusy] = useState(false);

  const load = () => api('GET', '/api/ideas').then(result => {
    if (!result.ok || !result.data.ok) {
      setMessage(result.data.error || 'Could not load ideas');
      return;
    }
    setIdeas(result.data.ideas || []);
    setRemaining(result.data.remaining === null ? 0 : result.data.remaining);
    setUnlimited(Boolean(result.data.unlimited));
    setTotal(result.data.totalSubmissions || 0);
    setMessage(result.data.unlimited
      ? 'Admin session active. Unlimited ideas and characters.'
      : 'You can still submit ' + result.data.remaining + ' idea' + (result.data.remaining === 1 ? '' : 's') + ' from this IP.');
  }).catch(() => setMessage('Could not reach the ideas API'));

  useEffect(() => { load(); }, []);
  useIcons([ideas.length, unlimited]);

  const submit = () => {
    const value = text.trim();
    if (!value) {
      if (window.showToast) window.showToast('Write an idea before submitting', 'magenta');
      return;
    }
    setBusy(true);
    api('POST', '/api/ideas', { text: value }).then(result => {
      if (!result.ok || !result.data.ok) {
        if (window.showToast) window.showToast(result.data.error || 'Could not save idea', 'magenta');
        return;
      }
      setText('');
      load();
      if (window.showToast) window.showToast('Idea saved as submitted', 'mint');
    }).catch(() => {
      if (window.showToast) window.showToast('Could not reach the ideas API', 'magenta');
    }).then(() => setBusy(false));
  };

  const remove = idea => {
    api('DELETE', '/api/ideas?id=' + encodeURIComponent(idea.id)).then(result => {
      if (!result.ok || !result.data.ok) {
        if (window.showToast) window.showToast(result.data.error || 'Could not remove idea', 'magenta');
        return;
      }
      load();
      if (window.showToast) window.showToast('Idea removed', 'sky');
    }).catch(() => {
      if (window.showToast) window.showToast('Could not reach the ideas API', 'magenta');
    });
  };

  return html`
    <div class="spa-page space-y-10">
      <${PageHead} eyebrow="Community" title="User Ideas" description="Submit up to five ideas per IP with 400 characters each. Signed-in admins have unlimited ideas and characters." icon="lightbulb" />

      <${Card} class="space-y-3 border border-sand-border">
        <div class="flex items-start gap-3">
          <div class="sand-icon-box mint w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"><${Icon} name="sparkles" class="w-4 h-4" /></div>
          <div>
            <div class="text-sm font-bold text-white">Most ideas get a demo.</div>
            <p class="text-xs text-sand-secondary leading-relaxed">Every submitted idea starts at Submitted. A small demo is built first, then you approve it before anything is implemented everywhere. Watch the status change right here.</p>
          </div>
        </div>
        <${StatusLegend} />
      <//>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <${Card} class="space-y-2"><div class="text-[11px] text-sand-muted">Used by this IP</div><div class="text-2xl font-bold font-mono text-white">${ideas.length}</div><//>
        <${Card} class="space-y-2"><div class="text-[11px] text-sand-muted">Slots remaining</div><div class="text-2xl font-bold font-mono text-white">${unlimited ? 'Unlimited' : remaining}</div><//>
        <${Card} class="space-y-2"><div class="text-[11px] text-sand-muted">Ideas from all IPs</div><div class="text-2xl font-bold font-mono text-white">${total}</div><//>
      </div>

      <${Card} class="space-y-4 filterable-item">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div><h2 class="text-base font-bold text-white">Submit an idea</h2><p class="text-xs text-sand-secondary">${message}</p></div>
          <span class="text-[10px] font-mono px-2.5 py-1 rounded-full bg-sand-pill border border-sand-border text-sand-secondary">POST /api/ideas</span>
        </div>
        <textarea value=${text} onInput=${event => setText(event.currentTarget.value)} rows="5" maxLength=${unlimited ? undefined : 400} placeholder="Describe an idea for sandUI..." class="w-full bg-black border border-sand-border rounded-xl px-3.5 py-3 text-sm text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover transition resize-y"></textarea>
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span class="text-[11px] font-mono text-sand-muted">${text.length} ${unlimited ? 'characters (unlimited)' : '/ 400 characters'}</span>
          <div class="flex gap-2">
            <${Button} onClick=${() => setText('')}>Clear</${Button}>
            <${Button} accent=${true} onClick=${submit} disabled=${busy || !text.trim()}>${busy ? 'Saving...' : 'Submit idea'}</${Button}>
          </div>
        </div>
      <//>

      <${Card} class="space-y-4">
        <div class="flex items-center justify-between"><div><h2 class="text-base font-bold text-white">Ideas from this IP</h2><p class="text-xs text-sand-secondary">Newest submissions appear last.</p></div><${Link} to="/demo/admin" class="text-xs theme-text-primary hover:underline">Admin view &rarr;</${Link}></div>
        ${ideas.length === 0 ? html`<${EmptyState} title="No ideas yet" description="Submit the first one above." />` : html`
          <div class="space-y-2">
            ${ideas.map((idea, index) => html`
              <div key=${idea.id} class="p-4 rounded-xl bg-black border border-sand-border space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2"><span class="text-xs font-semibold text-white">Idea ${index + 1}</span><${StatusBadge} status=${idea.status} /></div>
                <p class="text-[13px] text-sand-secondary leading-relaxed whitespace-pre-wrap break-words">${idea.text}</p>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-[10.5px] font-mono text-sand-muted">${idea.chars} chars / ${new Date(idea.createdAt).toLocaleString()}</span>
                  <button onClick=${() => remove(idea)} class="text-[11px] text-sand-secondary hover:text-white cursor-pointer">Remove</button>
                </div>
              </div>
            `)}
          </div>
        `}
      <//>

      <${Card} class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div><div class="text-sm font-bold text-white">Keep exploring</div><p class="text-xs text-sand-secondary">These ideas feed the next demos.</p></div>
        <div class="flex flex-wrap gap-3 text-xs"><${Link} to="/demo/more-demos">More demos &rarr;</${Link}><${Link} to="/demo/examples" class="text-sand-secondary hover:text-white">Examples &rarr;</${Link}><${Link} to="/demo/components" class="text-sand-secondary hover:text-white">Components &rarr;</${Link}></div>
      <//>
    </div>
  `;
}

export function AdminPage() {
  const [status, setStatus] = useState({ adminClaimed: false, isAdminIp: false, currentIp: '', authenticated: false });
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [ideas, setIdeas] = useState([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({});
  const [bans, setBans] = useState([]);
  const [banIpValue, setBanIpValue] = useState('');
  const [banReason, setBanReason] = useState('');

  const loadBans = () => api('GET', '/api/admin/bans').then(result => {
    if (result.ok && result.data.ok) setBans(result.data.bans || []);
    else if (window.showToast) window.showToast(result.data.error || 'Could not load bans', 'magenta');
  }).catch(() => {
    if (window.showToast) window.showToast('Could not reach the admin API', 'magenta');
  });

  const loadStatus = () => api('GET', '/api/admin/status').then(result => {
    if (result.ok && result.data.ok) {
      setStatus(result.data);
      if (result.data.authenticated) { loadIdeas(); loadBans(); }
      else { setIdeas([]); setTotal(0); setCounts({}); setBans([]); }
    }
  }).catch(() => {
    if (window.showToast) window.showToast('Could not reach the admin API', 'magenta');
  });

  const loadIdeas = () => api('GET', '/api/admin/ideas').then(result => {
    if (result.ok && result.data.ok) {
      setIdeas(result.data.ideas || []);
      setTotal(result.data.totalSubmissions || 0);
      setCounts(result.data.countsByIp || {});
    } else if (window.showToast) {
      window.showToast(result.data.error || 'Could not load all ideas', 'magenta');
    }
  }).catch(() => {
    if (window.showToast) window.showToast('Could not reach the admin API', 'magenta');
  });

  useEffect(() => { loadStatus(); }, []);
  useIcons([status.authenticated, ideas.length, bans.length]);

  const login = event => {
    event.preventDefault();
    api('POST', '/api/admin/login', { username, password }).then(result => {
      if (!result.ok || !result.data.ok) {
        if (window.showToast) window.showToast(result.data.error || 'Admin login failed', 'magenta');
        return;
      }
      setPassword('');
      if (window.showToast) window.showToast('Admin session started', 'mint');
      loadStatus();
    }).catch(() => {
      if (window.showToast) window.showToast('Could not reach the admin API', 'magenta');
    });
  };

  const logout = () => api('POST', '/api/admin/logout').then(() => {
    setIdeas([]); setTotal(0); setCounts({}); setBans([]);
    loadStatus();
    if (window.showToast) window.showToast('Admin session ended', 'sky');
  }).catch(() => {
    if (window.showToast) window.showToast('Could not reach the admin API', 'magenta');
  });

  const changeStatus = (idea, nextStatus) => {
    api('PATCH', '/api/ideas?id=' + encodeURIComponent(idea.id) + '&ip=' + encodeURIComponent(idea.ip), { status: nextStatus }).then(result => {
      if (!result.ok || !result.data.ok) {
        if (window.showToast) window.showToast(result.data.error || 'Could not update status', 'magenta');
        return;
      }
      loadIdeas();
      if (window.showToast) window.showToast('Idea marked ' + nextStatus, 'mint');
    }).catch(() => {
      if (window.showToast) window.showToast('Could not reach the ideas API', 'magenta');
    });
  };

  const addBan = event => {
    event.preventDefault();
    const ip = banIpValue.trim();
    if (!ip) {
      if (window.showToast) window.showToast('Enter an IP address to ban', 'magenta');
      return;
    }
    api('POST', '/api/admin/bans', { ip, reason: banReason.trim() || 'Banned by admin' }).then(result => {
      if (!result.ok || !result.data.ok) {
        if (window.showToast) window.showToast(result.data.error || 'Could not ban IP', 'magenta');
        return;
      }
      setBanIpValue(''); setBanReason('');
      loadBans();
      if (window.showToast) window.showToast('IP address banned', 'mint');
    }).catch(() => {
      if (window.showToast) window.showToast('Could not reach the admin API', 'magenta');
    });
  };

  const removeBan = ip => {
    api('DELETE', '/api/admin/bans?ip=' + encodeURIComponent(ip)).then(result => {
      if (!result.ok || !result.data.ok) {
        if (window.showToast) window.showToast(result.data.error || 'Could not unban IP', 'magenta');
        return;
      }
      loadBans();
      if (window.showToast) window.showToast('IP address unbanned', 'sky');
    }).catch(() => {
      if (window.showToast) window.showToast('Could not reach the admin API', 'magenta');
    });
  };

  return html`
    <div class="spa-page space-y-10">
      <${PageHead} eyebrow="Administration" title="Admin Ideas" description="The first IP to submit an idea earned the admin claim. Sign in with the server-configured credentials to review ideas, set status and manage banned IP addresses." icon="shield-check" />

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <${Card} class="space-y-2"><div class="text-[11px] text-sand-muted">Admin claim</div><div class="text-sm font-bold font-mono text-white">${status.adminClaimed ? 'Claimed' : 'Not claimed yet'}</div><div class="text-[11px] text-sand-muted break-all">${status.isAdminIp ? 'This IP submitted the idea' : 'Claim belongs to another IP'}</div><//>
        <${Card} class="space-y-2"><div class="text-[11px] text-sand-muted">Current IP</div><div class="text-xs font-bold font-mono text-white break-all">${status.currentIp || 'unknown'}</div><//>
        <${Card} class="space-y-2"><div class="text-[11px] text-sand-muted">Session</div><div class="text-sm font-bold text-white">${status.authenticated ? 'Logged in as admin' : 'Not logged in'}</div><div class="text-[11px] text-sand-muted">Unlimited ideas and characters</div><//>
      </div>

      <${Card} class="space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div><h2 class="text-base font-bold text-white">Admin access</h2><p class="text-xs text-sand-secondary">${status.authenticated ? 'Session active. All ideas are visible.' : 'Login works from any IP once the claim exists.'}</p></div>
          ${status.authenticated ? html`<${Button} onClick=${logout}>Log out</${Button}>` : null}
        </div>
        ${status.authenticated ? null : html`
          <form onSubmit=${login} class="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
            <label class="block space-y-1.5"><span class="text-[11px] text-sand-muted">Username</span><input value=${username} onInput=${event => setUsername(event.currentTarget.value)} autocomplete="username" class="w-full bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sand-borderHover transition" /></label>
            <label class="block space-y-1.5"><span class="text-[11px] text-sand-muted">Password</span><input type="password" value=${password} onInput=${event => setPassword(event.currentTarget.value)} placeholder="Server-configured password" autocomplete="current-password" class="w-full bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover transition" /></label>
            <${Button} accent=${true} type="submit">Sign in</${Button}>
          </form>
        `}
      <//>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <${Card} class="space-y-2"><div class="text-[11px] text-sand-muted">All ideas</div><div class="text-2xl font-bold font-mono text-white">${total}</div><//>
        <${Card} class="space-y-2"><div class="text-[11px] text-sand-muted">IP addresses</div><div class="text-2xl font-bold font-mono text-white">${Object.keys(counts).length}</div><//>
        <${Card} class="space-y-2"><div class="text-[11px] text-sand-muted">Refresh</div><${Button} onClick=${status.authenticated ? loadIdeas : () => window.showToast && window.showToast('Log in as admin first', 'magenta')}>Refresh list</${Button}><//>
      </div>

      <${Card} class="space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2"><div><h2 class="text-base font-bold text-white">All submitted ideas</h2><p class="text-xs text-sand-secondary">Set each idea to Submitted, Demo made or Implemented.</p></div><${StatusLegend} /></div>
        ${!status.authenticated ? html`<${EmptyState} title="Admin login required" description="Sign in above to see ideas from every IP." />` : ideas.length === 0 ? html`<${EmptyState} title="No ideas yet" description="Nobody has submitted an idea." />` : html`
          <div class="space-y-2">
            ${ideas.map((idea, index) => html`
              <div key=${idea.id} class="p-4 rounded-xl bg-black border border-sand-border space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-white">Idea ${index + 1}</span>
                  <div class="flex flex-wrap items-center gap-2">
                    <${StatusBadge} status=${idea.status} />
                    <select value=${idea.status} onChange=${event => changeStatus(idea, event.currentTarget.value)} class="bg-sand-surface border border-sand-border rounded-lg px-2.5 py-1.5 text-[11px] text-white focus:outline-none focus:border-sand-borderHover cursor-pointer">
                      <option value="submitted">Submitted</option><option value="demo">Demo made</option><option value="implemented">Implemented</option>
                    </select>
                  </div>
                </div>
                <p class="text-[13px] text-sand-secondary leading-relaxed whitespace-pre-wrap break-words">${idea.text}</p>
                <div class="text-[10.5px] font-mono text-sand-muted break-all">${idea.ip} / ${idea.chars} chars / ${new Date(idea.createdAt).toLocaleString()}</div>
              </div>
            `)}
          </div>
        `}
      <//>

      <${Card} class="space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-bold text-white">Banned IP addresses</h2>
            <p class="text-xs text-sand-secondary">Banned IPs get a 403 for every route, including pages, assets and APIs. Repeated-word spam is banned automatically.</p>
          </div>
          <span class="text-[10px] font-mono px-2.5 py-1 rounded-full bg-sand-pill border border-sand-border text-sand-secondary">${bans.length} banned</span>
        </div>

        ${status.authenticated ? html`
          <form onSubmit=${addBan} class="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
            <label class="block space-y-1.5"><span class="text-[11px] text-sand-muted">IP address</span><input value=${banIpValue} onInput=${event => setBanIpValue(event.currentTarget.value)} placeholder="192.0.2.10" class="w-full bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover transition" /></label>
            <label class="block space-y-1.5"><span class="text-[11px] text-sand-muted">Reason</span><input value=${banReason} onInput=${event => setBanReason(event.currentTarget.value)} placeholder="Spam submissions" class="w-full bg-black border border-sand-border rounded-xl px-3 py-2.5 text-sm text-white placeholder-sand-muted focus:outline-none focus:border-sand-borderHover transition" /></label>
            <${Button} accent=${true} type="submit">Ban IP</${Button}>
          </form>
        ` : html`<${EmptyState} title="Admin login required" description="Sign in above to manage banned IP addresses." />`}

        ${bans.length === 0 ? null : html`
          <div class="space-y-2">
            ${bans.map(ban => html`
              <div key=${ban.ip} class="p-4 rounded-xl bg-black border border-sand-border space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-xs font-bold font-mono text-white break-all">${ban.ip}</span>
                  <div class="flex items-center gap-2">
                    <span class="px-2.5 py-1 rounded-full bg-sand-pill border border-sand-border text-[10px] font-mono text-sand-secondary">${ban.source}</span>
                    ${status.authenticated ? html`<button onClick=${() => removeBan(ban.ip)} class="text-[11px] text-sand-secondary hover:text-white cursor-pointer">Unban</button>` : null}
                  </div>
                </div>
                <p class="text-[12px] text-sand-secondary leading-relaxed break-words">${ban.reason}</p>
                <div class="text-[10.5px] font-mono text-sand-muted">${new Date(ban.createdAt).toLocaleString()}</div>
              </div>
            `)}
          </div>
        `}
      <//>

      <${Card} class="flex flex-wrap gap-4 text-xs">
        <${Link} to="/demo/ideas">User Ideas &rarr;</${Link}>
        <${Link} to="/demo/more-demos" class="text-sand-secondary hover:text-white">More Demos &rarr;</${Link}>
        <${Link} to="/demo/components" class="text-sand-secondary hover:text-white">Components &rarr;</${Link}>
        <${Link} to="/" class="text-sand-secondary hover:text-white">Overview &rarr;</${Link}>
      <//>
    </div>
  `;
}
