import { useState, useEffect, useRef, useMemo } from 'react';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// format local Date -> "YYYY-MM-DD" without UTC timezone drift
function toISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function FormDatePicker({ value, onChange, placeholder = 'DD-MM-YYYY' }) { // user sees as D-M-Y but behind it is Y-M-D
  const [open, setOpen] = useState(false);
  // tracks which picker grid is shown: 'days' -> 1st click 'months' -> 2nd click 'years'
  const [viewMode, setViewMode] = useState('days');
  const containerRef = useRef(null);
  const [yearNavigated, setYearNavigated] = useState(false);

  // Track which month/year calendar grid is currently displayed
  const [viewDate, setViewDate] = useState(() => {
    if (value) {
      const [y, m] = value.split('-').map(Number);
      return new Date(y, m - 1, 1);
    }
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  // Close calendar popover and reset back to day view on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setViewMode('days');
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Build 42-cell (6 weeks x 7 days) calendar matrix starting on Monday
  const calendarDays = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1; // Mon = 0 .. Sun = 6
    const gridStart = new Date(year, month, 1 - startOffset);

    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      return {
        iso: toISODate(d),
        dayNum: d.getDate(),
        inMonth: d.getMonth() === month,
      };
    });
  }, [viewDate]);

  // 12-year block anchored to the current viewDate year (e.g., 2020..2031)
  const currentYear = viewDate.getFullYear();
  const [yearStart, setYearStart] = useState(() => Math.floor(viewDate.getFullYear() / 12) * 12);
  const yearGrid = useMemo(
    () => Array.from({ length: 12 }, (_, i) => yearStart + i),
    [yearStart]
  );

  // step backward/forward by 1 month, 1 year, or 12 years depending on active grid
  const handleNav = (dir) => {
    if (viewMode === 'days') {
      setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + dir, 1));
    } else if (viewMode === 'months') {
      setViewDate(new Date(viewDate.getFullYear() + dir, viewDate.getMonth(), 1));
    } else {
      setYearStart((prev) => prev + dir * 12);
    }
  };

  // 1st click on header: days -> months; 2nd click: months -> years
  const handleHeaderClick = () => {
    if (viewMode === 'days') {
      setViewMode('months');
    } else if (viewMode === 'months') {
      setYearStart(Math.floor(viewDate.getFullYear() / 12) * 12);
      setViewMode('years');
    }
  };

  const today = new Date();
  const todayIso = toISODate(today);

  // Format "2026-12-20" -> "20 Dec 2026" for readable display
  const displayLabel = value
    ? new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : placeholder;

  const headerLabel =
    viewMode === 'days'
      ? viewDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      : viewMode === 'months'
      ? String(currentYear)
      : `${yearStart} – ${yearStart + 11}`;

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Trigger button styled identically to .erp-input controls */}
      <button
        type="button"
        onClick={() => {
          if (!open) {
            if (value) {
              const [y, m] = value.split('-').map(Number);
              setViewDate(new Date(y, m - 1, 1));
            }
            setViewMode('days');
          }
          setOpen((prev) => !prev);
        }}
        className={`erp-input w-full flex items-center justify-between gap-2.5 tabular-nums cursor-pointer ${
          open
            ? '!border-[var(--text-primary)]'
            : 'hover:!border-[var(--text-primary)]'
        }`}
      >
        <span
          className={
            value ? 'text-[var(--text-primary)] font-medium' : 'text-[var(--text-muted)]/60'
          }
        >
          {displayLabel}
        </span>

        {/* 1.65px outline calendar icon */}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={1.65}
          stroke="currentColor"
          className="w-4 h-4 text-[var(--text-muted)] shrink-0"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
          />
        </svg>
      </button>

      {/* Floating Calendar Popover */}
      {open && (
        <div className="erp-panel !rounded-[16px] absolute left-0 mt-1.5 w-72 shadow-lg p-3.5 z-40 space-y-2.5">
          {/* Header Navigation */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => handleNav(-1)}
              className="w-7 h-7 flex items-center justify-center rounded-lg text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--surface)] cursor-pointer"
              aria-label="Previous"
            >
              ‹
            </button>

            {/* Clickable title drills up: Month+Year -> Year -> Decade range */}
            <button
              type="button"
              onClick={handleHeaderClick}
              disabled={viewMode === 'years'}
              className={`px-2 py-1 rounded-lg text-[13px] font-semibold text-[var(--text-primary)] ${
                viewMode === 'years'
                  ? 'cursor-default'
                  : 'hover:bg-[var(--surface)] cursor-pointer'
              }`}
            >
              {headerLabel}
            </button>

            <button
              type="button"
              onClick={() => handleNav(1)}
              className="w-7 h-7 flex items-center justify-center rounded-lg text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--surface)] cursor-pointer"
              aria-label="Next"
            >
              ›
            </button>
          </div>

          {/* DAYS VIEW */}
          {viewMode === 'days' && (
            <>
              <div className="grid grid-cols-7 text-center text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-xs tabular-nums">
                {calendarDays.map((d) => {
                  const isSelected = d.iso === value;
                  const isToday = d.iso === todayIso;
                  return (
                    <button
                      key={d.iso}
                      type="button"
                      onClick={() => {
                        onChange(d.iso);
                        setOpen(false);
                        setViewMode('days');
                      }}
                      className={`h-8 rounded-lg font-medium cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--action-fill)] text-[var(--action-label)] font-bold border-[1.5px] border-[var(--inverse-ground)]'
                          : !d.inMonth
                          ? 'text-[var(--text-muted)]/40 hover:bg-[var(--surface)]'
                          : isToday
                          ? 'bg-[var(--surface)] text-[var(--text-primary)] font-semibold'
                          : 'text-[var(--text-primary)] hover:bg-[var(--surface)]'
                      }`}
                    >
                      {d.dayNum}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* MONTHS VIEW (1st header click) */}
          {viewMode === 'months' && (
            <div className="grid grid-cols-3 gap-1.5 text-xs">
              {MONTHS.map((label, idx) => {
                const isActive = idx === viewDate.getMonth();
                const isCurrentMonth =
                  idx === today.getMonth() && currentYear === today.getFullYear();
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      setViewDate(new Date(currentYear, idx, 1));
                      setViewMode('days');
                    }}
                    className={`h-9 rounded-lg font-medium cursor-pointer ${
                      isActive
                        ? 'bg-[var(--action-fill)] text-[var(--action-label)] font-bold border-[1.5px] border-[var(--inverse-ground)]'
                        : isCurrentMonth
                        ? 'bg-[var(--surface)] text-[var(--text-primary)] font-semibold'
                        : 'text-[var(--text-primary)] hover:bg-[var(--surface)]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          {/* YEARS VIEW (2nd header click) */}
          {viewMode === 'years' && (
            <div className="grid grid-cols-3 gap-1.5 text-xs tabular-nums">
              {yearGrid.map((year) => {
                // show green only before flipping blocks, never on the same slot in another 12-year block
                const isActive = !yearNavigated && year === currentYear;
                const isThisYear = year === today.getFullYear();
                return (
                  <button
                    key={year}
                    type="button"
                    onClick={() => {
                      setYearNavigated(false); // user clicked a year -> highlight is allowed again
                      setViewDate(new Date(year, viewDate.getMonth(), 1));
                      setViewMode('months');
                    }}
                    className={`h-9 rounded-lg font-medium cursor-pointer ${
                      isActive
                        ? 'bg-[var(--action-fill)] text-[var(--action-label)] font-bold border-[1.5px] border-[var(--inverse-ground)]'
                        : isThisYear
                        ? 'bg-[var(--surface)] text-[var(--text-primary)] font-semibold'
                        : 'text-[var(--text-primary)] hover:bg-[var(--surface)]'
                    }`}
                  >
                    {year}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
