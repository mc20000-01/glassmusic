/* ==========================================================================
   User Ideas page
   Per-IP submission limit: 5 ideas, 400 characters each.
   All requests go to the absolute /api/ideas path so this page also works
   from /demo/ideas and /files/ideas.html.
   ========================================================================== */

const IDEA_API = '/api/ideas';
let ideaState = { limit: 5, maxChars: 400, remaining: 5, unlimited: false, ideas: [], totalSubmissions: 0 };

function ideaApi(method, body) {
  const options = { method: method, headers: { Accept: 'application/json' } };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  return fetch(IDEA_API, options).then(response => {
    return response.json().then(data => ({ ok: response.ok, data: data }));
  });
}

function formatIdeaDate(value) {
  const date = new Date(value);
  if (isNaN(date.getTime())) return 'Just now';
  return date.toLocaleString();
}

function updateIdeaCount() {
  const input = document.getElementById('ideaText');
  const counter = document.getElementById('ideaCharCount');
  if (!input || !counter) return;
  const length = input.value.length;
  if (ideaState.unlimited) {
    counter.textContent = length + ' characters (unlimited)';
    counter.className = 'text-[11px] font-mono text-sand-muted';
  } else {
    counter.textContent = length + ' / ' + ideaState.maxChars + ' characters';
    counter.className = length > ideaState.maxChars
      ? 'text-[11px] font-mono text-[#c22887]'
      : 'text-[11px] font-mono text-sand-muted';
  }
  const submit = document.getElementById('ideaSubmitBtn');
  if (submit) submit.disabled = length === 0 || (!ideaState.unlimited && ideaState.remaining <= 0);
}

function renderIdeas(data) {
  ideaState = data;

  const used = document.getElementById('ideaUsed');
  const remaining = document.getElementById('ideaRemaining');
  const total = document.getElementById('ideaTotal');
  if (used) used.textContent = String(data.ideas.length);
  if (remaining) remaining.textContent = data.unlimited ? 'Unlimited' : String(data.remaining);
  if (total) total.textContent = String(data.totalSubmissions);

  const meter = document.getElementById('ideaMeter');
  if (meter) {
    const pct = data.unlimited ? 100 : (data.limit ? Math.min(100, (data.ideas.length / data.limit) * 100) : 0);
    meter.style.width = pct + '%';
  }

  const status = document.getElementById('ideaStatus');
  if (status) {
    if (data.unlimited) {
      status.textContent = 'Admin session active. You have unlimited ideas and unlimited characters.';
    } else {
      status.textContent = data.remaining === 0
        ? 'Limit reached. Remove an idea to make room for another.'
        : 'You can still submit ' + data.remaining + ' idea' + (data.remaining === 1 ? '' : 's') + ' from this IP address.';
    }
    if (data.isAdminIp) {
      status.textContent += ' This IP is admin. Open the Admin page and sign in with the server-configured credentials to see all ideas.';
    } else if (!data.adminClaimed) {
      status.textContent += ' The next IP to submit an idea becomes admin.';
    }
  }

  const list = document.getElementById('ideaList');
  if (!list) return;
  list.textContent = '';

  if (!data.ideas.length) {
    const empty = document.createElement('div');
    empty.className = 'py-8 text-center text-xs text-sand-muted';
    empty.textContent = 'No ideas from this IP address yet. Submit the first one above.';
    list.appendChild(empty);
  }

  data.ideas.forEach((idea, index) => {
    const row = document.createElement('div');
    row.className = 'p-4 rounded-xl bg-black border border-sand-border flex items-start justify-between gap-3';

    const body = document.createElement('div');
    body.className = 'min-w-0 space-y-1';

    const title = document.createElement('div');
    title.className = 'text-xs font-semibold text-white';
    title.textContent = 'Idea ' + (index + 1);

    const text = document.createElement('p');
    text.className = 'text-[13px] text-sand-secondary leading-relaxed whitespace-pre-wrap break-words';
    text.textContent = idea.text;

    const meta = document.createElement('div');
    meta.className = 'text-[10.5px] font-mono text-sand-muted';
    meta.textContent = idea.chars + ' chars / ' + formatIdeaDate(idea.createdAt);

    body.appendChild(title);
    body.appendChild(text);
    body.appendChild(meta);

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'px-2.5 py-1.5 rounded-lg bg-sand-surface border border-sand-border text-[11px] font-semibold text-sand-secondary hover:text-white hover:border-sand-borderHover transition cursor-pointer flex-shrink-0';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove idea ' + (index + 1));
    remove.onclick = () => deleteIdea(idea.id);

    row.appendChild(body);
    row.appendChild(remove);
    list.appendChild(row);
  });

  const input = document.getElementById('ideaText');
  if (input && !data.unlimited && data.remaining === 0) input.disabled = true;
  else if (input) input.disabled = false;
  updateIdeaCount();
}

function loadIdeas() {
  return ideaApi('GET').then(result => {
    if (result.ok && result.data.ok) renderIdeas(result.data);
    else showToast(result.data.error || 'Could not load ideas', 'magenta');
  }).catch(() => {
    showToast('Could not reach the ideas API', 'magenta');
  });
}

function submitIdea() {
  const input = document.getElementById('ideaText');
  if (!input) return;
  const text = input.value.trim();

  if (!text) {
    showToast('Write an idea before submitting', 'magenta');
    return;
  }
  if (!ideaState.unlimited && text.length > ideaState.maxChars) {
    showToast('Keep the idea to 400 characters or fewer', 'magenta');
    return;
  }
  if (!ideaState.unlimited && ideaState.remaining <= 0) {
    showToast('You already have 5 ideas from this IP address', 'magenta');
    return;
  }

  const button = document.getElementById('ideaSubmitBtn');
  if (button) button.disabled = true;

  return ideaApi('POST', { text: text }).then(result => {
    if (!result.ok || !result.data.ok) {
      showToast(result.data.error || 'Could not save the idea', 'magenta');
      return;
    }
    input.value = '';
    renderIdeas(result.data);
    showToast('Idea saved. ' + result.data.remaining + ' slot(s) remaining.', 'mint');
  }).catch(() => {
    showToast('Could not reach the ideas API', 'magenta');
  }).then(() => {
    updateIdeaCount();
  });
}

function deleteIdea(id) {
  return ideaApi('DELETE?id=' + encodeURIComponent(id)).then(result => {
    if (!result.ok || !result.data.ok) {
      showToast(result.data.error || 'Could not remove the idea', 'magenta');
      return;
    }
    renderIdeas(result.data);
    showToast('Idea removed. ' + result.data.remaining + ' slot(s) remaining.', 'sky');
  }).catch(() => {
    showToast('Could not reach the ideas API', 'magenta');
  });
}

function clearIdeaInput() {
  const input = document.getElementById('ideaText');
  if (!input) return;
  input.value = '';
  updateIdeaCount();
  input.focus();
}

window.submitIdea = submitIdea;
window.deleteIdea = deleteIdea;
window.clearIdeaInput = clearIdeaInput;
window.updateIdeaCount = updateIdeaCount;

document.addEventListener('DOMContentLoaded', () => {
  const input = document.getElementById('ideaText');
  if (input) {
    if (ideaState.unlimited) input.removeAttribute('maxlength');
    else input.maxLength = ideaState.maxChars;
    input.addEventListener('input', updateIdeaCount);
  }
  loadIdeas();
});
