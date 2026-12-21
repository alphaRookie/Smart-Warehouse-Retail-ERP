import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import API from '../../api/axios';

const PRESET_DAYS = [7, 14, 30, 90];

// consistent dot colors, default hints & card badges for the 4 K-Means catalog strategy tribes
const CLUSTER_STYLES = {
  'Star Winners': {
    color: '#10b981', // emerald-500
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    activeRing: 'border-emerald-500 ring-1 ring-emerald-500 bg-emerald-50/40',
    defaultHint: 'High demand & high profit — protect stock and keep prime shelf spots',
  },
  'Traffic Drivers': {
    color: '#3b82f6', // blue-500
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    activeRing: 'border-blue-500 ring-1 ring-blue-500 bg-blue-50/40',
    defaultHint: 'Sells fast at thin margins — bundle with higher-margin items',
  },
  'Niche Gems': {
    color: '#8b5cf6', // violet-500
    badge: 'bg-violet-50 text-violet-700 border-violet-200',
    activeRing: 'border-violet-500 ring-1 ring-violet-500 bg-violet-50/40',
    defaultHint: 'Strong profit per sale — boost visibility to grow volume',
  },
  'Dead Weight': {
    color: '#f43f5e', // rose-500
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    activeRing: 'border-rose-500 ring-1 ring-rose-500 bg-rose-50/40',
    defaultHint: 'Low volume & weak profit — reduce reorder quantities or discount',
  },
};

const TRIBE_ORDER = ['Star Winners', 'Traffic Drivers', 'Niche Gems', 'Dead Weight'];

