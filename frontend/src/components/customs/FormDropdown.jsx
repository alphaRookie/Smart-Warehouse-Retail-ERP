import { useState, useEffect, useRef } from 'react';

// hug-content custom dropdown reading index.css theme tokens instead of native <select>
// hug-content custom dropdown reading index.css theme tokens instead of native <select>
export default function FormDropdown({
  value,
  onChange,
  options,
  placeholder = '-- Select --',
  fullWidth = false,
  alignRight = false,
  emptyMessage = 'No options available',
  className = '',
  menuClassName = '',
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  // close floating menu when clicking anywhere outside
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const selectedOption = options.find((opt) => opt.value === value);

  return (
    <div
      ref={containerRef}
      className={`relative ${fullWidth ? 'w-full' : 'inline-block w-auto'}`}
    >
      {/* trigger button: truncate keeps long labels from blowing up narrow layouts */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`erp-input ${fullWidth ? 'w-full' : 'w-auto'} inline-flex items-center justify-between gap-2 font-medium whitespace-nowrap cursor-pointer ${
          open
            ? '!border-[var(--text-primary)]'
            : 'hover:!border-[var(--text-primary)]'
        } ${className}`}
      >
        <span
          className={`truncate ${
            selectedOption && selectedOption.value !== ''
              ? 'text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>

        {/* 1.65px outline chevron icon */}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={1.65}
          stroke="currentColor"
          className={`w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[var(--text-primary)]' : ''
          }`}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
        </svg>
      </button>

      {/* floating option list: matches trigger width on fullWidth, hugs widest option otherwise */}
      {open && (
        <div
          className={`erp-panel !rounded-[12px] absolute ${alignRight ? 'right-0' : 'left-0'} ${
            fullWidth ? 'w-full min-w-max' : 'w-max min-w-full'
          } mt-1.5 max-h-56 overflow-y-auto shadow-lg p-1 z-30 space-y-0.5 ${menuClassName}`}
        >
          {options.length === 0 ? (
            <p className="px-2.5 py-1.5 text-xs text-[var(--text-muted)] italic">{emptyMessage}</p>
          ) : (
            options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 text-left text-[12.5px] whitespace-nowrap rounded-[8px] cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--inverse-ground)] text-[var(--inverse-text)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="tabular-nums">{opt.label}</span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
