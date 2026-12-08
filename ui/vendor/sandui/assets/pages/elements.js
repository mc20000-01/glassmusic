/* Interactions for the raw elements.html page. */
(function () {
  'use strict';

  var TAB_TEXT = {
    Details: 'Element metadata, class names and token usage.',
    Activity: 'Recent changes to this element group.',
    Settings: 'Options for density, radius and accent.'
  };

  function toast(message, accent) {
    if (window.showToast) window.showToast(message, accent || 'mint');
  }

  function refresh() {
    if (window.sandRefreshIcons) window.sandRefreshIcons();
  }

  function buildChip(label, accent) {
    var chip = document.createElement('span');
    chip.className = 'sand-chip' + (accent ? ' sand-chip-accent' : '');

    var icon = document.createElement('i');
    icon.setAttribute('data-lucide', 'hash');
    icon.className = 'w-3 h-3';
    chip.appendChild(icon);
    chip.appendChild(document.createTextNode(label));

    var remove = document.createElement('button');
    remove.className = 'sand-chip-remove';
    remove.setAttribute('data-chip-remove', label);
    remove.setAttribute('title', 'Remove ' + label);
    remove.textContent = 'x';
    remove.addEventListener('click', function () {
      chip.remove();
      toast('Removed ' + label, 'sky');
      refresh();
    });
    chip.appendChild(remove);
    return chip;
  }

  function bindToastButtons(root) {
    (root || document).querySelectorAll('[data-toast]').forEach(function (button) {
      if (button.dataset.toastBound === 'true') return;
      button.dataset.toastBound = 'true';
      button.addEventListener('click', function () {
        toast(button.getAttribute('data-toast'));
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    bindToastButtons(document);
    refresh();

    document.querySelectorAll('[data-toast]').forEach(function (button) {
      button.addEventListener('click', function () {
        var popover = document.getElementById('elementPopover');
        if (popover && popover.contains(button)) popover.classList.add('hidden');
      });
    });

    document.querySelectorAll('[data-chip-remove]').forEach(function (button) {
      button.addEventListener('click', function () {
        var chip = button.closest('.sand-chip');
        if (chip) chip.remove();
        toast('Removed ' + button.getAttribute('data-chip-remove'), 'sky');
        refresh();
      });
    });

    var addChip = document.getElementById('addChip');
    var chipInput = document.getElementById('chipInput');
    var chipList = document.getElementById('chipList');
    if (addChip && chipInput && chipList) {
      addChip.addEventListener('click', function () {
        var value = chipInput.value.trim();
        if (!value) { toast('Enter a chip label first', 'magenta'); return; }
        var existing = Array.prototype.some.call(chipList.querySelectorAll('[data-chip-remove]'), function (item) {
          return item.getAttribute('data-chip-remove').toLowerCase() === value.toLowerCase();
        });
        if (existing) { toast('That chip already exists', 'butter'); return; }
        chipList.appendChild(buildChip(value, false));
        chipInput.value = '';
        toast('Chip added', 'mint');
        refresh();
      });
      chipInput.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') { event.preventDefault(); addChip.click(); }
      });
    }

    var range = document.getElementById('elementRange');
    var rangeValue = document.getElementById('rangeValue');
    if (range && rangeValue) {
      range.addEventListener('input', function () { rangeValue.textContent = range.value; });
    }

    var tabPanel = document.getElementById('elementTabPanel');
    document.querySelectorAll('[data-element-tab]').forEach(function (button) {
      button.addEventListener('click', function () {
        var key = button.getAttribute('data-element-tab');
        document.querySelectorAll('[data-element-tab]').forEach(function (other) {
          other.classList.toggle('active', other === button);
        });
        if (tabPanel) tabPanel.textContent = TAB_TEXT[key] || '';
        toast('Viewing ' + key, 'sky');
      });
    });

    var alertList = document.getElementById('alertList');
    var alertSnapshot = alertList ? alertList.innerHTML : '';
    if (alertList) {
      alertList.querySelectorAll('[data-alert-dismiss]').forEach(function (button) {
        button.addEventListener('click', function () {
          var alert = button.closest('.sand-alert');
          if (alert) alert.remove();
          toast('Alert dismissed', 'sky');
        });
      });
    }

    var restoreAlerts = document.getElementById('restoreAlerts');
    if (restoreAlerts && alertList) {
      restoreAlerts.addEventListener('click', function () {
        alertList.innerHTML = alertSnapshot;
        alertList.querySelectorAll('[data-alert-dismiss]').forEach(function (button) {
          button.addEventListener('click', function () {
            var alert = button.closest('.sand-alert');
            if (alert) alert.remove();
            toast('Alert dismissed', 'sky');
          });
        });
        toast('Alerts restored', 'mint');
        refresh();
      });
    }

    var skeleton = document.getElementById('skeletonBox');
    var toggleSkeleton = document.getElementById('toggleSkeleton');
    if (skeleton && toggleSkeleton) {
      toggleSkeleton.addEventListener('click', function () {
        var showing = skeleton.classList.toggle('hidden') === false;
        toggleSkeleton.textContent = showing ? 'Hide skeleton' : 'Show skeleton';
      });
    }

    var popover = document.getElementById('elementPopover');
    var togglePopover = document.getElementById('togglePopover');
    if (popover && togglePopover) {
      togglePopover.addEventListener('click', function () { popover.classList.toggle('hidden'); });
      document.addEventListener('click', function (event) {
        if (!popover.contains(event.target) && event.target !== togglePopover) popover.classList.add('hidden');
      });
    }

    var modal = document.getElementById('elementModal');
    var openDialog = document.getElementById('openDialog');
    var closeDialog = document.getElementById('closeDialog');
    var confirmDialog = document.getElementById('confirmDialog');
    function setModal(open) {
      if (!modal) return;
      modal.classList.toggle('hidden', !open);
      refresh();
    }
    if (openDialog) openDialog.addEventListener('click', function () { setModal(true); });
    if (closeDialog) closeDialog.addEventListener('click', function () { setModal(false); });
    if (confirmDialog) confirmDialog.addEventListener('click', function () { setModal(false); toast('Dialog confirmed', 'mint'); });
    document.querySelectorAll('[data-close-dialog]').forEach(function (button) {
      button.addEventListener('click', function () { setModal(false); });
    });
    if (modal) {
      modal.addEventListener('click', function (event) { if (event.target === modal) setModal(false); });
    }
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') setModal(false);
    });
  });
})();
