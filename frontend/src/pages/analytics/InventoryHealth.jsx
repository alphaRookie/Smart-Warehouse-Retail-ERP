import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, } from 'recharts';
import API from '../../api/axios';

const DEAD_STOCK_THRESHOLD_PCTG = 10;

// Custom tooltip showing both units sold and total revenue
function BestSellerTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const product = payload[0].payload;

  return (
    <div className="bg-white px-3.5 py-2.5 rounded-lg shadow-md border border-gray-200 text-xs space-y-1">
      <p className="font-semibold text-gray-900">{product.name}</p>
      <p className="text-indigo-600 font-medium">
        Sold: <span className="font-semibold">{product.units_sold} units</span>
      </p>
      <p className="text-emerald-600 font-medium">
        Revenue:{' '}
        <span className="font-semibold">
          ${Number(product.revenue ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </span>
      </p>
    </div>
  );
}

export default function InventoryHealth({ filters }) {
  // Store the 3 lists returned by Django: top_products, dead_stock, shelf_utilization
  const [healthData, setHealthData] = useState({
    top_products: [],
    dead_stock: [],
    shelf_utilization: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedShelfId, setSelectedShelfId] = useState(null);

  // Re-fetch whenever the parent DashboardPage filter bar changes
  const fetchInventoryHealth = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await API.get('/inventory/analytics/inventory-health', { params: filters });
      setHealthData(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load shelf & product health.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchInventoryHealth();
  }, [fetchInventoryHealth]);

  // Color-code shelf capacity bars so crowded shelves stand out immediately
  const getBarColor = (pctg) => {
    if (pctg >= 85) return 'bg-rose-500';     // Nearly full
    if (pctg >= 50) return 'bg-amber-500';    // Moderate load
    return 'bg-emerald-500';                 // Plenty of room
  };

  // Color-code individual product stock levels (low stock = rose/amber, healthy = emerald)
  const getStockBarColor = (pctg) => {
    if (pctg <= 15) return 'bg-rose-500';     // Low stock alert
    if (pctg <= 40) return 'bg-amber-500';    // Getting low
    return 'bg-emerald-500';                 // Healthy stock
  };

  // Filter items below the 10% sell-through threshold if units_sold is provided
  const deadStockItems = healthData.dead_stock.filter((item) => {
    if (typeof item.units_sold !== 'number') return true;
    const totalStock = item.units_sold + item.current_stock;
    if (totalStock === 0) return false;
    const sellThroughPctg = (item.units_sold / totalStock) * 100;
    return sellThroughPctg < DEAD_STOCK_THRESHOLD_PCTG;
  });

  const selectedShelf =
    healthData.shelf_utilization.find((s) => s.shelf_id === selectedShelfId) || null;

  if (error) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Row 1: Top Best-Selling Products (Bar Chart) + Dead Stock Alert Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Sellers Chart */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Top Best-Selling Products</h2>
            <p className="text-sm text-gray-500">Ranked by total units sold in selected period</p>
          </div>

          {loading ? (
            <div className="h-64 flex items-center justify-center text-gray-400 text-sm">
              Loading top products...
            </div>
          ) : healthData.top_products.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-gray-400 text-sm">
              No product sales in this period.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={healthData.top_products}
                  layout="vertical"
                  margin={{ top: 5, right: 20, left: 20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis type="number" tick={{ fontSize: 12 }} stroke="#6b7280" />
                  <YAxis
                    dataKey="name"
                    type="category"
                    width={110}
                    tick={{ fontSize: 12 }}
                    stroke="#6b7280"
                  />
                  <Tooltip content={<BestSellerTooltip />} />
                  <Bar dataKey="units_sold" name="Units Sold" fill="#4f46e5" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Dead Stock List (< 10% of total stock sold) */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Dead-Stock Items</h2>
              <p className="text-sm text-gray-500">
                Active stock with less than {DEAD_STOCK_THRESHOLD_PCTG}% sold in selected period
              </p>
            </div>
            <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-100 text-amber-800">
              {deadStockItems.length} stagnant
            </span>
          </div>

          {loading ? (
            <div className="h-64 flex items-center justify-center text-gray-400 text-sm">
              Checking stagnant inventory...
            </div>
          ) : deadStockItems.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-emerald-600 text-sm font-medium">
              Zero dead stock — all items meet the {DEAD_STOCK_THRESHOLD_PCTG}% sell-through threshold!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase">
                    <th className="py-2.5">Product</th>
                    <th className="py-2.5 text-right">Sold / Total</th>
                    <th className="py-2.5 text-right">Unsold Stock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {deadStockItems.map((item) => {
                    const hasSoldData = typeof item.units_sold === 'number';
                    const totalStock = hasSoldData
                      ? item.units_sold + item.current_stock
                      : item.current_stock;
                    const sellThroughPctg =
                      hasSoldData && totalStock > 0
                        ? ((item.units_sold / totalStock) * 100).toFixed(1)
                        : '0.0';

                    return (
                      <tr key={item.product_id} className="hover:bg-gray-50">
                        <td className="py-2.5 font-medium text-gray-800">{item.name}</td>
                        <td className="py-2.5 text-right text-gray-500 text-xs">
                          {hasSoldData ? (
                            <>
                              {item.units_sold}/{totalStock} ({sellThroughPctg}%)
                            </>
                          ) : (
                            '0% sold'
                          )}
                        </td>
                        <td className="py-2.5 text-right text-amber-700 font-semibold">
                          {item.current_stock} units
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Clickable Shelf Capacity & Utilization + Inline Product Drill-Down */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Shelf Capacity & Utilization</h2>
            <p className="text-sm text-gray-500">
              Click any shelf to inspect the products carried and remaining stock levels
            </p>
          </div>
          {selectedShelf && (
            <button
              type="button"
              onClick={() => setSelectedShelfId(null)}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
            >
              Close shelf details
            </button>
          )}
        </div>

        {loading ? (
          <div className="py-10 text-center text-gray-400 text-sm">Loading shelf usage...</div>
        ) : healthData.shelf_utilization.length === 0 ? (
          <div className="py-10 text-center text-gray-400 text-sm">No shelves configured yet.</div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {healthData.shelf_utilization.map((shelf) => {
                const isSelected = shelf.shelf_id === selectedShelfId;
                return (
                  <button
                    key={shelf.shelf_id}
                    type="button"
                    onClick={() =>
                      setSelectedShelfId((prev) =>
                        prev === shelf.shelf_id ? null : shelf.shelf_id
                      )
                    }
                    className={`text-left p-4 rounded-lg border transition-all space-y-2 ${
                      isSelected
                        ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-indigo-50/30'
                        : 'border-gray-200 bg-gray-50/50 hover:border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Link
                        to={`/products/${shelf.shelf_id}`}
                        className="text-sm font-semibold text-gray-800 hover:text-indigo-600"
                      >
                        Shelf #{shelf.shelf_id}
                      </Link>
                      <span className="text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium">
                        {shelf.category}
                      </span>
                    </div>

                    {/* Visual Capacity Progress Bar */}
                    <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
                      <div
                        className={`h-2.5 rounded-full transition-all ${getBarColor(shelf.utilization_pctg)}`}
                        style={{ width: `${Math.min(shelf.utilization_pctg, 100)}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs text-gray-500">
                      <span>
                        {shelf.total_items} / {shelf.max_capacity} items ({shelf.utilization_pctg}%)
                      </span>
                      <span className="font-medium text-indigo-600">
                        {shelf.distinct_products} SKUs {isSelected ? '▲' : '▼'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Expandable Product Breakdown for the Selected Shelf */}
            {selectedShelf && (
              <div className="mt-6 pt-5 border-t border-gray-200">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-gray-900">
                      Shelf #{selectedShelf.shelf_id} — Products ({selectedShelf.category})
                    </h3>
                    <p className="text-xs text-gray-500">
                      {selectedShelf.total_items} of {selectedShelf.max_capacity} capacity used across{' '}
                      {selectedShelf.distinct_products} SKUs
                    </p>
                  </div>
                </div>

                {!selectedShelf.products || selectedShelf.products.length === 0 ? (
                  <div className="p-4 rounded-lg bg-gray-50 border border-dashed border-gray-200 text-xs text-gray-500 text-center">
                    No product breakdown returned for this shelf yet
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {selectedShelf.products.map((prod) => {
                      const targetStock = prod.max_stock || selectedShelf.max_capacity || 100;
                      const stockPctg = Math.min(
                        Math.round((prod.current_stock / targetStock) * 100),
                        100
                      );

                      return (
                        <div
                          key={prod.product_id}
                          className="p-3.5 rounded-lg border border-gray-200 bg-white space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <Link
                                to={`/products/${prod.product_id}`}
                                className="text-sm font-semibold text-gray-800 hover:text-indigo-600"
                              >
                                {prod.name}
                              </Link>
                              {prod.sku && (
                                <p className="text-[11px] text-gray-400">SKU: {prod.sku}</p>
                              )}
                            </div>
                            <span className="text-xs font-semibold text-gray-700 whitespace-nowrap">
                              {prod.current_stock} left
                            </span>
                          </div>

                          {/* Product Stock Level Progress Bar */}
                          <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden">
                            <div
                              className={`h-2 rounded-full transition-all ${getStockBarColor(stockPctg)}`}
                              style={{ width: `${stockPctg}%` }}
                            />
                          </div>

                          <div className="flex items-center justify-between text-xs text-gray-500">
                            <span>
                              {prod.current_stock} / {targetStock} units ({stockPctg}%)
                            </span>
                            {typeof prod.units_sold === 'number' && (
                              <span>{prod.units_sold} sold</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
