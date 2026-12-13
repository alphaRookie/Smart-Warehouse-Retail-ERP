import { Fragment } from 'react';
import { Link } from 'react-router-dom';

export default function SalesTable({
  sales,
  ordering,
  onSortChange,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onDeleteClick,
  canDelete,
}) {
  // Flip ascending ('total_revenue') <-> descending ('-total_revenue') on header click
  const handleHeaderSort = (colKey) => {
    if (ordering === colKey) {
      onSortChange(`-${colKey}`);
    } else {
      onSortChange(colKey);
    }
  };

  // Extract local calendar date key (YYYY-MM-DD) so we know when a new day starts
  const getDayKey = (isoString) => {
    if (!isoString) return 'unknown';
    const d = new Date(isoString);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  // Format day banner label (e.g., "Today · Mon, Dec 7, 2026" or "Sun, Dec 6, 2026")
  const formatDayBanner = (isoString) => {
    if (!isoString) return 'Unknown Date';
    const date = new Date(isoString);
    const todayKey = getDayKey(new Date().toISOString());
    const itemKey = getDayKey(isoString);
    const label = date.toLocaleDateString(undefined, {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    return itemKey === todayKey ? `Today · ${label}` : label;
  };

  // Precompute daily totals (revenue + count) so each day separator banner shows a summary
  const dailyTotals = sales.reduce((acc, s) => {
    const key = getDayKey(s.created_at);
    if (!acc[key]) acc[key] = { count: 0, revenue: 0 };
    acc[key].count += 1;
    acc[key].revenue += Number(s.total_revenue || 0);
    return acc;
  }, {});

  // Helper to render ▲ / ▼ sort arrows on sortable headers
  const renderSortArrow = (colKey) => {
    const isAsc = ordering === colKey;
    const isDesc = ordering === `-${colKey}`;
    return (
      <span className={`text-[11px] ${isAsc || isDesc ? 'text-indigo-600 font-bold' : 'text-gray-400'}`}>
        {isAsc ? '▲' : isDesc ? '▼' : '⇅'}
      </span>
    );
  };

  // Only show day separators when table is sorted chronologically by date
  const showDaySeparators = ordering === '-created_at' || ordering === 'created_at';
  const allSelected = sales.length > 0 && selectedIds.length === sales.length;

  // Format full date + time when sorted by Revenue/Qty/ID, or clock time only when grouped under day banners
  const formatRowTimestamp = (isoString) => {
    if (!isoString) return 'N/A';
    const d = new Date(isoString);
    if (showDaySeparators) {
      // Day is already shown in the banner above -> only show HH:MM
      return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
    }
    // Sorted by Revenue/Qty/ID -> show "Dec 7, 14:30" so user still sees the date
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  };

  return (
    <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
              <th className="py-3 px-4 w-10">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={onToggleSelectAll}
                  className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                />
              </th>

              <th onClick={() => handleHeaderSort('id')} className="py-3 px-4 cursor-pointer hover:text-gray-900 select-none">
                <div className="inline-flex items-center gap-1">
                  <span>Receipt</span>
                  {renderSortArrow('id')}
                </div>
              </th>

              <th className="py-3 px-4">Product</th>

              <th onClick={() => handleHeaderSort('quantity_sold')} className="py-3 px-4 cursor-pointer hover:text-gray-900 select-none">
                <div className="inline-flex items-center gap-1">
                  <span>Qty Sold</span>
                  {renderSortArrow('quantity_sold')}
                </div>
              </th>

              <th className="py-3 px-4">Unit Price</th>

              <th onClick={() => handleHeaderSort('total_revenue')} className="py-3 px-4 cursor-pointer hover:text-gray-900 select-none">
                <div className="inline-flex items-center gap-1">
                  <span>Revenue</span>
                  {renderSortArrow('total_revenue')}
                </div>
              </th>

              <th onClick={() => handleHeaderSort('created_at')} className="py-3 px-4 cursor-pointer hover:text-gray-900 select-none">
                <div className="inline-flex items-center gap-1">
                  <span>Time</span>
                  {renderSortArrow('created_at')}
                </div>
              </th>

              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-100 text-sm">
            {sales.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-gray-400 text-sm">
                  No sales records match your current search or date filter.
                </td>
              </tr>
            ) : (
              sales.map((sale, idx) => {
                const isSelected = selectedIds.includes(sale.id);
                const qty = Number(sale.quantity_sold || 0);
                const rev = Number(sale.total_revenue || 0);
                const unitPrice = qty > 0 ? (rev / qty).toFixed(2) : '0.00';

                // Check if this row starts a new calendar day compared to the previous row
                const currentDay = getDayKey(sale.created_at);
                const prevDay = idx > 0 ? getDayKey(sales[idx - 1].created_at) : null;
                const isNewDay = showDaySeparators && currentDay !== prevDay;
                const dayStats = dailyTotals[currentDay];

                return (
                  <Fragment key={sale.id}>
                    {/* Full-width Day Separator Banner */}
                    {isNewDay && (
                      <tr className="bg-slate-100/90 border-y border-slate-200/80">
                        <td colSpan={8} className="py-2 px-4">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-700 tracking-wide">
                              📅 {formatDayBanner(sale.created_at)}
                            </span>
                            <span className="font-semibold text-slate-600">
                              {dayStats.count} {dayStats.count === 1 ? 'sale' : 'sales'} ·{' '}
                              <span className="text-emerald-700">${dayStats.revenue.toFixed(2)}</span>
                            </span>
                          </div>
                        </td>
                      </tr>
                    )}

                    {/* Standard Sale Row */}
                    <tr
                      className={`transition-colors ${
                        isSelected ? 'bg-indigo-50/50' : 'hover:bg-gray-50'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => onToggleSelect(sale.id)}
                          className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                        />
                      </td>

                      <td className="py-3 px-4 font-mono text-xs font-semibold text-gray-600">
                        <Link
                          to={`/sales/${sale.id}`}
                          className="font-bold text-gray-900 hover:text-indigo-600"
                        >
                          #{sale.id}
                        </Link>
                      </td>

                      <td className="py-3 px-4 font-medium text-gray-900">
                        {sale.product_obj ? (
                          <Link to={`/products/${sale.product_obj.id}`} className="hover:text-indigo-600">
                            {sale.product_obj.name}
                          </Link>
                        ) : (
                          <span className="text-gray-400 italic">Unknown Product</span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-slate-100 text-slate-700">
                          {qty} units
                        </span>
                      </td>

                      <td className="py-3 px-4 text-gray-600">${unitPrice}</td>

                      <td className="py-3 px-4 font-semibold text-emerald-600">
                        ${rev.toFixed(2)}
                      </td>

                      <td className="py-3 px-4 text-xs text-gray-500 font-mono">
                        {formatRowTimestamp(sale.created_at)}
                      </td>

                      <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                        <Link
                          to={`/sales/${sale.id}`}
                          className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
                        >
                          View
                        </Link>

                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => onDeleteClick(sale.id)}
                            className="text-xs font-medium text-rose-600 hover:text-rose-800 cursor-pointer"
                          >
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
