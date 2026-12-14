import { Fragment } from 'react';
import { Link } from 'react-router-dom';

export default function OrderPredTable({
  predictions,
  ordering,
  onSortChange,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onDeleteClick,
}) {
  // Flip ascending ('order_suggestion') <-> descending ('-order_suggestion') on column header click
  const handleHeaderSort = (colKey) => {
    if (ordering === colKey) {
      onSortChange(`-${colKey}`);
    } else {
      onSortChange(colKey);
    }
  };

  // Render ▲ / ▼ arrows so the active sort column is obvious
  const renderSortArrow = (colKey) => {
    const isAsc = ordering === colKey;
    const isDesc = ordering === `-${colKey}`;
    return (
      <span className={`text-[11px] ${isAsc || isDesc ? 'text-indigo-600 font-bold' : 'text-gray-400'}`}>
        {isAsc ? '▲' : isDesc ? '▼' : '⇅'}
      </span>
    );
  };

  // Format YYYY-MM-DD into readable DD/MM/YYYY banner (e.g., "08/12/2026")
  const formatTargetDate = (dateStr) => {
    if (!dateStr) return 'Unknown Date';
    return new Date(dateStr).toLocaleDateString('en-GB', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  // Precompute total suggested units per target_timing date so each date banner shows a subtotal
  const dailyTotals = predictions.reduce((acc, op) => {
    const key = op.target_timing || 'unknown';
    if (!acc[key]) acc[key] = { count: 0, totalSuggested: 0 };
    acc[key].count += 1;
    acc[key].totalSuggested += Number(op.order_suggestion || 0);
    return acc;
  }, {});

  // Only show target-date divider banners when table is sorted chronologically by target_timing
  const showDateSeparators = ordering === '-target_timing' || ordering === 'target_timing';
  const allSelected = predictions.length > 0 && selectedIds.length === predictions.length;

  return (
    <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {/* Bulk select checkbox */}
              <th className="py-3 px-4 w-10">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={onToggleSelectAll}
                  className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                />
              </th>

              {/* Prediction #ID */}
              <th
                onClick={() => handleHeaderSort('id')}
                className="py-3 px-4 cursor-pointer hover:text-gray-900 select-none"
              >
                <div className="inline-flex items-center gap-1">
                  <span>Pred #</span>
                  {renderSortArrow('id')}
                </div>
              </th>

              {/* Target Product */}
              <th className="py-3 px-4">Product</th>

              {/* ML Demand Forecast */}
              <th
                onClick={() => handleHeaderSort('demand_prediction')}
                className="py-3 px-4 cursor-pointer hover:text-gray-900 select-none"
              >
                <div className="inline-flex items-center gap-1">
                  <span>Predicted Demand</span>
                  {renderSortArrow('demand_prediction')}
                </div>
              </th>

              {/* Recommended Restock Order */}
              <th
                onClick={() => handleHeaderSort('order_suggestion')}
                className="py-3 px-4 cursor-pointer hover:text-gray-900 select-none"
              >
                <div className="inline-flex items-center gap-1">
                  <span>Order Suggestion</span>
                  {renderSortArrow('order_suggestion')}
                </div>
              </th>

              {/* Action Status Badge */}
              <th className="py-3 px-4">Status</th>

              {/* Target Prediction Date */}
              <th
                onClick={() => handleHeaderSort('target_timing')}
                className="py-3 px-4 cursor-pointer hover:text-gray-900 select-none"
              >
                <div className="inline-flex items-center gap-1">
                  <span>Target Date</span>
                  {renderSortArrow('target_timing')}
                </div>
              </th>

              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-100 text-sm">
            {predictions.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-gray-400 text-sm">
                  No order prediction records match your current filter.
                </td>
              </tr>
            ) : (
              predictions.map((op, idx) => {
                const isSelected = selectedIds.includes(op.id);
                const demand = Number(op.demand_prediction || 0);
                const orderQty = Number(op.order_suggestion || 0);
                const needsRestock = orderQty > 0;

                // Safely extract product ID & name whether serializer returns nested object or flat ID
                const prodObj =
                  op.product_obj || (typeof op.product === 'object' ? op.product : null);
                const prodId = prodObj?.id ?? op.product;
                const prodName = prodObj?.name || op.product_name || `Product #${prodId}`;

                // Insert a date separator banner whenever target_timing changes between rows
                const currentDay = op.target_timing || 'unknown';
                const prevDay = idx > 0 ? predictions[idx - 1].target_timing || 'unknown' : null;
                const isNewDay = showDateSeparators && currentDay !== prevDay;
                const dayStats = dailyTotals[currentDay];

                return (
                  <Fragment key={op.id}>
                    {/* Full-width Target Date Banner */}
                    {isNewDay && (
                      <tr className="bg-indigo-50/70 border-y border-indigo-100">
                        <td colSpan={8} className="py-2 px-4">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-indigo-800 tracking-wide">
                              🎯 Target Date: {formatTargetDate(op.target_timing)}
                            </span>
                            <span className="font-semibold text-indigo-700">
                              {dayStats.count} {dayStats.count === 1 ? 'SKU' : 'SKUs'}
                            </span>
                          </div>
                        </td>
                      </tr>
                    )}

                    {/* Standard Prediction Row */}
                    <tr
                      className={`transition-colors ${
                        isSelected ? 'bg-indigo-50/50' : 'hover:bg-gray-50'
                      }`}
                    >
                      {/* Row selection checkbox */}
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => onToggleSelect(op.id)}
                          className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                        />
                      </td>

                      {/* Record #ID */}
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-gray-600">
                        #{op.id}
                      </td>

                      {/* Product Name + direct link to manage stock */}
                      <td className="py-3 px-4 font-medium text-gray-900 whitespace-nowrap">
                        {prodId ? (
                          <Link to={`/products/${prodId}`} className="hover:text-indigo-600">
                            {prodName}{' '}
                            <span className="text-xs font-normal text-gray-400">#{prodId}</span>
                          </Link>
                        ) : (
                          <span className="text-gray-400 italic">Unknown Product</span>
                        )}
                      </td>

                      {/* Predicted Demand */}
                      <td className="py-3 px-4 text-gray-700 font-semibold">
                        {demand} units
                      </td>

                      {/* Suggested Order Quantity */}
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-0.5 text-xs font-bold rounded-full border ${
                            needsRestock
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {needsRestock ? `+${orderQty} units` : '0 units'}
                        </span>
                      </td>

                      {/* Restock vs Sufficient Pill */}
                      <td className=" px-4 whitespace-nowrap">
                        {needsRestock ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                            Restock Needed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Stock Sufficient
                          </span>
                        )}
                      </td>

                      {/* Target Date (DD/MM/YYYY) */}
                      <td className="py-3 px-4 text-xs font-mono text-gray-600 whitespace-nowrap">
                        {op.target_timing
                          ? new Date(op.target_timing).toLocaleDateString('en-GB')
                          : 'N/A'}
                      </td>

                      {/*  Delete Action */}
                      <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onDeleteClick(op.id)}
                          className="text-xs font-medium text-rose-600 hover:text-rose-800 cursor-pointer"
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
