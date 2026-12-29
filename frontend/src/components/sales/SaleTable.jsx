import { Fragment } from 'react';
import { Link } from 'react-router-dom';

// Master list of columns the user can toggle on/off in SalesPage
export const ALL_SALES_COLUMNS = [
  { key: 'id', label: 'Receipt', sortable: true, defaultVisible: true },
  { key: 'product', label: 'Product', sortable: false, defaultVisible: true },
  { key: 'quantity_sold', label: 'Qty Sold', sortable: true, defaultVisible: true },
  { key: 'unit_price', label: 'Unit Price', sortable: false, defaultVisible: true },
  { key: 'total_revenue', label: 'Revenue', sortable: true, defaultVisible: true },
  { key: 'created_at', label: 'Time', sortable: true, defaultVisible: true },
];

const DEFAULT_VISIBLE_COLS = ALL_SALES_COLUMNS.filter((c) => c.defaultVisible).map(
  (c) => c.key
);

// Extract local YYYY-MM-DD key so rows split on the user's real calendar day
const getDayKey = (isoString) => {
  if (!isoString) return 'unknown';
  const d = new Date(isoString);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

export default function SalesTable({
  sales,
  visibleColumns = DEFAULT_VISIBLE_COLS,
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

  // Format day banner label (e.g., "Today · Thu, Dec 17, 2026")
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

  // Precompute count & revenue per calendar day for the divider banners below
  const dailyTotals = sales.reduce((acc, s) => {
    const key = getDayKey(s.created_at);
    if (!acc[key]) acc[key] = { count: 0, revenue: 0 };
    acc[key].count += 1;
    acc[key].revenue += Number(s.total_revenue || 0);
    return acc;
  }, {});

  // Only show day separators when sorted chronologically by date
  const showDaySeparators = ordering === '-created_at' || ordering === 'created_at';
  const allSelected = sales.length > 0 && selectedIds.length === sales.length;
  const activeCols = ALL_SALES_COLUMNS.filter((c) => visibleColumns.includes(c.key));
  const isNumericCol = (key) => ['quantity_sold', 'unit_price', 'total_revenue'].includes(key);

  // Show HH:MM only when grouped under a day banner; include month/day otherwise
  const formatRowTimestamp = (isoString) => {
    if (!isoString) return 'N/A';
    const d = new Date(isoString);
    if (showDaySeparators) {
      return d.toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
    }
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  };

  return (
    <div className="erp-panel overflow-hidden">
      <div
        tabIndex={0}
        aria-label="Sales data table"
        className="overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--inverse-ground)]"
      >
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[var(--surface)] border-b-[1.5px] border-[var(--border-clear)] text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
              <th className="py-3 px-4 w-10">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={onToggleSelectAll}
                  className="rounded border-[var(--border-clear)] accent-[var(--inverse-ground)] cursor-pointer"
                />
              </th>

              {activeCols.map((col) => {
                const isAsc = ordering === col.key;
                const isDesc = ordering === `-${col.key}`;

                return (
                  <th
                    key={col.key}
                    onClick={() => col.sortable && handleHeaderSort(col.key)}
                    className={`py-3 px-4 select-none whitespace-nowrap ${
                      isNumericCol(col.key) ? 'text-right' : 'text-left'
                    } ${
                      col.sortable
                        ? 'cursor-pointer hover:text-[var(--text-primary)] transition-colors'
                        : ''
                    }`}
                  >
                    <div
                      className={`inline-flex items-center gap-1 ${
                        isNumericCol(col.key) ? 'justify-end' : ''
                      }`}
                    >
                      <span>{col.label}</span>
                      {col.sortable && (
                        <span
                          className={`text-[10px] ${
                            isAsc || isDesc
                              ? 'text-[var(--text-primary)] font-bold'
                              : 'text-[var(--text-muted)]/60'
                          }`}
                        >
                          {isAsc ? '▲' : isDesc ? '▼' : '⇅'}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}

              <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--hairline)] text-sm bg-[var(--workspace-bg)]">
            {sales.length === 0 ? (
              <tr>
                <td
                  colSpan={activeCols.length + 2}
                  className="py-12 text-center text-[var(--text-muted)] text-sm"
                >
                  No sales records match your current search or date filter.
                </td>
              </tr>
            ) : (
              sales.map((sale, idx) => {
                const isSelected = selectedIds.includes(sale.id);
                const qty = Number(sale.quantity_sold || 0);
                const rev = Number(sale.total_revenue || 0);
                // Derive historical unit price from the locked revenue snapshot
                const unitPrice = qty > 0 ? (rev / qty).toFixed(2) : '0.00';

                // Insert a day divider whenever the date changes from the previous row
                const currentDay = getDayKey(sale.created_at);
                const prevDay = idx > 0 ? getDayKey(sales[idx - 1].created_at) : null;
                const isNewDay = showDaySeparators && currentDay !== prevDay;
                const dayStats = dailyTotals[currentDay];

                return (
                  <Fragment key={sale.id}>
                    {isNewDay && (
                      <tr className="bg-[var(--surface)]/80 border-y border-[var(--border-clear)]">
                        <td colSpan={activeCols.length + 2} className="py-2 px-4">
                          <div className="flex items-center justify-between text-xs tabular-nums">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {formatDayBanner(sale.created_at)}
                            </span>
                            <span className="font-medium text-[var(--text-secondary)]">
                              {dayStats.count} {dayStats.count === 1 ? 'sale' : 'sales'} ·{' '}
                              <span className="font-semibold text-[#1e905e]">
                                ${dayStats.revenue.toFixed(2)}
                              </span>
                            </span>
                          </div>
                        </td>
                      </tr>
                    )}

                    <tr
                      className={`transition-colors ${
                        isSelected
                          ? 'bg-[var(--action-fill)]/20'
                          : 'hover:bg-[var(--surface)]/60'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => onToggleSelect(sale.id)}
                          className="rounded border-[var(--border-clear)] accent-[var(--inverse-ground)] cursor-pointer"
                        />
                      </td>

                      {visibleColumns.includes('id') && (
                        <td className="py-3 px-4 whitespace-nowrap">
                          <Link
                            to={`/sales/${sale.id}`}
                            className="text-xs font-semibold text-[var(--text-primary)] hover:underline underline-offset-2 tabular-nums"
                          >
                            #{sale.id}
                          </Link>
                        </td>
                      )}

                      {visibleColumns.includes('product') && (
                        <td className="py-3 px-4 font-semibold text-[var(--text-primary)]">
                          {sale.product_obj ? (
                            <Link
                              to={`/products/${sale.product_obj.id}`}
                              className="hover:underline underline-offset-2"
                            >
                              {sale.product_obj.name}
                            </Link>
                          ) : (
                            <span className="text-xs italic font-normal text-[var(--text-muted)]">
                              Unknown Product
                            </span>
                          )}
                        </td>
                      )}

                      {visibleColumns.includes('quantity_sold') && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-full bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--hairline)] tabular-nums">
                            {qty} {qty === 1 ? 'unit' : 'units'}
                          </span>
                        </td>
                      )}

                      {visibleColumns.includes('unit_price') && (
                        <td className="py-3 px-4 text-right text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                          ${unitPrice}
                        </td>
                      )}

                      {visibleColumns.includes('total_revenue') && (
                        <td className="py-3 px-4 text-right font-semibold text-[#1e905e] tabular-nums whitespace-nowrap">
                          ${rev.toFixed(2)}
                        </td>
                      )}

                      {visibleColumns.includes('created_at') && (
                        <td className="py-3 px-4 text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                          {formatRowTimestamp(sale.created_at)}
                        </td>
                      )}

                      <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                        <Link
                          to={`/sales/${sale.id}`}
                          className="text-xs font-semibold text-[var(--text-primary)] hover:underline underline-offset-2"
                        >
                          View
                        </Link>

                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => onDeleteClick(sale.id)}
                            className="erp-btn-ghost !text-[#BB3544] hover:opacity-80"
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
