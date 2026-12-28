import { useState } from 'react';
import { Link } from 'react-router-dom';

// Map backend category enums to human-readable labels
const CATEGORY_LABEL = {
  PERISHABLE: 'Perishable Goods',
  NON_PERISHABLE: 'Non-Perishable Goods',
  FROZEN: 'Frozen Food',
  HAZMAT: 'Hazardous Materials',
};

export default function ShelfCard({ shelf, canManage, onEditClick, onDeleteClick }) {
  // Track whether >3 product pills on this card are expanded
  const [isExpanded, setIsExpanded] = useState(false);

  const current = Number(shelf.current_stock || 0);
  const max = Number(shelf.max_shelf_capacity || 0);
  const pctg = max > 0 ? Math.min(Math.round((current / max) * 100), 100) : 0;
  const remaining = Math.max(0, max - current);

  // Pick progress bar color based on how full the shelf is
  const barColor =
    pctg >= 85 ? 'bg-[#BB3544]' : pctg >= 50 ? 'bg-[#af7510]' : 'bg-[#1e905e]';

  const categoryText = CATEGORY_LABEL[shelf.category] || shelf.category;

  // Exclude soft-deleted, expired, and 0-qty history rows using nested alloc.product flags
  const activeItems = (shelf.product_allocations || []).filter(
    (a) => a.quantity > 0 && a.product && !a.product.is_deleted && !a.product.is_expired
  );
  const visibleItems = isExpanded ? activeItems : activeItems.slice(0, 3);

  return (
    <div className="erp-panel p-5 flex flex-col justify-between gap-4 hover:border-[var(--text-primary)]/40 transition-colors">
      {/* Top Row: Shelf ID + Category Pill */}
      <div className="space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <Link
              to={`/shelves/${shelf.id}`}
              className="text-[16px] font-semibold tracking-[-0.2px] text-[var(--text-primary)] hover:underline underline-offset-2 tabular-nums"
            >
              Shelf #{shelf.id}
            </Link>
          </div>

          <span className="inline-flex items-center px-2.5 py-0.5 text-[11px] font-semibold rounded-full border whitespace-nowrap bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-clear)]">
            {categoryText}
          </span>
        </div>

        {/* Capacity Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="text-[var(--text-muted)] font-medium">Capacity Load</span>
            <span className="font-semibold text-[var(--text-primary)] tabular-nums">
              {current} / {max} ({pctg}%)
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[var(--surface)] border border-[var(--hairline)] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${barColor}`}
              style={{ width: `${pctg}%` }}
            />
          </div>
        </div>

        {/* Active Product Pills capped at 3 to keep grid row heights balanced */}
        <div className="pt-0.5">
          {activeItems.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {visibleItems.map((item) => (
                <span
                  key={item.id}
                  title={`Product #${item.product.id}: ${item.product.name}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-full bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-clear)] tabular-nums"
                >
                  <span className="max-w-[130px] truncate">{item.product.name}</span>
                  <span className="opacity-40">|</span>
                  <span className="font-semibold text-[var(--text-primary)]">{item.quantity}</span>
                </span>
              ))}

              {activeItems.length > 3 && (
                <button
                  type="button"
                  onClick={() => setIsExpanded((prev) => !prev)}
                  className="erp-btn-ghost px-2 py-0.5 !text-[11px] !font-semibold rounded-full bg-[var(--surface)] border border-[var(--border-clear)] hover:bg-[var(--hairline)]/70"
                >
                  {isExpanded ? 'Show less' : `+${activeItems.length - 3} more`}
                </button>
              )}
            </div>
          ) : (
            <p className="text-xs italic text-[var(--text-muted)]">
              Empty shelf — ready for stock
            </p>
          )}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="pt-3 border-t border-[var(--hairline)] flex items-center justify-between text-xs">
        <Link
          to={`/shelves/${shelf.id}`}
          className="font-semibold text-[var(--text-primary)] hover:underline underline-offset-2"
        >
          Inspect Shelf →
        </Link>

        {canManage && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onEditClick(shelf)}
              className="erp-btn-ghost"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => onDeleteClick(shelf.id)}
              className="erp-btn-ghost !text-[#BB3544] hover:opacity-80"
            >
              Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
