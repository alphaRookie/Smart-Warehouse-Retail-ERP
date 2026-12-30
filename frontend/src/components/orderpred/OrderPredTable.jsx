import { Fragment } from 'react';
import { Link } from 'react-router-dom';

// Master list of columns so OrderPredHistory can wire a column picker if needed
export const ALL_ORDERPRED_COLUMNS = [
  { key: 'id', label: 'Pred #', sortable: true, defaultVisible: true },
  { key: 'product', label: 'Product', sortable: false, defaultVisible: true },
  { key: 'demand_prediction', label: 'Predicted Demand', sortable: true, defaultVisible: true },
  { key: 'order_suggestion', label: 'Order Suggestion', sortable: true, defaultVisible: true },
  { key: 'status', label: 'Status', sortable: false, defaultVisible: true },
  { key: 'target_timing', label: 'Target Date', sortable: true, defaultVisible: true },
];

const DEFAULT_VISIBLE_COLS = ALL_ORDERPRED_COLUMNS.filter((c) => c.defaultVisible).map(
  (c) => c.key
);

// Parse YYYY-MM-DD as a local date so UTC midnight never shifts dates back a day
const parseLocalDate = (dateStr) => {
  if (!dateStr) return null;
  const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const d = new Date(dateStr);
  return Number.isNaN(d.getTime()) ? null : d;
};

