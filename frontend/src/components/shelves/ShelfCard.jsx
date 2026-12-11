import { useState } from 'react';
import { Link } from 'react-router-dom';

// Color-code category badges so storage zones are easy to tell apart
const CATEGORY_STYLES = {
  PERISHABLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  NON_PERISHABLE: 'bg-slate-100 text-slate-700 border-slate-200',
  FROZEN: 'bg-sky-50 text-sky-700 border-sky-200',
  HAZMAT: 'bg-amber-50 text-amber-800 border-amber-200',
};

export default function ShelfCard({ shelf, canManage, onEditClick, onDeleteClick }) {
  // Track whether the >3 product pills on this shelf card are expanded
  const [isExpanded, setIsExpanded] = useState(false);

  const current = Number(shelf.current_stock || 0);
  const max = Number(shelf.max_shelf_capacity || 0);
  const pctg = max > 0 ? Math.min(Math.round((current / max) * 100), 100) : 0;
  const remaining = Math.max(0, max - current);

  // Pick progress bar color based on how full the shelf is
  const getBarColor = (p) => {
    if (p >= 85) return 'bg-rose-500';   // Crowded / nearly full
    if (p >= 50) return 'bg-amber-500';  // Moderate load
    return 'bg-emerald-500';             // Plenty of space
  };

  // Only show active allocations with > 0 units (excludes soft-deleted 0-qty history)[cite: 1]
  const activeItems = (shelf.product_allocations || []).filter(
    (a) => a.quantity > 0 && !a.product_is_deleted
  );
  const visibleItems = isExpanded ? activeItems : activeItems.slice(0, 3);

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between space-y-4">
      {/* Top Row: Shelf ID + Category Badge */}
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <Link
              to={`/shelves/${shelf.id}`}
              className="text-base font-bold text-gray-900 hover:text-indigo-600"
            >
              Shelf #{shelf.id}
            </Link>
            <p className="text-xs text-gray-500 mt-0.5">
              {remaining} units free · {activeItems.length} active SKUs
            </p>
          </div>

          <span
            className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-full border ${
              CATEGORY_STYLES[shelf.category] || 'bg-gray-100 text-gray-700 border-gray-200'
            }`}
          >
            {shelf.category}
          </span>
        </div>

        {/* Capacity Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-gray-500 font-medium">Capacity Load</span>
            <span className="font-semibold text-gray-800">
              {current} / {max} ({pctg}%)
            </span>
          </div>
          <div className="w-full bg-gray-100 rounded-full h-2.5 overflow-hidden border border-gray-200/60">
            <div
              className={`h-full rounded-full transition-all ${getBarColor(pctg)}`}
              style={{ width: `${pctg}%` }}
            />
          </div>
        </div>

        {/* Active Product Pills (#id | qty) — same style as ProductTable */}
        <div className="pt-1">
          {activeItems.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {visibleItems.map((item) => (
                <span
                  key={item.id}
                  title={item.product.name} // hover shows full product name
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-gray-700 rounded-full border"
                >
                  <span>#{item.product.name}</span>
                  <span className="opacity-40">|</span>
                  <span className="font-semibold">{item.quantity}</span>
                </span>
              ))}

              {/* Expand/collapse button when shelf carries > 3 products */}
              {activeItems.length > 3 && (
                <button
                  type="button"
                  onClick={() => setIsExpanded((prev) => !prev)}
                  className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-300 cursor-pointer"
                >
                  {isExpanded ? 'Show less' : `+${activeItems.length - 3} more`}
                </button>
              )}
            </div>
          ) : (
            <p className="text-xs italic text-gray-400">Empty shelf — ready for stock</p>
          )}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
        <Link
          to={`/shelves/${shelf.id}`}
          className="font-semibold text-indigo-600 hover:text-indigo-800"
        >
          Inspect Shelf ➔
        </Link>

        {canManage && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onEditClick(shelf)}
              className="font-medium text-gray-600 hover:text-gray-900 cursor-pointer"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => onDeleteClick(shelf.id)}
              className="font-medium text-rose-600 hover:text-rose-800 cursor-pointer"
            >
              Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
