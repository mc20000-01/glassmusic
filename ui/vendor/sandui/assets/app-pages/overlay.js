/* Shared overlay behavior: focus trap, focus restore, Escape handling and
   background inertness. Used by the drawer, command palette and modals so all
   dialogs behave the same way. */
import { useEffect, useRef } from 'https://esm.sh/preact@10.26.4/hooks';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function useDialogFocus(open, ref, onClose) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const overlay = ref.current;
    if (!overlay) return undefined;

    const restoreTo = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const inerted = [];
    const parent = overlay.parentElement;
    if (parent) {
      Array.prototype.forEach.call(parent.children, child => {
        if (child === overlay || child.id === 'toastContainer') return;
        const hadInert = child.inert;
        const hadHidden = child.getAttribute('aria-hidden');
        try { child.inert = true; } catch (err) { /* Older browsers ignore inert. */ }
        child.setAttribute('aria-hidden', 'true');
        inerted.push({ child, hadInert, hadHidden });
      });
    }

    const focusTimer = window.setTimeout(() => {
      const items = Array.prototype.slice.call(overlay.querySelectorAll(FOCUSABLE));
      const target = items.find(item => !item.hasAttribute('disabled')) || overlay;
      if (typeof target.focus === 'function') target.focus();
    }, 0);

    const onKey = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (closeRef.current) closeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = Array.prototype.slice.call(overlay.querySelectorAll(FOCUSABLE))
        .filter(item => !item.hasAttribute('disabled'));
      if (!items.length) {
        event.preventDefault();
        overlay.focus && overlay.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || !overlay.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !overlay.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKey);
      inerted.forEach(({ child, hadInert, hadHidden }) => {
        try { child.inert = hadInert; } catch (err) { /* Ignore unsupported inert. */ }
        if (hadHidden === null || hadHidden === undefined) child.removeAttribute('aria-hidden');
        else child.setAttribute('aria-hidden', hadHidden);
      });
      document.body.style.overflow = previousOverflow;
      if (restoreTo && typeof restoreTo.focus === 'function' && document.contains(restoreTo)) restoreTo.focus();
    };
  }, [open, ref]);
}
