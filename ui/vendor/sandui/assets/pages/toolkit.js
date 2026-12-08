/* Interactions for the raw toolkit.html page. */
(function () {
  'use strict';

  function copy(value, label) {
    if (window.safeCopy) window.safeCopy(value);
    if (window.showToast) window.showToast('Copied ' + label, 'mint');
  }

  function bindCopyButtons(root) {
    var buttons = (root || document).querySelectorAll('[data-copy]');
    buttons.forEach(function (button) {
      if (button.dataset.copyBound === 'true') return;
      button.dataset.copyBound = 'true';
      button.addEventListener('click', function () {
        copy(button.getAttribute('data-copy') || '', 'command');
      });
    });
  }

  function renderTokens(css) {
    var mount = document.getElementById('tokenList');
    if (!mount) return;
    var root = css.match(/:root\s*\{([\s\S]*?)\}/);
    var source = root ? root[1] : css;
    var pattern = /--([a-z0-9-]+)\s*:\s*([^;]+);/g;
    var tokens = [];
    var match;
    while ((match = pattern.exec(source))) {
      tokens.push({ name: '--' + match[1], value: match[2].trim() });
    }

    mount.innerHTML = '';
    if (!tokens.length) {
      mount.textContent = 'No CSS variables found.';
      return;
    }

    tokens.forEach(function (token) {
      var row = document.createElement('div');
      row.className = 'p-3 rounded-xl bg-black border border-sand-border flex items-center justify-between gap-3';

      var info = document.createElement('div');
      info.className = 'min-w-0';
      var name = document.createElement('div');
      name.className = 'text-[11px] font-mono text-white truncate';
      name.textContent = token.name;
      var value = document.createElement('div');
      value.className = 'text-[10.5px] font-mono text-sand-muted truncate';
      value.textContent = token.value;
      info.appendChild(name);
      info.appendChild(value);

      var actions = document.createElement('div');
      actions.className = 'flex items-center gap-2 flex-shrink-0';
      var swatch = document.createElement('span');
      swatch.className = 'w-5 h-5 rounded-md border border-sand-border';
      swatch.style.background = token.value;
      var button = document.createElement('button');
      button.className = 'sand-btn sand-btn-sm';
      button.setAttribute('data-copy', token.name + ': ' + token.value + ';');
      button.textContent = 'Copy';
      actions.appendChild(swatch);
      actions.appendChild(button);

      row.appendChild(info);
      row.appendChild(actions);
      mount.appendChild(row);
    });

    var all = document.getElementById('copyAllTokens');
    if (all) {
      all.setAttribute('data-copy', tokens.map(function (token) { return token.name + ': ' + token.value + ';'; }).join('\n'));
      all.textContent = 'Copy all ' + tokens.length;
    }
    bindCopyButtons(mount);
    if (all) bindCopyButtons(all);
    if (window.sandRefreshIcons) window.sandRefreshIcons();
  }

  document.addEventListener('DOMContentLoaded', function () {
    bindCopyButtons(document);
    fetch('/assets/styles.css')
      .then(function (response) { return response.text(); })
      .then(renderTokens)
      .catch(function () {
        var mount = document.getElementById('tokenList');
        if (mount) mount.textContent = 'Could not load assets/styles.css.';
      });
  });
})();
