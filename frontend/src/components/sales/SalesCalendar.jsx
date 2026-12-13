import { useState, useMemo } from 'react';

export default function SalesCalendar({ sales, onSelectDay }) {
  // Track which month/year the user is viewing (defaults to current month)
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  // Group all sales by local YYYY-MM-DD key so each calendar cell knows its total revenue & count
  const salesByDay = useMemo(() => {
    const map = {};
    sales.forEach((s) => {
      if (!s.created_at) return;
      const d = new Date(s.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (!map[key]) map[key] = { count: 0, units: 0, revenue: 0 };
      map[key].count += 1;
      map[key].units += Number(s.quantity_sold || 0);
      map[key].revenue += Number(s.total_revenue || 0);
    });
    return map;
  }, [sales]);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const firstDayOfWeek = new Date(year, month, 1).getDay(); // 0 (Sun) - 6 (Sat)
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  // Build padded array of calendar slots (leading blanks + 1..daysInMonth)
  const calendarCells = [
    ...Array(firstDayOfWeek).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  return (
    <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
      {/* Month Navigation Header */}
      <div className="p-4 border-b border-gray-200 flex items-center justify-between bg-gray-50">
        <button
          type="button"
          onClick={() => setCurrentMonth(new Date(year, month - 1, 1))}
          className="px-3 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-100 cursor-pointer"
        >
          ← Prev Month
        </button>

        <div className="text-center">
          <h2 className="text-base font-bold text-gray-900">
            {currentMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
          </h2>
          <p className="text-[11px] text-gray-500">Click any day to inspect that day’s sales</p>
        </div>

        <button
          type="button"
          onClick={() => setCurrentMonth(new Date(year, month + 1, 1))}
          className="px-3 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-100 cursor-pointer"
        >
          Next Month →
        </button>
      </div>

      {/* Weekday Column Headers */}
      <div className="grid grid-cols-7 bg-gray-50 border-b border-gray-200 text-center text-xs font-semibold text-gray-500 py-2">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
          <div key={day}>{day}</div>
        ))}
      </div>

      {/* Calendar Day Cells */}
      <div className="grid grid-cols-7 divide-x divide-y divide-gray-100">
        {calendarCells.map((dayNum, idx) => {
          if (!dayNum) {
            return <div key={`blank-${idx}`} className="h-24 bg-gray-50/40" />;
          }

          const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
          const stats = salesByDay[dateKey];
          const isToday = dateKey === todayKey;

          return (
            <button
              key={dateKey}
              type="button"
              onClick={() => onSelectDay(dateKey)}
              className={`h-24 p-2 text-left flex flex-col justify-between transition-colors cursor-pointer ${
                stats
                  ? 'bg-emerald-50/30 hover:bg-indigo-50/60'
                  : 'hover:bg-gray-50'
              }`}
            >
              {/* Day number badge */}
              <div className="flex items-center justify-between">
                <span
                  className={`text-xs font-bold px-1.5 py-0.5 rounded-full ${
                    isToday ? 'bg-indigo-600 text-white' : 'text-gray-700'
                  }`}
                >
                  {dayNum}
                </span>
                {stats && (
                  <span className="text-[10px] font-semibold text-gray-500">
                    {stats.count} {stats.count === 1 ? 'sale' : 'sales'}
                  </span>
                )}
              </div>

              {/* Daily revenue pill if sales occurred on this date */}
              {stats ? (
                <div className="space-y-0.5">
                  <div className="px-1.5 py-0.5 rounded bg-emerald-100/80 text-emerald-800 text-xs font-bold truncate">
                    ${stats.revenue.toFixed(2)}
                  </div>
                  <div className="text-[10px] text-gray-500 pl-0.5">
                    {stats.units} units sold
                  </div>
                </div>
              ) : (
                <span className="text-[10px] text-gray-300 italic">No sales</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