export default function OrderPredTable({
  predictions,
  visibleColumns = DEFAULT_VISIBLE_COLS,
  ordering,
  onSortChange,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onDeleteClick,
}) {
  // Flip ascending ('order_suggestion') <-> descending ('-order_suggestion') on header click
  const handleHeaderSort = (colKey) => {
    if (ordering === colKey) {
      onSortChange(`-${colKey}`);
    } else {
      onSortChange(colKey);
    }
  };

  // Format YYYY-MM-DD into readable DD/MM/YYYY banner (e.g., "Tue, 08/12/2026")
  const formatTargetDate = (dateStr) => {
    const d = parseLocalDate(dateStr);
    if (!d) return 'Unknown Date';
    return d.toLocaleDateString('en-GB', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  // Format compact cell date (e.g., "08/12/2026")
  const formatShortDate = (dateStr) => {
    const d = parseLocalDate(dateStr);
    return d ? d.toLocaleDateString('en-GB') : 'N/A';
  };

  // Precompute SKU count and total suggested units per target_timing for divider banners
  const dailyTotals = predictions.reduce((acc, op) => {
    const key = op.target_timing || 'unknown';
    if (!acc[key]) acc[key] = { count: 0, totalSuggested: 0 };
    acc[key].count += 1;
    acc[key].totalSuggested += Number(op.order_suggestion || 0);
    return acc;
  }, {});

  // Only show target-date banners when rows are grouped chronologically by target_timing
  const showDateSeparators = ordering === '-target_timing' || ordering === 'target_timing';
  const allSelected = predictions.length > 0 && selectedIds.length === predictions.length;
  const activeCols = ALL_ORDERPRED_COLUMNS.filter((c) => visibleColumns.includes(c.key));
  const isNumericCol = (key) => ['demand_prediction', 'order_suggestion'].includes(key);

  return (
    <div className="erp-panel overflow-hidden">
      <div
        tabIndex={0}
        aria-label="Order predictions data table"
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
            {predictions.length === 0 ? (
              <tr>
                <td
                  colSpan={activeCols.length + 2}
                  className="py-12 text-center text-[var(--text-muted)] text-sm"
                >
                  No order prediction records match your current filter.
                </td>
              </tr>
            ) : (
              predictions.map((op, idx) => {
                const isSelected = selectedIds.includes(op.id);
                const demand = Number(op.demand_prediction || 0);
                const orderQty = Number(op.order_suggestion || 0);
                const needsRestock = orderQty > 0;

                // Handle either nested product_obj / product object or flat product ID
                const prodObj =
                  op.product_obj || (typeof op.product === 'object' ? op.product : null);
                const prodId = prodObj?.id ?? op.product;
                const prodName = prodObj?.name || op.product_name || `Product #${prodId}`;

                // Insert a date divider banner whenever target_timing changes from previous row
                const currentDay = op.target_timing || 'unknown';
                const prevDay =
                  idx > 0 ? predictions[idx - 1].target_timing || 'unknown' : null;
                const isNewDay = showDateSeparators && currentDay !== prevDay;
                const dayStats = dailyTotals[currentDay];

                return (
                  <Fragment key={op.id}>
                    {isNewDay && (
                      <tr className="bg-[var(--surface)]/80 border-y border-[var(--border-clear)]">
                        <td colSpan={activeCols.length + 2} className="py-2 px-4">
                          <div className="flex items-center justify-between text-xs tabular-nums">
                            <span className="font-semibold text-[var(--text-primary)]">
                              Target Date: {formatTargetDate(op.target_timing)}
                            </span>
                            <span className="font-medium text-[var(--text-secondary)]">
                              {dayStats.count} {dayStats.count === 1 ? 'SKU' : 'SKUs'} ·{' '}
                              <span
                                className={`font-semibold ${
                                  dayStats.totalSuggested > 0
                                    ? 'text-[#1e905e]'
                                    : 'text-[var(--text-muted)]'
                                }`}
                              >
                                {dayStats.totalSuggested > 0
                                  ? `+${dayStats.totalSuggested} units suggested`
                                  : '0 units suggested'}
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
                          onChange={() => onToggleSelect(op.id)}
                          className="rounded border-[var(--border-clear)] accent-[var(--inverse-ground)] cursor-pointer"
                        />
                      </td>

                      {visibleColumns.includes('id') && (
                        <td className="py-3 px-4 text-xs font-semibold text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                          #{op.id}
                        </td>
                      )}

                      {visibleColumns.includes('product') && (
                        <td className="py-3 px-4 font-semibold text-[var(--text-primary)] whitespace-nowrap">
                          {prodId !== undefined && prodId !== null ? (
                            <div className="flex items-center gap-2">
                              <Link
                                to={`/products/${prodId}`}
                                className="hover:underline underline-offset-2"
                              >
                                {prodName}
                              </Link>
                            </div>
                          ) : (
                            <span className="text-xs italic font-normal text-[var(--text-muted)]">
                              Unknown Product
                            </span>
                          )}
                        </td>
                      )}

                      {visibleColumns.includes('demand_prediction') && (
                        <td className="py-3 px-4 text-right font-semibold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                          {demand} {demand === 1 ? 'unit' : 'units'}
                        </td>
                      )}

                      {visibleColumns.includes('order_suggestion') && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 text-[11px] font-semibold rounded-full border tabular-nums ${
                              needsRestock
                                ? 'bg-[#EAF7EF] text-[#1e905e] border-[#1e905e]/40'
                                : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--hairline)]'
                            }`}
                          >
                            {needsRestock
                              ? `+${orderQty} ${orderQty === 1 ? 'unit' : 'units'}`
                              : '0 units'}
                          </span>
                        </td>
                      )}

                      {visibleColumns.includes('status') && (
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold rounded-full border ${
                              needsRestock
                                ? 'bg-[#FFF6E5] text-[#af7510] border-[#af7510]/40'
                                : 'bg-[#EAF7EF] text-[#1e905e] border-[#1e905e]/40'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                needsRestock ? 'bg-[#af7510]' : 'bg-[#1e905e]'
                              }`}
                            />
                            {needsRestock ? 'Restock Needed' : 'Stock Sufficient'}
                          </span>
                        </td>
                      )}

                      {visibleColumns.includes('target_timing') && (
                        <td className="py-3 px-4 text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                          {formatShortDate(op.target_timing)}
                        </td>
                      )}

                      <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onDeleteClick(op.id)}
                          className="erp-btn-ghost !text-[#BB3544] hover:opacity-80"
                        >
                          Delete
                        </button>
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