export default function ProductSegmentationAnalytic() {
  const [clusterData, setClusterData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // shared top filter bar states
  const [days, setDays] = useState(30);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [weatherType, setWeatherType] = useState('');
  const [category, setCategory] = useState('');

  // active tribe filter when manager clicks one of the 4 strategy cards
  const [selectedTribe, setSelectedTribe] = useState('');

  // fetch K-Means product clusters using current date & category filters
  const fetchSegmentationData = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const params = {};
      if (startDate && endDate) {
        params.start_date = startDate;
        params.end_date = endDate;
      } else {
        params.days = days;
      }

      if (weatherType) params.weather_type = weatherType;
      if (category) params.category = category;

      const res = await API.get('/inventory/analytics/product-clusters', { params });
      setClusterData(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load product strategy clusters.');
    } finally {
      setLoading(false);
    }
  }, [days, startDate, endDate, weatherType, category]);

  useEffect(() => {
    fetchSegmentationData();
  }, [fetchSegmentationData]);

  const clusterSummary = clusterData?.cluster_summary || [];
  const productDots = clusterData?.product_dots || [];

  // group product dots by cluster_label so Recharts plots 4 color-coded Scatter series
  const dotsByTribe = useMemo(() => {
    const grouped = {
      'Star Winners': [],
      'Traffic Drivers': [],
      'Niche Gems': [],
      'Dead Weight': [],
    };
    productDots.forEach((p) => {
      if (grouped[p.cluster_label]) {
        grouped[p.cluster_label].push(p);
      }
    });
    return grouped;
  }, [productDots]);

  // always render all 4 strategy tribes in fixed order, filling 0s when a bucket has no SKUs
  const orderedSummary = useMemo(() => {
    const summaryByLabel = Object.fromEntries(
      clusterSummary.map((item) => [item.label, item])
    );

    return TRIBE_ORDER.map(
      (label) =>
        summaryByLabel[label] || {
          label,
          count: 0,
          avg_units: 0,
          avg_profit: 0,
          action_hint: CLUSTER_STYLES[label].defaultHint,
        }
    );
  }, [clusterSummary]);

  // filter right-side SKU table if a tribe card is clicked; sort highest profit first
  const visibleProducts = useMemo(() => {
    const list = selectedTribe
      ? productDots.filter((p) => p.cluster_label === selectedTribe)
      : productDots;
    return [...list].sort((a, b) => b.total_profit - a.total_profit);
  }, [productDots, selectedTribe]);

  // clicking a preset button clears custom calendar dates
  const handlePresetClick = (preset) => {
    setDays(preset);
    setStartDate('');
    setEndDate('');
  };

  // reset all top filters back to default 30-day window
  const handleResetFilters = () => {
    setDays(30);
    setStartDate('');
    setEndDate('');
    setWeatherType('');
    setCategory('');
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-8">
      {/* Page Header & Refresh Button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            K-Means Product Strategy Clusters
          </h1>
          {clusterData && (
            <p className="text-sm text-gray-500">
              Analyzing <span className="font-medium">{clusterData.start_date}</span> to{' '}
              <span className="font-medium">{clusterData.end_date}</span>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={fetchSegmentationData}
          disabled={loading}
          className="px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
        >
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {/* Top Filter Bar */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">
            Quick Range
          </label>
          <div className="inline-flex rounded-lg border border-gray-200 overflow-hidden">
            {PRESET_DAYS.map((preset) => {
              const active = !startDate && !endDate && days === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handlePresetClick(preset)}
                  className={`px-3 py-1.5 text-sm font-medium transition cursor-pointer ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  {preset}D
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">
            Start Date
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">
            End Date
          </label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">
            Weather Type
          </label>
          <select
            value={weatherType}
            onChange={(e) => setWeatherType(e.target.value)}
            className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Weather Types</option>
            <option value="HEAT_BOOST">Heat-Responsive</option>
            <option value="COLD_BOOST">Cold-Responsive</option>
            <option value="WEATHER_NEUTRAL">Weather-Neutral</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">
            Shelf Category
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Categories</option>
            <option value="PERISHABLE">Perishable Goods</option>
            <option value="NON_PERISHABLE">Non-Perishable Goods</option>
            <option value="FROZEN">Frozen Food</option>
            <option value="HAZMAT">Hazardous Materials</option>
          </select>
        </div>

        <button
          type="button"
          onClick={handleResetFilters}
          className="px-3 py-1.5 text-sm text-gray-600 hover:text-gray-900 underline cursor-pointer"
        >
          Reset
        </button>
      </div>

      {/* Error Alert Banner */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm">
          {error}
        </div>
      )}

      {/* K-Means Product Strategy Section */}
      <div className="space-y-5">
        <div>
          <p className="text-sm text-gray-500">
            Every active SKU grouped by <span className="font-medium text-gray-700">Units Sold</span>{' '}
            vs. <span className="font-medium text-gray-700">Net Profit</span> to guide restocking,
            bundling, and markdowns
          </p>
        </div>

        {/* 4 Clickable Strategy Tribe Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {orderedSummary.map((cluster) => {
            const style = CLUSTER_STYLES[cluster.label] || CLUSTER_STYLES['Dead Weight'];
            const isSelected = selectedTribe === cluster.label;

            return (
              <button
                key={cluster.label}
                type="button"
                onClick={() => setSelectedTribe(isSelected ? '' : cluster.label)}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                  isSelected
                    ? style.activeRing
                    : 'bg-white border-gray-200 hover:border-gray-300 shadow-xs'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2.5 py-0.5 text-xs font-bold rounded-full border ${style.badge}`}
                  >
                    {cluster.label}
                  </span>
                  <span className="text-lg font-bold text-gray-900">{cluster.count} SKUs</span>
                </div>
                <p className="text-xs text-gray-600 mt-2.5 leading-relaxed">
                  {cluster.action_hint}
                </p>
                <p className="text-[11px] font-mono text-gray-400 mt-2">
                  Avg: {cluster.avg_units} u · ${cluster.avg_profit.toFixed(2)} profit
                </p>
              </button>
            );
          })}
        </div>

        {/* 2-Column Grid: K-Means Scatter Plot (Left) + Actionable SKU Table (Right) */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* LEFT (6 cols): 2D K-Means Scatter Plot */}
          <div className="xl:col-span-6 bg-white p-6 rounded-xl shadow-sm border border-gray-200">
            <div className="mb-3">
              <h3 className="text-base font-semibold text-gray-900">Volume vs. Profit Map</h3>
              <p className="text-xs text-gray-500">
                Dashed crosshairs mark catalog averages ({clusterData?.avg_units_threshold ?? 0}{' '}
                units, ${clusterData?.avg_profit_threshold ?? 0} profit)
              </p>
            </div>

            {loading ? (
              <div className="h-80 flex items-center justify-center text-gray-400 text-sm">
                Running K-Means clustering...
              </div>
            ) : productDots.length === 0 ? (
              <div className="h-80 flex items-center justify-center text-gray-400 text-sm">
                No products available for clustering.
              </div>
            ) : (
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 15, right: 20, left: 0, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis
                      type="number"
                      dataKey="units_sold"
                      name="Units Sold"
                      tick={{ fontSize: 11 }}
                      stroke="#6b7280"
                      label={{
                        value: 'Units Sold',
                        position: 'insideBottom',
                        offset: -5,
                        fontSize: 11,
                      }}
                    />
                    <YAxis
                      type="number"
                      dataKey="total_profit"
                      name="Net Profit"
                      tickFormatter={(v) => `$${v}`}
                      tick={{ fontSize: 11 }}
                      stroke="#6b7280"
                    />
                    <ZAxis range={[65, 65]} />
                    <Tooltip content={<ClusterDotTooltip />} />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />

                    {/* Quadrant average reference lines */}
                    {clusterData?.avg_units_threshold > 0 && (
                      <ReferenceLine
                        x={clusterData.avg_units_threshold}
                        stroke="#9ca3af"
                        strokeDasharray="4 4"
                      />
                    )}
                    {clusterData?.avg_profit_threshold > 0 && (
                      <ReferenceLine
                        y={clusterData.avg_profit_threshold}
                        stroke="#9ca3af"
                        strokeDasharray="4 4"
                      />
                    )}

                    {TRIBE_ORDER.map((tribe) => (
                      <Scatter
                        key={tribe}
                        name={tribe}
                        data={dotsByTribe[tribe]}
                        fill={CLUSTER_STYLES[tribe].color}
                      />
                    ))}
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* RIGHT (6 cols): Product Strategy Action Table */}
          <div className="xl:col-span-6 bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-base font-semibold text-gray-900">
                  {selectedTribe
                    ? `${selectedTribe} (${visibleProducts.length})`
                    : `All Clustered Products (${visibleProducts.length})`}
                </h3>
                <p className="text-xs text-gray-500">
                  Click a strategy card above to filter · Click any product to adjust stock or
                  pricing
                </p>
              </div>
              {selectedTribe && (
                <button
                  type="button"
                  onClick={() => setSelectedTribe('')}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                >
                  Show All
                </button>
              )}
            </div>

            <div className="overflow-y-auto max-h-80 border border-gray-100 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-gray-50 sticky top-0 border-b border-gray-200 text-gray-500 uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Product</th>
                    <th className="py-2.5 px-3">Cluster</th>
                    <th className="py-2.5 px-3 text-right">Sold</th>
                    <th className="py-2.5 px-3 text-right">Profit</th>
                    <th className="py-2.5 px-3 text-right">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {visibleProducts.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-gray-400">
                        No products in this cluster.
                      </td>
                    </tr>
                  ) : (
                    visibleProducts.map((p) => {
                      const style = CLUSTER_STYLES[p.cluster_label] || CLUSTER_STYLES['Dead Weight'];
                      return (
                        <tr key={p.product_id} className="hover:bg-gray-50">
                          <td className="py-2.5 px-3 font-medium text-gray-900">
                            <Link
                              to={`/products/${p.product_id}`}
                              className="hover:text-indigo-600"
                            >
                              {p.name}
                            </Link>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${style.badge}`}
                            >
                              {p.cluster_label}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-gray-700">
                            {p.units_sold}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-emerald-700">
                            ${p.total_profit.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-gray-500">
                            {p.profit_margin_pct}%
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// custom hover tooltip for each product dot on the K-Means scatter plot
function ClusterDotTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const prod = payload[0].payload;
  const style = CLUSTER_STYLES[prod.cluster_label] || CLUSTER_STYLES['Dead Weight'];

  return (
    <div className="bg-white p-3 rounded-lg shadow-lg border border-gray-200 text-xs space-y-1.5 max-w-xs">
      <div className="flex items-center justify-between gap-2">
        <p className="font-bold text-gray-900">{prod.name}</p>
        <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${style.badge}`}>
          {prod.cluster_label}
        </span>
      </div>
      <p className="text-gray-600">
        Sold: <span className="font-semibold text-gray-900">{prod.units_sold} units</span> · Stock:{' '}
        <span className="font-semibold">{prod.current_stock}</span>
      </p>
      <p className="text-gray-600">
        Net Profit:{' '}
        <span className="font-bold text-emerald-600">${prod.total_profit.toFixed(2)}</span> (
        {prod.profit_margin_pct}% margin)
      </p>
      <p className="text-[11px] text-gray-500 pt-1 border-t border-gray-100">{prod.action_hint}</p>
    </div>
  );
}
