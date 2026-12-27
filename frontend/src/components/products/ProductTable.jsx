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

  // golden-ratio hue spacing forces consecutive shelf IDs ~222 deg apart so pills never blend
  const getShelfPillStyle = (shelfId) => {
    const goldenRatio = 0.618033988749895;
    const hue = Math.round(((Number(shelfId) * goldenRatio) % 1) * 360);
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
  // Align numeric/currency headers & cells to the right for clean vertical scanning
  const isNumericCol = (key) => ['quantity', 'unit_cost', 'selling_price', 'margin'].includes(key);

  return (
    <div className="erp-panel overflow-hidden">
      <div
        tabIndex={0}
        aria-label="Products data table"
        className="overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--inverse-ground)]"
      >
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[var(--surface)] border-b-[1.5px] border-[var(--border-clear)] text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
              {/* Select all checkbox */}
              <th className="py-3 px-4 w-10">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={onToggleSelectAll}
                  className="rounded border-[var(--border-clear)] accent-[var(--inverse-ground)] cursor-pointer"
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
            {products.length === 0 ? (
              <tr>
                <td
                  colSpan={activeCols.length + 2}
                  className="py-12 text-center text-[var(--text-muted)] text-sm"
                >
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
                  // Dim row if soft-deleted; highlight with --action-fill tint when selected
                  <tr
                    key={prod.id}
                    className={`transition-colors ${
                      prod.is_deleted
                        ? 'bg-[var(--surface)]/40 text-[var(--text-muted)]'
                        : isSelected
                        ? 'bg-[var(--action-fill)]/20'
                        : 'hover:bg-[var(--surface)]/60'
                    }`}
                  >
                    {/* Row checkbox */}
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelect(prod.id)}
                        className="rounded border-[var(--border-clear)] accent-[var(--inverse-ground)] cursor-pointer"
                      />
                    </td>

                    {/* Product Name + Deleted status pill */}
                    {visibleColumns.includes('name') && (
                      <td className="py-3 px-4 font-semibold text-[var(--text-primary)]">
                        <Link
                          to={`/products/${prod.id}`}
                          className="hover:underline underline-offset-2"
                        >
                          {prod.name}
                        </Link>
                        {prod.is_deleted && (
                          <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full bg-[#FCEEF0] text-[#BB3544] border border-[#BB3544]/40">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#BB3544]" />
                            Deleted
                          </span>
                        )}
                      </td>
                    )}

                    {/* Weather Behavior */}
                    {visibleColumns.includes('type') && (
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-0.5 text-[11px] font-medium rounded-full bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--hairline)]">
                          {prod.type}
                        </span>
                      </td>
                    )}

                    {/* Shelf Allocations: show first 3 Golden-Ratio pills, expand rest with "+N more" */}
                    {visibleColumns.includes('shelves') && (
                      <td className="py-3 px-4 max-w-[260px]">
                        {allocations.length ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {visibleAllocations.map((a) => (
                              <span
                                key={a.shelf}
                                style={getShelfPillStyle(a.shelf)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-full border tabular-nums"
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
                                className="erp-btn-ghost px-2 py-0.5 !text-[11px] !font-semibold rounded-full bg-[var(--surface)] border border-[var(--border-clear)] hover:bg-[var(--hairline)]/70"
                              >
                                {isShelfExpanded ? 'Show less' : `+${allocations.length - 3} more`}
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs italic text-[var(--text-muted)]">Unassigned</span>
                        )}
                      </td>
                    )}

                    {/* Total Stock */}
                    {visibleColumns.includes('quantity') && (
                      <td className="py-3 px-4 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                        {prod.quantity}
                      </td>
                    )}

                    {/* Unit Cost */}
                    {visibleColumns.includes('unit_cost') && (
                      <td className="py-3 px-4 text-right text-[var(--text-secondary)] tabular-nums">
                        ${Number(prod.unit_cost).toFixed(2)}
                      </td>
                    )}

                    {/* Selling Price */}
                    {visibleColumns.includes('selling_price') && (
                      <td className="py-3 px-4 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                        ${Number(prod.selling_price).toFixed(2)}
                      </td>
                    )}

                    {/* Profit Margin % */}
                    {visibleColumns.includes('margin') && (
                      <td className="py-3 px-4 text-right font-semibold text-[#1e905e] tabular-nums">
                        {calcMargin(prod)}
                      </td>
                    )}

                    {/* Expiration Date with leading status dot */}
                    {visibleColumns.includes('expire_date') && (
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-0.5 rounded-full border tabular-nums ${
                            prod.is_expired
                              ? 'bg-[#FCEEF0] text-[#BB3544] border-[#BB3544]/40'
                              : isExpiringSoon
                              ? 'bg-[#FFF6E5] text-[#af7510] border-[#af7510]/40'
                              : 'bg-[var(--surface)]/70 text-[var(--text-secondary)] border-[var(--hairline)]'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              prod.is_expired
                                ? 'bg-[#BB3544]'
                                : isExpiringSoon
                                ? 'bg-[#af7510]'
                                : 'bg-[#1e905e]'
                            }`}
                          />
                          {prod.expire_date}
                        </span>
                      </td>
                    )}

                    {/* Row Actions */}
                    <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                      <Link
                        to={`/products/${prod.id}`}
                        className="text-xs font-semibold text-[var(--text-primary)] hover:underline underline-offset-2"
                      >
                        View
                      </Link>

                      {canManage && !prod.is_deleted && (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditClick(prod)}
                            className="erp-btn-ghost"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteClick(prod.id)}
                            className="erp-btn-ghost !text-[#BB3544] hover:opacity-80"
                          >
                            Delete
                          </button>
                        </>
                      )}

                      {canManage && prod.is_deleted && onRestoreClick && (
                        <button
                          type="button"
                          onClick={() => onRestoreClick(prod.id)}
                          className="erp-btn-ghost !font-semibold !text-[#1e905e] hover:opacity-80"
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
