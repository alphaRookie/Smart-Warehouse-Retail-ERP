import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import API from '../../api/axios';
import ProductForm from '../../components/products/ProductForm';
import { isManager, isSuperUser } from '../../utils/Permissions';

// Map backend weather enum to human-readable label (aligned with ProductsPage)
const WEATHER_LABEL = {
  HEAT_BOOST: 'Heat-Responsive',
  COLD_BOOST: 'Cold-Responsive',
  WEATHER_NEUTRAL: 'Weather-Neutral',
};

// deterministic golden-ratio hue hashing so each shelf ID keeps a distinct pill color
const getShelfPillStyle = (shelfId) => {
  const hue = Math.round(((Number(shelfId) * 0.618033988749895) % 1) * 360);
  const tier = Number(shelfId) % 3;
  return {
    backgroundColor: `hsl(${hue}, ${[85, 72, 95][tier]}%, ${[93, 89, 96][tier]}%)`,
    color: `hsl(${hue}, 75%, 24%)`,
    borderColor: `hsl(${hue}, 60%, 76%)`,
  };
};

export default function ProductDetailPage() {
  const { id } = useParams(); // Grabs dynamic :id from URL (e.g., /products/31)
  const [product, setProduct] = useState(null);
  const [isEditing, setIsEditing] = useState(false); // false = read-only inspector, true = edit form
  const [loading, setLoading] = useState(true);

  const canEdit = isManager() || isSuperUser();

  // Fetch single product details (ProductForm self-fetches shelves when opened)
  const fetchProduct = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get(`/inventory/product/${id}`);
      setProduct(res.data);
    } catch (error) {
      console.error('Error loading product details:', error);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchProduct();
  }, [fetchProduct]);

  // Runs after ProductForm saves PATCH: refresh data and exit edit mode
  const handleUpdateSuccess = async () => {
    await fetchProduct();
    setIsEditing(false);
  };

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-[var(--text-muted)]">
        Loading product details...
      </div>
    );
  }
  if (!product) {
    return (
      <div className="py-12 text-center text-sm font-medium text-[#BB3544]">
        Product not found.
      </div>
    );
  }

  // Compute unit profit and gross margin % on the fly (guard against $0 selling price)
  const unitCost = Number(product.unit_cost || 0);
  const sellingPrice = Number(product.selling_price || 0);
  const unitProfit = sellingPrice - unitCost;
  const marginPct = sellingPrice > 0 ? ((unitProfit / sellingPrice) * 100).toFixed(1) : '0.0';

  const weatherText = WEATHER_LABEL[product.type] || product.type;
  const isExpiringSoon = !product.is_expired && product.shelf_life <= 7;
  const allocations = product.shelf_allocations || [];

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Top Breadcrumb Navigation */}
      <div className="flex items-center justify-between">
        <Link
          to="/products"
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
          Back to Products
        </Link>
        <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)] tabular-nums">
          SKU #{product.id}
        </span>
      </div>

      {/* single unified .erp-panel sheet so header, metrics, and shelves share borders without fragmented mini-cards */}
      <div className="erp-panel overflow-hidden">
        {/* Section 1: Header & Primary Action */}
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b-[1.5px] border-[var(--border-clear)]">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[24px] font-semibold tracking-[-0.8px] text-[var(--text-primary)]">
                {product.name}
              </h1>

              {/* Weather Behavior Pill */}
              <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-clear)]">
                {weatherText}
              </span>

              {product.is_deleted && (
                <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-[var(--surface)] text-[var(--text-muted)] border border-[var(--border-clear)]">
                  Archived
                </span>
              )}
            </div>
          </div>

          {/* Toggle Edit Mode Button using .erp-btn-* recipes */}
          {canEdit && (
            <button
              type="button"
              onClick={() => setIsEditing((prev) => !prev)}
              className={`${
                isEditing ? 'erp-btn-secondary' : 'erp-btn-primary'
              } self-start sm:self-auto`}
            >
              {isEditing ? 'Cancel Edit' : 'Edit Product'}
            </button>
          )}
        </div>

        {/* Conditional Body: Inline Edit Form OR Unified Read-Only Ledger */}
        {isEditing && canEdit ? (
          <div className="p-5 sm:p-6 bg-[var(--surface)]/40">
            <ProductForm initialData={product} onSuccess={handleUpdateSuccess} />
          </div>
        ) : (
          <>
            {/* Section 2: Flat 4-Column Metric Strip separated by hairlines */}
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--hairline)] border-b-[1.5px] border-[var(--border-clear)]">
              <div className="p-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                  Selling Price
                </p>
                <p className="text-[24px] font-semibold tracking-[-0.6px] text-[var(--text-primary)] mt-1 tabular-nums">
                  ${sellingPrice.toFixed(2)}
                </p>
                <p className="text-[12px] text-[var(--text-muted)] mt-1 tabular-nums">
                  Unit Cost: ${unitCost.toFixed(2)}
                </p>
              </div>

              <div className="p-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                  Profit Margin
                </p>
                <p
                  className={`text-[24px] font-semibold tracking-[-0.6px] mt-1 tabular-nums ${
                    unitProfit >= 0 ? 'text-[#1e905e]' : 'text-[#BB3544]'
                  }`}
                >
                  {marginPct}%
                </p>
                <p className="text-[12px] text-[var(--text-muted)] mt-1 tabular-nums">
                  ${unitProfit.toFixed(2)} / unit
                </p>
              </div>

              <div className="p-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                  Total Stock
                </p>
                <p className="text-[24px] font-semibold tracking-[-0.6px] text-[var(--text-primary)] mt-1 tabular-nums">
                  {product.quantity}
                </p>
                <p className="text-[12px] text-[var(--text-muted)] mt-1 tabular-nums">
                  Across {allocations.length} {allocations.length === 1 ? 'shelf' : 'shelves'}
                </p>
              </div>

              <div className="p-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                  Shelf Life
                </p>
                <p
                  className={`text-[24px] font-semibold tracking-[-0.6px] mt-1 tabular-nums ${
                    product.is_expired
                      ? 'text-[#BB3544]'
                      : isExpiringSoon
                      ? 'text-[#af7510]'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  {product.shelf_life}d
                </p>
                <p className="text-[12px] text-[var(--text-muted)] mt-1 tabular-nums">
                  Until {product.expire_date}
                </p>
              </div>
            </div>

            {/* Section 3: Shelf Allocations Ledger */}
            <div>
              <div className="px-5 sm:px-6 py-3.5 bg-[var(--surface)] border-b-[1.5px] border-[var(--border-clear)] flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                    Shelf Allocations
                  </h2>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Sales drain stock sequentially starting from the lowest shelf ID
                  </p>
                </div>
                <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-[var(--workspace-bg)] text-[var(--text-secondary)] border border-[var(--border-clear)] tabular-nums">
                  {allocations.length} assigned
                </span>
              </div>

              {allocations.length > 0 ? (
                <div className="divide-y divide-[var(--hairline)]">
                  {allocations.map((alloc) => (
                    <div
                      key={alloc.shelf}
                      className="px-5 sm:px-6 py-3.5 flex items-center justify-between text-[13.5px] hover:bg-[var(--surface)]/60 transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          style={getShelfPillStyle(alloc.shelf)}
                          className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-full border tabular-nums"
                        >
                          #{alloc.shelf}
                        </span>
                        <Link
                          to={`/shelves/${alloc.shelf}`}
                          className="font-semibold text-[var(--text-primary)] hover:underline underline-offset-2"
                        >
                          Shelf #{alloc.shelf} →
                        </Link>
                      </div>
                      <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                        {alloc.quantity} units
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="px-6 py-8 text-center text-[13px] text-[var(--text-muted)]">
                  No shelves assigned yet. Click{' '}
                  <strong className="text-[var(--text-primary)]">Edit Product</strong> to allocate
                  stock.
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
