import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import API from '../../api/axios';
import ShelfForm from '../../components/shelves/ShelfForm';
import { isManager, isSuperUser } from '../../utils/Permissions';

// Map backend category enums to human-readable labels
const CATEGORY_LABEL = {
  PERISHABLE: 'Perishable Goods',
  NON_PERISHABLE: 'Non-Perishable Goods',
  FROZEN: 'Frozen Food',
  HAZMAT: 'Hazardous Materials',
};

export default function ShelfDetailPage() {
  const { id } = useParams(); // Grabs dynamic :id from URL (e.g., /shelves/3)
  const [shelf, setShelf] = useState(null);
  const [isEditing, setIsEditing] = useState(false); // false = read-only inspector, true = edit form
  const [loading, setLoading] = useState(true);

  const canEdit = isManager() || isSuperUser();

  // Fetch single shelf details whenever the URL :id changes
  const fetchShelf = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get(`/inventory/shelf/${id}`);
      setShelf(res.data);
    } catch (error) {
      console.error('Error loading shelf details:', error);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchShelf();
  }, [fetchShelf]);

  // Runs after ShelfForm saves PATCH: refresh data and exit edit mode
  const handleUpdateSuccess = async () => {
    await fetchShelf();
    setIsEditing(false);
  };

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-[var(--text-muted)]">
        Loading shelf details...
      </div>
    );
  }
  if (!shelf) {
    return (
      <div className="py-12 text-center text-sm font-medium text-[#BB3544]">
        Shelf not found.
      </div>
    );
  }

  // Capacity math for metrics and progress bar (guard against 0 max capacity)
  const current = Number(shelf.current_stock || 0);
  const max = Number(shelf.max_shelf_capacity || 0);
  const pctg = max > 0 ? Math.min(Math.round((current / max) * 100), 100) : 0;
  const remaining = Math.max(0, max - current);

  const barColor =
    pctg >= 85 ? 'bg-[#BB3544]' : pctg >= 50 ? 'bg-[#af7510]' : 'bg-[#1e905e]';
  const loadTextColor =
    pctg >= 85 ? 'text-[#BB3544]' : pctg >= 50 ? 'text-[#af7510]' : 'text-[#1e905e]';

  const categoryText = CATEGORY_LABEL[shelf.category] || shelf.category;

  // Filter out soft-deleted, expired, and 0-qty rows BEFORE rendering count/empty state
  const activeAllocations = (shelf.product_allocations || []).filter(
    (alloc) =>
      alloc.product && !alloc.product.is_deleted && !alloc.product.is_expired && alloc.quantity > 0
  );

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Top Breadcrumb Navigation */}
      <div className="flex items-center justify-between">
        <Link
          to="/shelves"
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.65}
            stroke="currentColor"
            className="w-[15px] h-[15px]"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          Back to Shelves
        </Link>
        <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)] tabular-nums">
          SHELF #{shelf.id}
        </span>
      </div>

      {/* Single unified panel so header, metrics, capacity bar, and products share borders */}
      <div className="erp-panel overflow-hidden">
        {/* Section 1: Header & Primary Action */}
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b-[1.5px] border-[var(--border-clear)]">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[24px] font-semibold tracking-[-0.8px] text-[var(--text-primary)] tabular-nums">
                Shelf #{shelf.id}
              </h1>

              {/* Storage Zone Pill */}
              <span className="inline-flex items-center px-2.5 py-0.5 text-[11px] font-semibold rounded-full border whitespace-nowrap bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-clear)]">
                {categoryText}
              </span>
            </div>
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={() => setIsEditing((prev) => !prev)}
              className={`${
                isEditing ? 'erp-btn-secondary' : 'erp-btn-primary'
              } self-start sm:self-auto`}
            >
              {isEditing ? 'Cancel Edit' : 'Edit Shelf'}
            </button>
          )}
        </div>

        {/* Conditional Body: Inline Edit Form OR Unified Read-Only Ledger */}
        {isEditing && canEdit ? (
          <div className="p-5 sm:p-6 bg-[var(--surface)]/40">
            <ShelfForm initialData={shelf} onSuccess={handleUpdateSuccess} />
          </div>
        ) : (
          <>
            {/* Section 2: Flat 4-Column Metric Strip separated by hairlines */}
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--hairline)] border-b-[1.5px] border-[var(--border-clear)]">
              <div className="p-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                  Current Stock
                </p>
                <p className="text-[24px] font-semibold tracking-[-0.6px] text-[var(--text-primary)] mt-1 tabular-nums">
                  {current}
                </p>
                <p className="text-[12px] text-[var(--text-muted)] mt-1 tabular-nums">
                  {activeAllocations.length} active {activeAllocations.length === 1 ? 'SKU' : 'SKUs'}
                </p>
              </div>

              <div className="p-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                  Max Capacity
                </p>
                <p className="text-[24px] font-semibold tracking-[-0.6px] text-[var(--text-primary)] mt-1 tabular-nums">
                  {max}
                </p>
                <p className="text-[12px] text-[var(--text-muted)] mt-1">Units limit</p>
              </div>

              <div className="p-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                  Free Space
                </p>
                <p className="text-[24px] font-semibold tracking-[-0.6px] text-[var(--text-primary)] mt-1 tabular-nums">
                  {remaining}
                </p>
                <p className="text-[12px] text-[var(--text-muted)] mt-1">Units available</p>
              </div>

              <div className="p-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                  Utilization
                </p>
                <p
                  className={`text-[24px] font-semibold tracking-[-0.6px] mt-1 tabular-nums ${loadTextColor}`}
                >
                  {pctg}%
                </p>
                <p className="text-[12px] text-[var(--text-muted)] mt-1 tabular-nums">
                  {current} / {max} used
                </p>
              </div>
            </div>

            {/* Flat Capacity Load Strip */}
            <div className="px-5 sm:px-6 py-4 border-b-[1.5px] border-[var(--border-clear)] space-y-2">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                  Capacity Load
                </span>
                <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                  {current} / {max} units ({pctg}%)
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-[var(--surface)] border border-[var(--hairline)] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${barColor}`}
                  style={{ width: `${pctg}%` }}
                />
              </div>
            </div>

            {/* Section 3: Allocated Products Ledger */}
            <div>
              <div className="px-5 sm:px-6 py-3.5 bg-[var(--surface)] border-b-[1.5px] border-[var(--border-clear)] flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                    Allocated Products
                  </h2>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Active, non-expired products currently seated on this shelf
                  </p>
                </div>
                <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-[var(--workspace-bg)] text-[var(--text-secondary)] border border-[var(--border-clear)] tabular-nums">
                  {activeAllocations.length} assigned
                </span>
              </div>

              {activeAllocations.length > 0 ? (
                <div className="divide-y divide-[var(--hairline)]">
                  {activeAllocations.map((alloc) => (
                    <div
                      key={alloc.id}
                      className="px-5 sm:px-6 py-3.5 flex items-center justify-between text-[13.5px] hover:bg-[var(--surface)]/60 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-full bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-clear)] tabular-nums shrink-0">
                          #{alloc.product.id}
                        </span>
                        <Link
                          to={`/products/${alloc.product.id}`}
                          className="font-semibold text-[var(--text-primary)] hover:underline underline-offset-2 truncate"
                        >
                          {alloc.product.name} →
                        </Link>
                      </div>
                      <span className="font-semibold text-[var(--text-primary)] tabular-nums shrink-0 ml-3">
                        {alloc.quantity} {alloc.quantity === 1 ? 'unit' : 'units'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="px-6 py-8 text-center text-[13px] text-[var(--text-muted)]">
                  No active products allocated on this shelf yet.
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
