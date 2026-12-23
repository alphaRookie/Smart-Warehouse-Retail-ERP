import { useEffect, useId, useRef } from 'react';

// Render this conditionally ({cond && <Modal ...>}) — mount opens it, unmount cleans up
export default function Modal({
  onClose,
  title,
  maxWidth = 'max-w-lg',
  closeOnBackdrop = false, // safe default: outside clicks won't wipe half-typed forms
  closeOnEscape = true,    // false only for hard blockers (SessionWatcher)
  showCloseButton = true,  // false when user must pick an explicit action
  busy = false,            // true while save/delete API call runs — blocks all closing
  children,
}) {
  const titleId = useId();
  const panelRef = useRef(null);
  const triggerRef = useRef(null);

  // Keep latest props in a ref so listeners stay attached once without stale closures
  const stateRef = useRef({ onClose, closeOnEscape, busy });
  useEffect(() => {
    stateRef.current = { onClose, closeOnEscape, busy };
  }, [onClose, closeOnEscape, busy]);

  useEffect(() => {
    // Remember what opened the modal so focus returns there on unmount
    triggerRef.current = document.activeElement;

    // Lock background scroll while modal is mounted
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Check data-autofocus first — a combined selector would pick the top-right ✕ button by DOM order
    const initialFocus =
      panelRef.current?.querySelector('[data-autofocus]') ||
      panelRef.current?.querySelector(
        'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])'
      );
    (initialFocus || panelRef.current)?.focus();

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        // Let an open AutoClose dropdown inside this modal consume the first Escape
        if (panelRef.current?.querySelector('[data-autoclose-open="true"]')) return;

        const { closeOnEscape: allowEsc, busy: isBusy, onClose: closeFn } = stateRef.current;
        if (allowEsc && !isBusy) {
          e.preventDefault();
          closeFn?.();
        }
        return;
      }

      // Trap Tab inside the modal so focus can't wander behind the backdrop
      if (e.key === 'Tab' && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      triggerRef.current?.focus?.();
    };
  }, []);

  // Use pointerdown so dragging text out of an input doesn't close the modal on release
  const handleBackdropPointerDown = (e) => {
    if (e.target !== e.currentTarget) return;
    if (closeOnBackdrop && !busy) onClose?.();
  };

  return (
    <div
      onPointerDown={handleBackdropPointerDown}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--inverse-ground)]/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto erp-panel !border-[var(--inverse-ground)] !rounded-[16px] shadow-xl p-6 focus:outline-none`}
      >
        {(title || showCloseButton) && (
          <div className="flex justify-between items-center pb-1 mb-2 border-b border-[var(--hairline)]">
            {title && (
              <h2 id={titleId} className="text-lg font-bold text-[var(--text-primary)]">
                {title}
              </h2>
            )}
            {showCloseButton && (
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                aria-label="Close dialog"
                className="ml-auto text-[var(--text-muted)] hover:text-[var(--text-primary)] font-bold px-1.5 py-0.5 rounded-lg hover:bg-[var(--surface)] disabled:opacity-40 cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
