import { useEffect, useRef } from 'react';

// closes a floating container on outside click/tap or Escape, only while it is open
export function useAutoClose(open, onClose) {
  const ref = useRef(null);
  // keep latest onClose in a ref so inline arrows (() => setOpen(false)) don't re-bind listeners every render
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    // skip global listeners while closed so clicks across the app do zero wasted checks
    if (!open) return;

    const handlePointerDown = (e) => {
      // ignore clicks inside the wrapper (keeps checkboxes and the toggle button from closing/reopening)
      if (!ref.current || ref.current.contains(e.target)) return;
      onCloseRef.current?.();
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onCloseRef.current?.();
    };

    // pointerdown handles both desktop mouse clicks and mobile touch taps
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return ref;
}

// drop-in wrapper so pages don't have to wire useRef + useEffect manually
export default function AutoClose({ open, onClose, className = '', children }) {
  const ref = useAutoClose(open, onClose);
  return (
    // Mark open state in the DOM so a parent Modal lets Escape close the inner dropdown first
    <div ref={ref} data-autoclose-open={open ? 'true' : undefined} className={className}>
      {children}
    </div>
  );
}
