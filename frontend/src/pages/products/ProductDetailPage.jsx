import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import API from '../../api/axios';
import ProductForm from '../../components/products/ProductForm';
import { isManager, isSuperUser } from '../../utils/Permissions';

// Map backend weather enum to human-readable label & badge colors
const WEATHER_BADGE = {
  HEAT_BOOST: { label: 'Heat-Responsive', style: 'bg-orange-100 text-orange-800' },
  COLD_BOOST: { label: 'Cold-Responsive', style: 'bg-sky-100 text-sky-800' },
  WEATHER_NEUTRAL: { label: 'All-Weather', style: 'bg-slate-100 text-slate-700' },
};

export default function ProductDetailPage() {
  const { id } = useParams(); // Grabs dynamic :id from URL (e.g., /products/31)
  const [product, setProduct] = useState(null);
  const [isEditing, setIsEditing] = useState(false); // false = read-only inspector, true = edit form
  const [loading, setLoading] = useState(true);

  const canEdit = isManager() || isSuperUser();

  // Fetch single product details (ProductForm now self-fetches shelves when opened)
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
    return <div className="p-6 text-gray-500 font-medium">Loading product details...</div>;
  }
  if (!product) {
    return <div className="p-6 text-rose-600 font-medium">Product not found.</div>;
  }

  // Compute unit profit and profit margin % on the fly
  const unitCost = Number(product.unit_cost || 0);
  const sellingPrice = Number(product.selling_price || 0);
  const unitProfit = sellingPrice - unitCost;
  const marginPct = sellingPrice > 0 ? ((unitProfit / sellingPrice) * 100).toFixed(1) : '0.0';

  const weatherInfo = WEATHER_BADGE[product.type] || {
    label: product.type,
    style: 'bg-gray-100 text-gray-700',
  };

  const isExpiringSoon = !product.is_expired && product.shelf_life <= 7;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Top Breadcrumb Navigation */}
      <div className="flex items-center justify-between">
        <Link
          to="/products"
          className="inline-flex items-center text-sm font-medium text-indigo-600 hover:text-indigo-800 transition-colors"
        >
          く Back to Product List
        </Link>
        <span className="text-xs font-mono text-gray-400">SKU ID: #{product.id}</span>
      </div>

      {/* Main Header Card */}
      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-gray-900">{product.name}</h1>

            {/* Weather Behavior Badge */}
            <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full ${weatherInfo.style}`}>
              {weatherInfo.label}
            </span>

            {/* Freshness Status Badge */}
            <span
              className={`px-2.5 py-0.5 text-xs font-semibold rounded-full ${
                product.is_expired
                  ? 'bg-rose-100 text-rose-800'
                  : isExpiringSoon
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {product.is_expired
                ? 'Expired'
                : isExpiringSoon
                ? `Expiring Soon (${product.shelf_life}d)`
                : 'Fresh / Active'}
            </span>

            {product.is_deleted && (
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-gray-200 text-gray-700">
                Archived
              </span>
            )}
          </div>

          <p className="text-sm text-gray-500">
            Expiration Date: <span className="font-medium text-gray-800">{product.expire_date}</span>
          </p>
        </div>

        {/* Toggle Edit Mode Button (Managers & Superusers only) */}
        {canEdit && (
          <button
            type="button"
            onClick={() => setIsEditing((prev) => !prev)}
            className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors self-start sm:self-auto ${
              isEditing
                ? 'bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-300'
                : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm'
            }`}
          >
            {isEditing ? 'Cancel Edit' : 'Edit Product'}
          </button>
        )}
      </div>

      {/* Edit Mode vs Read-Only Inspector */}
      {isEditing && canEdit ? (
        <div className="bg-white border-2 border-indigo-500 rounded-xl p-6 shadow-md">
          <ProductForm initialData={product} onSuccess={handleUpdateSuccess} />
        </div>
      ) : (
        <>
          {/* 4-Card Financial & Stock KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
              <p className="text-xs font-semibold uppercase text-gray-400">Selling Price</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">${sellingPrice.toFixed(2)}</p>
              <p className="text-xs text-gray-500 mt-1">Cost: ${unitCost.toFixed(2)}</p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
              <p className="text-xs font-semibold uppercase text-gray-400">Profit Margin</p>
              <p className={`text-2xl font-bold mt-1 ${unitProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                {marginPct}%
              </p>
              <p className="text-xs text-gray-500 mt-1">${unitProfit.toFixed(2)} / unit</p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
              <p className="text-xs font-semibold uppercase text-gray-400">Total Stock</p>
              <p className="text-2xl font-bold text-indigo-600 mt-1">{product.quantity}</p>
              <p className="text-xs text-gray-500 mt-1">
                Across {product.shelf_allocations?.length || 0} shelf(s)
              </p>
            </div>

            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
              <p className="text-xs font-semibold uppercase text-gray-400">Shelf Life</p>
              <p
                className={`text-2xl font-bold mt-1 ${
                  product.is_expired
                    ? 'text-rose-600'
                    : isExpiringSoon
                    ? 'text-amber-600'
                    : 'text-gray-900'
                }`}
              >
                {product.shelf_life} days
              </p>
              <p className="text-xs text-gray-500 mt-1">Until {product.expire_date}</p>
            </div>
          </div>

          {/* Shelf Allocations Breakdown Card */}
          <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Shelf Allocations</h2>
                <p className="text-xs text-gray-500">
                  Sales drain stock sequentially starting from the lowest shelf ID
                </p>
              </div>
              <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700">
                {product.shelf_allocations?.length || 0} assigned
              </span>
            </div>

            {product.shelf_allocations?.length > 0 ? (
              <div className="divide-y divide-gray-100 border border-gray-200 rounded-lg overflow-hidden">
                {product.shelf_allocations.map((alloc) => (
                  <div
                    key={alloc.shelf}
                    className="p-3.5 bg-gray-50/70 hover:bg-gray-50 flex items-center justify-between text-sm transition-colors"
                  >
                    <Link
                      to={`/shelves/${alloc.shelf}`}
                      className="font-medium text-indigo-600 hover:text-indigo-800"
                    >
                      Shelf #{alloc.shelf} →
                    </Link>
                    <span className="font-bold text-gray-900">{alloc.quantity} units</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6 text-center border border-dashed border-gray-200 rounded-lg text-sm text-gray-500">
                No shelves assigned yet. Click <strong>Edit Product</strong> to allocate stock.
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
