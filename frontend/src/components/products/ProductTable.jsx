import { useState } from 'react';
import { Link } from 'react-router-dom';

// Master list of all columns the user can toggle on or off
export const ALL_PRODUCT_COLUMNS = [
  { key: 'name', label: 'Product Name', sortable: true, defaultVisible: true },
  { key: 'type', label: 'Weather Behavior', sortable: true, defaultVisible: true },
  { key: 'shelves', label: 'Shelves', sortable: false, defaultVisible: true },
  { key: 'quantity', label: 'Total Stock', sortable: true, defaultVisible: true },
  { key: 'unit_cost', label: 'Unit Cost', sortable: true, defaultVisible: false },
  { key: 'selling_price', label: 'Selling Price', sortable: true, defaultVisible: true },
  { key: 'margin', label: 'Margin %', sortable: true, defaultVisible: true },
  { key: 'expire_date', label: 'Expiry Date', sortable: true, defaultVisible: true },
];

export default function ProductTable({
  products,
  visibleColumns,
  ordering,
  onSortChange,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onEditClick,
  onDeleteClick,
  onRestoreClick,
  canManage,
}) {
  // Track which product rows have their >3 shelf pills expanded
  const [expandedShelfRows, setExpandedShelfRows] = useState({});

  // Flip ascending ('quantity') <-> descending ('-quantity') when clicking a header
  const handleHeaderSort = (colKey) => {
    if (ordering === colKey) {
      onSortChange(`-${colKey}`);
    } else {
      onSortChange(colKey);
    }
  };

  // Compute profit margin % from selling_price and unit_cost
  const calcMargin = (prod) => {
    const cost = Number(prod.unit_cost || 0);
    const price = Number(prod.selling_price || 0);
    if (price <= 0) return '0.0%';
    return `${(((price - cost) / price) * 100).toFixed(1)}%`;
  };

  // Helper: turns any shelf ID into a unique, soft pastel pill color automatically 
  const getShelfPillStyle = (shelfId) => {
    const goldenRatio = 0.618033988749895; // Golden-ratio hue spacing: forces consecutive shelf IDs (1, 2, 3...) to jump ~222 deg apart
    const hue = Math.round(((Number(shelfId) * goldenRatio) % 1) * 360);
    // Alternate 3 contrast tiers so neighboring pills never blend together
    const tier = Number(shelfId) % 3;
    const bgLightness = [93, 89, 96][tier];
    const saturation = [85, 72, 95][tier];

    return {
      backgroundColor: `hsl(${hue}, ${saturation}%, ${bgLightness}%)`,
      color: `hsl(${hue}, 75%, 24%)`,
      borderColor: `hsl(${hue}, 60%, 76%)`,
    };
  };

  const allSelected = products.length > 0 && selectedIds.length === products.length;
  const activeCols = ALL_PRODUCT_COLUMNS.filter((c) => visibleColumns.includes(c.key));

  return (
    <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {/* Select all checkbox */}
              <th className="py-3 px-4 w-10">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={onToggleSelectAll}
                  className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                />
              </th>

              {/* Dynamic visible columns */}
              {activeCols.map((col) => {
                const isAsc = ordering === col.key;
                const isDesc = ordering === `-${col.key}`;

                return (
                  <th
                    key={col.key}
                    onClick={() => col.sortable && handleHeaderSort(col.key)}
                    className={`py-3 px-4 select-none ${
                      col.sortable ? 'cursor-pointer hover:text-gray-900' : ''
                    }`}
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>{col.label}</span>
                      {col.sortable && (
                        <span
                          className={`text-[11px] ${
                            isAsc || isDesc ? 'text-indigo-600 font-bold' : 'text-gray-400'
                          }`}
                        >
                          {isAsc ? '▲' : isDesc ? '▼' : '⇅'}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}

              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-100 text-sm">
            {products.length === 0 ? (
              <tr>
                <td colSpan={activeCols.length + 2} className="py-10 text-center text-gray-400 text-sm">
                  No products match your current search or filter.
                </td>
              </tr>
            ) : (
              products.map((prod) => {
                const isSelected = selectedIds.includes(prod.id);
                const isExpiringSoon = prod.shelf_life !== undefined && prod.shelf_life <= 7;
                const isShelfExpanded = Boolean(expandedShelfRows[prod.id]);
                const allocations = prod.shelf_allocations || [];
                const visibleAllocations = isShelfExpanded ? allocations : allocations.slice(0, 3);

                return (
                  // Dim row if soft-deleted
                  <tr
                    key={prod.id}
                    className={`transition-colors ${
                      prod.is_deleted
                        ? 'bg-rose-50/40 text-gray-400'
                        : isSelected
                        ? 'bg-indigo-50/50'
                        : 'hover:bg-gray-50'
                    }`}
                  >
                    {/* Row checkbox */}
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelect(prod.id)}
                        className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                      />
                    </td>

                    {/* Product Name + Deleted badge */}
                    {visibleColumns.includes('name') && (
                      <td className="py-3 px-4 font-medium text-gray-900">
                        <Link to={`/products/${prod.id}`} className="hover:text-indigo-600">
                          {prod.name}
                        </Link>
                        {prod.is_deleted && (
                          <span className="ml-2 px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded bg-rose-100 text-rose-700">
                            Deleted
                          </span>
                        )}
                      </td>
                    )}

                    {/* Weather Behavior */}
                    {visibleColumns.includes('type') && (
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-slate-100 text-slate-700">
                          {prod.type}
                        </span>
                      </td>
                    )}

                    {/* Shelf Allocations: show first 3 pills, expand rest with "+N more" */}
                    {visibleColumns.includes('shelves') && (
                      <td className="py-3 px-4 max-w-[260px]">
                        {allocations.length ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {visibleAllocations.map((a) => (
                              <span
                                key={a.shelf}
                                style={getShelfPillStyle(a.shelf)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-full border"
                              >
                                <span>#{a.shelf}</span>
                                <span className="opacity-40">|</span>
                                <span className="font-semibold">{a.quantity}</span>
                              </span>
                            ))}

                            {/* Toggle button when product is spread across > 3 shelves */}
                            {allocations.length > 3 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedShelfRows((prev) => ({
                                    ...prev,
                                    [prod.id]: !prev[prod.id],
                                  }))
                                }
                                className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-300 cursor-pointer"
                              >
                                {isShelfExpanded ? 'Show less' : `+${allocations.length - 3} more`}
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs italic text-gray-400">Unassigned</span>
                        )}
                      </td>
                    )}

                    {/* Total Stock */}
                    {visibleColumns.includes('quantity') && (
                      <td className="py-3 px-4 font-semibold text-gray-800">{prod.quantity}</td>
                    )}

                    {/* Unit Cost */}
                    {visibleColumns.includes('unit_cost') && (
                      <td className="py-3 px-4 text-gray-600">
                        ${Number(prod.unit_cost).toFixed(2)}
                      </td>
                    )}

                    {/* Selling Price */}
                    {visibleColumns.includes('selling_price') && (
                      <td className="py-3 px-4 font-medium text-gray-900">
                        ${Number(prod.selling_price).toFixed(2)}
                      </td>
                    )}

                    {/* Profit Margin % */}
                    {visibleColumns.includes('margin') && (
                      <td className="py-3 px-4 text-emerald-600 font-medium">
                        {calcMargin(prod)}
                      </td>
                    )}

                    {/* Expiration Date */}
                    {visibleColumns.includes('expire_date') && (
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs font-medium px-2 py-0.5 rounded ${
                            prod.is_expired
                              ? 'bg-rose-100 text-rose-700'
                              : isExpiringSoon
                              ? 'bg-amber-100 text-amber-800'
                              : 'text-gray-600'
                          }`}
                        >
                          {prod.expire_date}
                        </span>
                      </td>
                    )}

                    {/* Row Actions */}
                    <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                      <Link
                        to={`/products/${prod.id}`}
                        className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
                      >
                        View
                      </Link>

                      {canManage && !prod.is_deleted && (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditClick(prod)}
                            className="text-xs font-medium text-gray-600 hover:text-gray-900"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteClick(prod.id)}
                            className="text-xs font-medium text-rose-600 hover:text-rose-800"
                          >
                            Delete
                          </button>
                        </>
                      )}

                      {canManage && prod.is_deleted && onRestoreClick && (
                        <button
                          type="button"
                          onClick={() => onRestoreClick(prod.id)}
                          className="text-xs font-medium text-emerald-600 hover:text-emerald-800"
                        >
                          Restore
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
