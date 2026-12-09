import { useState, useEffect, useCallback } from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, } from 'recharts';
import API from '../../api/axios';

// quick date buttons shown in the filter bar
const PRESET_DAYS = [7, 14, 30, 90];

export default function FinancialAnalytic() {
  // holds the 4 KPI card numbers + daily chart array from backend
  const [data, setData] = useState({ kpis: null, sales_trends: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // filter bar state (sent as query params to Django)
  const [days, setDays] = useState(30);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [weatherType, setWeatherType] = useState('');
  const [category, setCategory] = useState('');

  // fetch financial data whenever any filter changes
  const fetchFinancial = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const params = {};

      // if user picked custom calendar dates, use those; otherwise use preset days button
      if (startDate && endDate) {
        params.start_date = startDate;
        params.end_date = endDate;
      } else {
        params.days = days;
      }

      // only attach dropdown filters if user selected something
      if (weatherType) params.weather_type = weatherType;
      if (category) params.category = category;

      const res = await API.get('/inventory/analytics/financial', { params });
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load dashboard financial.');
    } finally {
      setLoading(false);
    }
  }, [days, startDate, endDate, weatherType, category]);

  // auto-run fetch on first load and whenever fetchFinancial updates
  useEffect(() => {
    fetchFinancial();
  }, [fetchFinancial]);

  // clicking a preset button (7D, 14D, etc.) clears custom calendar dates
  const handlePresetClick = (preset) => {
    setDays(preset);
    setStartDate('');
    setEndDate('');
  };

  // reset all filters back to default 30 days
  const handleResetFilters = () => {
    setDays(30);
    setStartDate('');
    setEndDate('');
    setWeatherType('');
    setCategory('');
  };

  // shortcut so JSX below stays cleaner
  const kpis = data.kpis;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header & manual refresh button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Financial Overview</h1>
          {kpis && (
            <p className="text-sm text-gray-500">
              Showing data from <span className="font-medium">{kpis.start_date}</span> to{' '}
              <span className="font-medium">{kpis.end_date}</span>
            </p>
          )}
        </div>
        <button
          onClick={fetchFinancial}
          disabled={loading}
          className="px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
        >
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 flex flex-wrap items-end gap-4">
        {/* Preset Days Buttons */}
        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">
            Quick Range
          </label>
          <div className="inline-flex rounded-lg border border-gray-200 overflow-hidden">
            {PRESET_DAYS.map((preset) => {
              // button looks active only if no custom dates are typed
              const active = !startDate && !endDate && days === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handlePresetClick(preset)}
                  className={`px-3 py-1.5 text-sm font-medium transition ${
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

        {/* Custom Start Date Picker */}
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

        {/* Custom End Date Picker */}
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

        {/* Weather Behavior Dropdown */}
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

        {/* Shelf Category Dropdown */}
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

        {/* Reset Button */}
        <button
          type="button"
          onClick={handleResetFilters}
          className="px-3 py-1.5 text-sm text-gray-600 hover:text-gray-900 underline"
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

      {/* 4 KPI Summary Cards (from data.kpis) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Total Revenue"
          value={kpis ? `$${kpis.total_revenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '—'}
          subtitle={kpis ? `${kpis.total_units_sold.toLocaleString()} units sold` : ''}
          accent="text-indigo-600"
        />
        <KpiCard
          title="Net Profit"
          value={kpis ? `$${kpis.total_profit.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '—'}
          subtitle={kpis ? `${kpis.profit_margin_pctg}% profit margin` : ''}
          accent="text-emerald-600"
        />
        <KpiCard
          title="Spoilage Saved"
          value={kpis ? `$${kpis.spoilage_saved_value.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '—'}
          subtitle="Sold before expired (alerted)"
          accent="text-sky-600"
        />
        <KpiCard
          title="Expired Loss"
          value={kpis ? `$${kpis.expired_loss_value.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '—'}
          subtitle="Unsold expired inventory"
          accent="text-rose-600"
        />
      </div>

      {/* Revenue vs Net Profit Trend Chart (from data.sales_trends) */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Revenue vs. Net Profit Trend</h2>
          <p className="text-sm text-gray-500">Daily gross sales and net profit margin over time</p>
        </div>

        {/* Show loading text, empty state, or the Recharts area graph */}
        {loading ? (
          <div className="h-80 flex items-center justify-center text-gray-400 text-sm">
            Loading chart data...
          </div>
        ) : data.sales_trends.length === 0 ? (
          <div className="h-80 flex items-center justify-center text-gray-400 text-sm">
            No sales recorded for the selected filters.
          </div>
        ) : (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.sales_trends} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                {/* Soft faded color fill under the chart lines */}
                <defs>
                  <linearGradient id="revGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="profitGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="date" tick={{ fontSize: 12 }} stroke="#6b7280" />
                <YAxis tick={{ fontSize: 12 }} stroke="#6b7280" />
                {/* Format hover tooltip numbers as $XX.XX */}
                <Tooltip
                  formatter={(value, name) => [`$${Number(value).toFixed(2)}`, name]}
                />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue"
                  stroke="#4f46e5"
                  strokeWidth={2}
                  fill="url(#revGradient)"
                />
                <Area
                  type="monotone"
                  dataKey="profit"
                  name="Net Profit"
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="url(#profitGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}

// Reusable card box for the 4 top KPI metrics
function KpiCard({ title, value, subtitle, accent }) {
  return (
    <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</p>
      <p className={`text-2xl font-bold mt-2 ${accent}`}>{value}</p>
      {subtitle && <p className="text-xs text-gray-400 mt-1">{subtitle}</p>}
    </div>
  );
}
