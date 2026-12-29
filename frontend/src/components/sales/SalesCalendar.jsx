import { useState, useMemo } from 'react';

// Convert ISO timestamp to local YYYY-MM-DD so cells match the user's clock
const getDayKey = (dateOrIso) => {
  const d = dateOrIso instanceof Date ? dateOrIso : new Date(dateOrIso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

export default function SalesCalendar({ sales, selectedDate = '', onSelectDay }) {
  // Tracks which month/year is open (defaults to current month)
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  // Group sales by local YYYY-MM-DD so each day cell renders in O(1)
  const salesByDay = useMemo(() => {
    const map = {};
    sales.forEach((s) => {
      if (!s.created_at) return;
      const key = getDayKey(s.created_at);
      if (!map[key]) map[key] = { count: 0, units: 0, revenue: 0 };
      map[key].count += 1;
      map[key].units += Number(s.quantity_sold || 0);
      map[key].revenue += Number(s.total_revenue || 0);
    });
    return map;
  }, [sales]);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
  const firstDayOfWeek = new Date(year, month, 1).getDay(); // 0 (Sun) - 6 (Sat)
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  // Pad both leading and trailing blanks so the grid always ends as a full 7-day row
  const totalSlots = Math.ceil((firstDayOfWeek + daysInMonth) / 7) * 7;
  const trailingBlanks = totalSlots - firstDayOfWeek - daysInMonth;
  const calendarCells = [
    ...Array(firstDayOfWeek).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
    ...Array(trailingBlanks).fill(null),
  ];

  // Roll up totals for just the visible month header
  const monthSummary = useMemo(() => {
    return Object.entries(salesByDay).reduce(
      (acc, [key, stats]) => {
        if (!key.startsWith(monthPrefix)) return acc;
        acc.count += stats.count;
        acc.revenue += stats.revenue;
        return acc;
      },
      { count: 0, revenue: 0 }
    );
  }, [salesByDay, monthPrefix]);

  const today = new Date();
  const todayKey = getDayKey(today);

  return (
    <div className="erp-panel overflow-hidden">
      {/* Month Navigation Header */}
      <div className="px-4 sm:px-5 py-3.5 bg-[var(--surface)] border-b-[1.5px] border-[var(--border-clear)] flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setCurrentMonth(new Date(year, month - 1, 1))}
          className="erp-btn-secondary erp-btn-sm"
        >
          ← Prev
        </button>

        <div className="text-center">
          <h2 className="text-[15px] font-semibold tracking-[-0.2px] text-[var(--text-primary)]">
            {currentMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
          </h2>
          <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
            {monthSummary.count} {monthSummary.count === 1 ? 'sale' : 'sales'} ·{' '}
            <span className="font-semibold text-[#1e905e]">
              ${monthSummary.revenue.toFixed(2)}
            </span>{' '}
            · Click any day to inspect
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCurrentMonth(new Date(today.getFullYear(), today.getMonth(), 1))}
            className="erp-btn-secondary !h-8 !px-3 !text-xs"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setCurrentMonth(new Date(year, month + 1, 1))}
            className="erp-btn-secondary !h-8 !px-3 !text-xs"
          >
            Next →
          </button>
        </div>
      </div>

      {/* Horizontal scroll wrapper keeps 7 columns legible on narrow phones */}
      <div
        tabIndex={0}
        aria-label="Sales monthly calendar"
        className="overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--inverse-ground)]"
      >
        <div className="min-w-[640px]">
          {/* Weekday Column Headers */}
          <div className="grid grid-cols-7 bg-[var(--surface)]/50 border-b border-[var(--hairline)] text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] py-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
              <div key={day}>{day}</div>
            ))}
          </div>

          {/* Uniform 1px hairline grid using gap-px over --hairline background */}
          <div className="grid grid-cols-7 gap-px bg-[var(--hairline)]">
            {calendarCells.map((dayNum, idx) => {
              if (!dayNum) {
                return <div key={`blank-${idx}`} className="h-24 bg-[var(--surface)]/40" />;
              }

              const dateKey = `${monthPrefix}${String(dayNum).padStart(2, '0')}`;
              const stats = salesByDay[dateKey];
              const isToday = dateKey === todayKey;
              const isSelected = Boolean(selectedDate && dateKey === selectedDate);

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => onSelectDay(dateKey)}
                  className={`h-24 p-2 text-left flex flex-col justify-between transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--action-fill)]/20 ring-1 ring-inset ring-[var(--inverse-ground)]/40'
                      : stats
                      ? 'bg-[var(--workspace-bg)] hover:bg-[var(--surface)]/70'
                      : 'bg-[var(--workspace-bg)] hover:bg-[var(--surface)]/40'
                  }`}
                >
                  {/* Day number badge + transaction count */}
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`inline-flex items-center justify-center min-w-[22px] h-[22px] px-1 text-xs font-semibold rounded-full tabular-nums ${
                        isToday
                          ? 'bg-[var(--inverse-ground)] text-[var(--inverse-text)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {dayNum}
                    </span>
                    {stats && (
                      <span className="text-[10px] font-medium text-[var(--text-muted)] tabular-nums">
                        {stats.count} {stats.count === 1 ? 'sale' : 'sales'}
                      </span>
                    )}
                  </div>

                  {/* Daily revenue pill when sales happened on this date */}
                  {stats ? (
                    <div className="space-y-0.5">
                      <div className="px-1.5 py-0.5 rounded-md bg-[#EAF7EF] text-[#1e905e] border border-[#1e905e]/40 text-[11px] font-semibold truncate tabular-nums">
                        ${stats.revenue.toFixed(2)}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] pl-0.5 tabular-nums">
                        {stats.units} {stats.units === 1 ? 'unit' : 'units'}
                      </div>
                    </div>
                  ) : (
                    <span className="text-[10px] text-[var(--text-muted)]/50 italic">
                      No sales
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
