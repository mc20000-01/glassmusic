/* Interactions for the raw every-element.html index. */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('[data-toast]').forEach(function (button) {
      button.addEventListener('click', function () {
        if (window.showToast) window.showToast(button.getAttribute('data-toast'), 'mint');
      });
    });

    document.querySelectorAll('[data-element-switch]').forEach(function (control) {
      control.addEventListener('click', function () {
        var on = control.classList.toggle('on');
        control.setAttribute('aria-checked', on ? 'true' : 'false');
      });
    });

    var tabText = document.getElementById('everythingTabText');
    document.querySelectorAll('[data-element-tab]').forEach(function (button) {
      button.addEventListener('click', function () {
        document.querySelectorAll('[data-element-tab]').forEach(function (other) {
          other.classList.toggle('active', other === button);
        });
        if (tabText) tabText.textContent = button.getAttribute('data-element-tab');
      });
    });

    if (window.sandRefreshIcons) window.sandRefreshIcons();
  });
})();
