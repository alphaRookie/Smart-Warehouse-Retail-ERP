import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import API from '../../api/axios';

const ALL_HOURS = Array.from({ length: 24 }, (_, i) => i);
const STORAGE_START_HOUR_KEY = 'sales_perf_start_hour';
const STORAGE_END_HOUR_KEY = 'sales_perf_end_hour';
const STORAGE_PEAK_MODE_KEY = 'sales_perf_peak_mode';     // 'auto' | 'custom'
const STORAGE_PEAK_TARGET_KEY = 'sales_perf_peak_target'; // e.g. '30'

// turn local Date -> "YYYY-MM-DD" without UTC timezone shifting
function toISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// snap any date to its Monday..Sunday week boundaries
function getWeekBounds(dateObj) {
  const day = dateObj.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate() + diffToMon);
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
  return {
    start: toISODate(mon),
    end: toISODate(sun),
    monDate: mon,
    sunDate: sun,
  };
}

// format "2026-12-07" -> "07 Dec 2026"
function formatShortDate(isoStr) {
  const [y, m, d] = isoStr.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function SalesPerformanceAnalytic() {
  const [timingData, setTimingData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // default to current Mon-Sun week so all 7 weekdays start on equal footing
  const currentWeek = useMemo(() => getWeekBounds(new Date()), []);
  const [weekRange, setWeekRange] = useState({
    start: currentWeek.start,
    end: currentWeek.end,
  });

  // optional product filters
  const [weatherType, setWeatherType] = useState('');
  const [category, setCategory] = useState('');

  // load saved From/To operating hours from localStorage so refresh remembers your shift window
  const [startHour, setStartHour] = useState(() => {
    const savedStart = Number(localStorage.getItem(STORAGE_START_HOUR_KEY));
    const savedEnd = Number(localStorage.getItem(STORAGE_END_HOUR_KEY));
    const validStart = Number.isInteger(savedStart) && savedStart >= 0 && savedStart <= 23 ? savedStart : 8;
    const validEnd = Number.isInteger(savedEnd) && savedEnd >= 0 && savedEnd <= 23 ? savedEnd : 20;
    return validStart <= validEnd ? validStart : 8;
  });

  const [endHour, setEndHour] = useState(() => {
    const savedStart = Number(localStorage.getItem(STORAGE_START_HOUR_KEY));
    const savedEnd = Number(localStorage.getItem(STORAGE_END_HOUR_KEY));
    const validStart = Number.isInteger(savedStart) && savedStart >= 0 && savedStart <= 23 ? savedStart : 8;
    const validEnd = Number.isInteger(savedEnd) && savedEnd >= 0 && savedEnd <= 23 ? savedEnd : 20;
    return validStart <= validEnd ? validEnd : 20;
  });

  // load tenant's preferred peak threshold mode ('auto' vs 'custom') & custom target from localStorage
  const [peakMode, setPeakMode] = useState(() => {
    const saved = localStorage.getItem(STORAGE_PEAK_MODE_KEY);
    return saved === 'custom' ? 'custom' : 'auto';
  });

  const [customPeakInput, setCustomPeakInput] = useState(() => {
    const saved = Number(localStorage.getItem(STORAGE_PEAK_TARGET_KEY));
    return Number.isFinite(saved) && saved >= 1 ? String(Math.round(saved)) : '30';
  });

  // controls the hidden gear popover next to the heatmap legend
  const [showPeakPopover, setShowPeakPopover] = useState(false);
  const peakPopoverRef = useRef(null);

  // tracks which weekday (0=Mon..6=Sun) and hour (0..23) are currently selected
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [selectedHour, setSelectedHour] = useState(startHour);

  // numeric custom target derived safely from input string (minimum 1 unit/hr)
  const customPeakTarget = useMemo(() => {
    const parsed = Number(customPeakInput);
    return Number.isFinite(parsed) && parsed >= 1 ? Math.round(parsed) : 1;
  }, [customPeakInput]);

  // persist From/To hours and Peak Threshold preferences in browser storage
  useEffect(() => {
    localStorage.setItem(STORAGE_START_HOUR_KEY, String(startHour));
  }, [startHour]);

  useEffect(() => {
    localStorage.setItem(STORAGE_END_HOUR_KEY, String(endHour));
  }, [endHour]);

  useEffect(() => {
    localStorage.setItem(STORAGE_PEAK_MODE_KEY, peakMode);
  }, [peakMode]);

  useEffect(() => {
    localStorage.setItem(STORAGE_PEAK_TARGET_KEY, String(customPeakTarget));
  }, [customPeakTarget]);

  // close peak calibration popover when user clicks outside
  useEffect(() => {
    if (!showPeakPopover) return;
    const handleOutsideClick = (e) => {
      if (peakPopoverRef.current && !peakPopoverRef.current.contains(e.target)) {
        setShowPeakPopover(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showPeakPopover]);

  // fetch hourly sales pattern data whenever selected week or dropdown filters change
  const fetchSalesTiming = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const params = {
        start_date: weekRange.start,
        end_date: weekRange.end,
      };
      if (weatherType) params.weather_type = weatherType;
      if (category) params.category = category;

      const res = await API.get('/inventory/analytics/sales-perf', { params });
      setTimingData(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load sales timing analytics.');
    } finally {
      setLoading(false);
    }
  }, [weekRange, weatherType, category]);

  useEffect(() => {
    fetchSalesTiming();
  }, [fetchSalesTiming]);

  const heatmapMatrix = timingData?.heatmap_matrix || [];
  const dayNames = timingData?.day_names || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const topProductsBySlot = timingData?.top_products_by_slot || {};

  // slice 0..23 down to your chosen From-To hour window
  const visibleHours = useMemo(() => {
    return ALL_HOURS.filter((h) => h >= startHour && h <= endHour);
  }, [startHour, endHour]);

  // keep selectedHour inside visibleHours if user narrows the From-To dropdowns
  useEffect(() => {
    if (visibleHours.length > 0 && !visibleHours.includes(selectedHour)) {
      setSelectedHour(visibleHours[0]);
    }
  }, [visibleHours, selectedHour]);

  // fast O(1) dictionary lookup for any "dayIdx-hour" cell
  const cellMap = useMemo(() => {
    const map = {};
    heatmapMatrix.forEach((cell) => {
      map[cell.slot_key] = cell;
    });
    return map;
  }, [heatmapMatrix]);

  // find busiest square inside visibleHours for Auto mode scaling & initial focus
  const { maxUnits, busiestDay, busiestHour } = useMemo(() => {
    let max = 0;
    let bestDay = 0;
    let bestHour = visibleHours[0] ?? 8;

    heatmapMatrix.forEach((cell) => {
      if (!visibleHours.includes(cell.hour)) return;
      if (cell.units_sold > max) {
        max = cell.units_sold;
        bestDay = cell.day_idx;
        bestHour = cell.hour;
      }
    });

    return { maxUnits: max, busiestDay: bestDay, busiestHour: bestHour };
  }, [heatmapMatrix, visibleHours]);

  // jump straight to the peak rush slot whenever new API data arrives
  useEffect(() => {
    if (heatmapMatrix.length > 0) {
      setSelectedDayIdx(busiestDay);
      setSelectedHour(busiestHour);
    }
  }, [heatmapMatrix, busiestDay, busiestHour]);

  // active peak ceiling: either tenant's custom units/hr target OR 75% of this week's busiest hour
  const peakThreshold = useMemo(() => {
    if (peakMode === 'custom') return customPeakTarget;
    return maxUnits > 0 ? Math.max(1, Math.ceil(maxUnits * 0.75)) : 0;
  }, [peakMode, customPeakTarget, maxUnits]);

  // build Hour-by-Hour Sales Curve bars matching the chosen weekday + From-To hour window
  const selectedDayBarData = useMemo(() => {
    return visibleHours.map((h) => {
      const cell = cellMap[`${selectedDayIdx}-${h}`] || {
        units_sold: 0,
        revenue: 0,
        order_count: 0,
      };
      return {
        hour: h,
        hour_label: `${String(h).padStart(2, '0')}:00`,
        units_sold: cell.units_sold,
        revenue: cell.revenue,
        order_count: cell.order_count,
      };
    });
  }, [visibleHours, cellMap, selectedDayIdx]);

  // sum total units & revenue across the chosen day's visible hours
  const selectedDayTotals = useMemo(() => {
    return selectedDayBarData.reduce(
      (acc, row) => ({
        units: acc.units + row.units_sold,
        revenue: acc.revenue + row.revenue,
      }),
      { units: 0, revenue: 0 }
    );
  }, [selectedDayBarData]);

  // lock BarChart Y-axis ceiling to the chosen target ceiling (expanding only if a bar exceeds it)
  const chartYCeiling = useMemo(() => {
    const dayMax = selectedDayBarData.reduce((m, r) => Math.max(m, r.units_sold), 0);
    if (peakMode === 'custom') {
      return Math.max(customPeakTarget, dayMax);
    }
    return Math.max(maxUnits, dayMax, 1);
  }, [peakMode, customPeakTarget, maxUnits, selectedDayBarData]);

  // shade each heatmap square against peakThreshold (0 = Quiet, >= peakThreshold = Peak)
  const getCellStyle = (units) => {
    if (!units || peakThreshold === 0) return 'bg-gray-50 text-gray-300 border-gray-100';
    const ratio = units / peakThreshold;
    if (ratio >= 1.0) return 'bg-indigo-700 text-white border-indigo-800 font-bold';
    if (ratio >= 0.67) return 'bg-indigo-500 text-white border-indigo-600 font-semibold';
    if (ratio >= 0.34) return 'bg-indigo-200 text-indigo-950 border-indigo-300 font-medium';
    return 'bg-indigo-50 text-indigo-800 border-indigo-100';
  };

  // reset back to current week and clear dropdown filters
  const handleResetFilters = () => {
    const freshWeek = getWeekBounds(new Date());
    setWeekRange({ start: freshWeek.start, end: freshWeek.end });
    setWeatherType('');
    setCategory('');
  };

  const selectedSlotKey = `${selectedDayIdx}-${selectedHour}`;
  const activeCell = cellMap[selectedSlotKey];
  const activeProducts = topProductsBySlot[selectedSlotKey] || [];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-8">
      {/* Page Header & Refresh Button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Sales Timing & Hourly Patterns</h1>
          <p className="text-sm text-gray-500">
            Inspecting <span className="font-medium text-gray-700">Mon–Sun</span> week from{' '}
            <span className="font-medium text-gray-700">{formatShortDate(weekRange.start)}</span> to{' '}
            <span className="font-medium text-gray-700">{formatShortDate(weekRange.end)}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={fetchSalesTiming}
          disabled={loading}
          className="px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
        >
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {/* Shared Top Filter Bar (1-Week Calendar + Product Filters) */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 flex flex-wrap items-end gap-4">
        <WeekRangePicker value={weekRange} onChange={setWeekRange} />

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

      {/* ==================== BLOCK 1: WEEKLY RUSH HEATMAP ==================== */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-gray-100">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Weekly Rush Heatmap</h2>
            <p className="text-xs text-gray-500">
              Click any <span className="font-semibold text-gray-700">Day × Hour</span> square to update the hourly curve and top products below
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            {/* Hour Window Controls (From <= To enforced via disabled options) */}
            <div className="flex items-center gap-2 text-xs text-gray-700">
              <span className="font-semibold text-gray-500 uppercase">Hours:</span>
              <span>From</span>
              <select
                value={startHour}
                onChange={(e) => setStartHour(Number(e.target.value))}
                className="px-2.5 py-1.5 border border-gray-300 rounded-lg bg-white font-mono text-xs focus:ring-indigo-500 focus:border-indigo-500"
              >
                {ALL_HOURS.map((h) => (
                  <option key={h} value={h} disabled={h > endHour}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>

              <span>to</span>
              <select
                value={endHour}
                onChange={(e) => setEndHour(Number(e.target.value))}
                className="px-2.5 py-1.5 border border-gray-300 rounded-lg bg-white font-mono text-xs focus:ring-indigo-500 focus:border-indigo-500"
              >
                {ALL_HOURS.map((h) => (
                  <option key={h} value={h} disabled={h < startHour}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </div>

            {/* Color Intensity Legend + Hidden Peak Threshold Gear Popover */}
            <div className="relative flex items-center gap-2" ref={peakPopoverRef}>
              <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
                <span>Quiet (0)</span>
                <span className="w-3.5 h-3.5 rounded bg-gray-100 border border-gray-200" />
                <span className="w-3.5 h-3.5 rounded bg-indigo-100" />
                <span className="w-3.5 h-3.5 rounded bg-indigo-300" />
                <span className="w-3.5 h-3.5 rounded bg-indigo-500" />
                <span className="w-3.5 h-3.5 rounded bg-indigo-700" />
                <span>
                  Peak ({peakThreshold > 0 ? `≥${peakThreshold} u` : '0'})
                  {peakMode === 'custom' && (
                    <span className="ml-1 text-[10px] font-semibold text-indigo-600">(Custom)</span>
                  )}
                </span>
              </div>

              {/* Compact Gear Button to open Peak Threshold Calibration */}
              <button
                type="button"
                onClick={() => setShowPeakPopover((prev) => !prev)}
                title="Calibrate store peak rush threshold"
                className={`p-1.5 rounded-lg border text-xs transition cursor-pointer ${
                  showPeakPopover || peakMode === 'custom'
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                    : 'bg-gray-50 border-gray-200 text-gray-500 hover:text-gray-800 hover:bg-gray-100'
                }`}
              >
                ⚙️
              </button>

              {/* Floating Peak Calibration Popover */}
              {showPeakPopover && (
                <div className="absolute right-0 top-full mt-2 w-72 bg-white rounded-xl shadow-xl border border-gray-200 p-4 z-40 space-y-3">
                  <div>
                    <p className="text-xs font-bold text-gray-900">Peak Rush Calibration</p>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      Define how many units/hr counts as a peak rush for your store. Also sets the bar chart ceiling.
                    </p>
                  </div>

                  {/* Mode Switcher: Auto vs Custom */}
                  <div className="grid grid-cols-2 gap-1 bg-gray-100 p-1 rounded-lg text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setPeakMode('auto')}
                      className={`py-1.5 rounded-md transition cursor-pointer ${
                        peakMode === 'auto'
                          ? 'bg-white text-indigo-700 shadow-2xs'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      Auto (Week Max)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPeakMode('custom')}
                      className={`py-1.5 rounded-md transition cursor-pointer ${
                        peakMode === 'custom'
                          ? 'bg-white text-indigo-700 shadow-2xs'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      Custom Target
                    </button>
                  </div>

                  {peakMode === 'custom' ? (
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-semibold text-gray-600">
                        Peak Target (units / hour)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          step={1}
                          value={customPeakInput}
                          onChange={(e) => setCustomPeakInput(e.target.value)}
                          onBlur={() => setCustomPeakInput(String(customPeakTarget))}
                          className="w-full px-3 py-1.5 text-sm font-mono border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <span className="text-xs text-gray-500 shrink-0">u/hr</span>
                      </div>
                      <p className="text-[10px] text-gray-400">
                        Saved to this browser automatically.
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] text-gray-500 bg-slate-50 px-2.5 py-2 rounded-lg border border-slate-200">
                      Automatically scales to 75% of this week&apos;s busiest hour ({maxUnits} u max →{' '}
                      <span className="font-semibold text-gray-800">≥{peakThreshold} u</span>).
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Full-Width Day x Hour Heatmap Grid */}
        {loading ? (
          <div className="h-64 flex items-center justify-center text-gray-400 text-sm">
            Loading hourly rush heatmap...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-center border-separate border-spacing-1">
              <thead>
                <tr>
                  <th className="w-14 text-left text-[11px] font-semibold text-gray-400 uppercase">
                    Day
                  </th>
                  {visibleHours.map((h) => (
                    <th
                      key={h}
                      className={`text-[11px] font-mono pb-1 whitespace-nowrap ${
                        h === selectedHour ? 'text-amber-600 font-bold' : 'text-gray-500 font-medium'
                      }`}
                    >
                      {String(h).padStart(2, '0')}:00
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dayNames.map((day, dayIdx) => {
                  const isRowSelected = dayIdx === selectedDayIdx;
                  return (
                    <tr key={day}>
                      <td className="text-left pr-2">
                        <button
                          type="button"
                          onClick={() => setSelectedDayIdx(dayIdx)}
                          className={`text-xs font-bold px-2 py-1 rounded transition cursor-pointer ${
                            isRowSelected
                              ? 'bg-indigo-100 text-indigo-800'
                              : 'text-gray-700 hover:bg-gray-100'
                          }`}
                        >
                          {day}
                        </button>
                      </td>

                      {visibleHours.map((h) => {
                        const key = `${dayIdx}-${h}`;
                        const cell = cellMap[key] || { units_sold: 0, revenue: 0 };
                        const isCellSelected = dayIdx === selectedDayIdx && h === selectedHour;

                        return (
                          <td key={key}>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDayIdx(dayIdx);
                                setSelectedHour(h);
                              }}
                              title={`${day} ${String(h).padStart(2, '0')}:00–${String(h).padStart(
                                2,
                                '0'
                              )}:59 → ${cell.units_sold} units ($${cell.revenue.toFixed(2)})`}
                              className={`w-full min-w-[38px] py-2 px-1 rounded-md text-xs border transition-all cursor-pointer ${getCellStyle(
                                cell.units_sold
                              )} ${
                                isCellSelected
                                  ? 'ring-2 ring-amber-400 scale-105 z-10 relative'
                                  : 'hover:opacity-90'
                              }`}
                            >
                              {cell.units_sold}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ==================== BLOCK 2: HOUR-BY-HOUR SALES CURVE ==================== */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              {dayNames[selectedDayIdx]} · Hour-by-Hour Sales Curve ({String(startHour).padStart(2, '0')}:00 –{' '}
              {String(endHour).padStart(2, '0')}:00)
            </h2>
            <p className="text-xs text-gray-500">
              Click any bar to inspect that hour&apos;s top products (amber bar ={' '}
              <span className="font-mono font-semibold text-amber-600">
                {String(selectedHour).padStart(2, '0')}:00
              </span>
              ) · Day window total:{' '}
              <span className="font-semibold text-gray-800">
                {selectedDayTotals.units} units (${selectedDayTotals.revenue.toFixed(2)})
              </span>
            </p>
          </div>

          {/* Weekday Switcher Pills synced with the Heatmap */}
          <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 text-xs font-semibold">
            {dayNames.map((d, idx) => (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDayIdx(idx)}
                className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                  selectedDayIdx === idx
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="h-64 flex items-center justify-center text-gray-400 text-sm">
            Loading hourly curve...
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={selectedDayBarData}
                margin={{ top: 14, right: 16, left: -12, bottom: 0 }}
                onClick={(state) => {
                  if (state?.activePayload?.[0]?.payload) {
                    setSelectedHour(state.activePayload[0].payload.hour);
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="hour_label" tick={{ fontSize: 11 }} stroke="#64748b" />
                {/* Y-axis ceiling follows chosen peak target (or week peak in Auto mode) */}
                <YAxis
                  domain={[0, chartYCeiling]}
                  tick={{ fontSize: 11 }}
                  stroke="#64748b"
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ fill: '#e0e7ff', opacity: 0.4 }}
                  formatter={(value, name) => [
                    name === 'units_sold' ? `${value} units` : `$${Number(value).toFixed(2)}`,
                    name === 'units_sold' ? 'Units Sold' : 'Revenue',
                  ]}
                />

                {/* Dashed Target Ceiling Line when Custom Target is active */}
                {peakMode === 'custom' && (
                  <ReferenceLine
                    y={customPeakTarget}
                    stroke="#4338ca"
                    strokeDasharray="4 4"
                    label={{
                      value: `Peak Target (${customPeakTarget} u)`,
                      position: 'insideTopRight',
                      fill: '#4338ca',
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  />
                )}

                <Bar dataKey="units_sold" radius={[5, 5, 0, 0]} className="cursor-pointer">
                  {selectedDayBarData.map((entry) => (
                    <Cell
                      key={entry.hour}
                      fill={entry.hour === selectedHour ? '#f59e0b' : '#4f46e5'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* ==================== BLOCK 3: TOP PRODUCTS (SIMPLE VERTICAL LIST) ==================== */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              Top Products · {dayNames[selectedDayIdx]} at {String(selectedHour).padStart(2, '0')}:00
            </h2>
            <p className="text-xs text-gray-500">Ranked best-sellers during this 1-hour window</p>
          </div>

          {activeCell && (
            <span className="px-3 py-1 text-xs font-bold rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              {activeCell.units_sold} units · ${activeCell.revenue.toFixed(2)} ({activeCell.order_count}{' '}
              orders)
            </span>
          )}
        </div>

        {activeProducts.length === 0 ? (
          <div className="py-6 text-center text-xs text-gray-400 bg-gray-50 rounded-lg border border-dashed border-gray-200">
            No sales recorded during {dayNames[selectedDayIdx]} {String(selectedHour).padStart(2, '0')}
            :00.
          </div>
        ) : (
          <ul className="divide-y divide-gray-100 border border-gray-200 rounded-xl overflow-hidden">
            {activeProducts.map((prod, idx) => (
              <li key={prod.product_id}>
                <Link
                  to={`/products/${prod.product_id}`}
                  className="flex items-center justify-between px-4 py-3 hover:bg-indigo-50/50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 pr-4">
                    <span className="w-6 h-6 rounded-full bg-indigo-50 text-indigo-700 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="text-sm font-medium text-gray-900 truncate">{prod.name}</span>
                  </div>

                  <div className="flex items-center gap-4 shrink-0 text-xs">
                    <span className="font-bold text-indigo-600">{prod.units_sold} units</span>
                    <span className="font-mono text-gray-500 w-20 text-right">
                      ${prod.revenue.toFixed(2)}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ==================== WEEK-CLUMPED CALENDAR PICKER (1 WEEK ONLY) ====================
function WeekRangePicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  // tracks which calendar month the user is browsing
  const [viewDate, setViewDate] = useState(() => {
    const [y, m] = value.start.split('-').map(Number);
    return new Date(y, m - 1, 1);
  });

  const containerRef = useRef(null);

  // close calendar dropdown when user clicks anywhere outside
  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  // slice the displayed month into separated Mon..Sun week rows
  const monthWeeks = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();

    const firstOfMonth = new Date(year, month, 1);
    const lastOfMonth = new Date(year, month + 1, 0);

    // start on the Monday of the first week and stop on the Sunday of the last week
    const startCursor = getWeekBounds(firstOfMonth).monDate;
    const endLimit = getWeekBounds(lastOfMonth).sunDate;

    const weeks = [];
    let cursor = new Date(startCursor);

    while (cursor <= endLimit) {
      const bounds = getWeekBounds(cursor);
      const days = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(
          bounds.monDate.getFullYear(),
          bounds.monDate.getMonth(),
          bounds.monDate.getDate() + i
        );
        return {
          iso: toISODate(d),
          dayNum: d.getDate(),
          inCurrentMonth: d.getMonth() === month,
        };
      });

      weeks.push({
        start: bounds.start,
        end: bounds.end,
        days,
      });

      // jump forward 7 days to build the next Mon..Sun clump
      cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 7);
    }

    return weeks;
  }, [viewDate]);

  // single click immediately selects that 1 week and closes the popover
  const handleSelectWeek = (week) => {
    onChange({ start: week.start, end: week.end });
    setOpen(false);
  };

  // open dropdown synced to the currently active week's month
  const handleToggleOpen = () => {
    if (!open) {
      const [y, m] = value.start.split('-').map(Number);
      setViewDate(new Date(y, m - 1, 1));
    }
    setOpen((prev) => !prev);
  };

  const todayIso = toISODate(new Date());

  return (
    <div className="relative" ref={containerRef}>
      <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">
        Target Week (Mon – Sun)
      </label>

      {/* Trigger Button */}
      <button
        type="button"
        onClick={handleToggleOpen}
        className="flex items-center gap-2.5 px-3.5 py-1.5 text-sm font-medium bg-white border border-gray-300 rounded-lg hover:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
      >
        <span className="text-indigo-600">📅</span>
        <span className="text-gray-900">
          {formatShortDate(value.start)} – {formatShortDate(value.end)}
        </span>
      </button>

      {/* Calendar Popover */}
      {open && (
        <div className="absolute left-0 mt-2 w-80 bg-white rounded-xl shadow-xl border border-gray-200 p-4 z-50 space-y-3">
          {/* Month Navigation Header */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1))}
              className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600 text-xs font-bold cursor-pointer"
              title="Previous Month"
            >
              ◀
            </button>

            <span className="text-sm font-bold text-gray-900">
              {viewDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </span>

            <button
              type="button"
              onClick={() => setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1))}
              className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600 text-xs font-bold cursor-pointer"
              title="Next Month"
            >
              ▶
            </button>
          </div>

          {/* Quick Jump to Current Week */}
          <div className="flex items-center justify-between text-[11px] bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200">
            <span className="text-slate-600">Click any week row to inspect</span>
            <button
              type="button"
              onClick={() => {
                const thisW = getWeekBounds(new Date());
                onChange({ start: thisW.start, end: thisW.end });
                setOpen(false);
              }}
              className="font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
            >
              This Week
            </button>
          </div>

          {/* Weekday Column Headers (Mon -> Sun) */}
          <div className="grid grid-cols-7 text-center text-[10px] font-bold text-gray-400 uppercase px-1">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>

          {/* Separated Clumped Week Rows (1 click = 1 week) */}
          <div className="space-y-1.5">
            {monthWeeks.map((week) => {
              const isSelected = week.start === value.start && week.end === value.end;

              return (
                <button
                  key={week.start}
                  type="button"
                  onClick={() => handleSelectWeek(week)}
                  className={`w-full grid grid-cols-7 items-center py-1.5 px-1 rounded-lg border text-xs transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-600 border-indigo-600 text-white font-bold shadow-2xs'
                      : 'bg-white border-gray-200 text-gray-800 hover:bg-indigo-50 hover:border-indigo-400'
                  }`}
                >
                  {week.days.map((d) => {
                    const isToday = d.iso === todayIso;
                    return (
                      <span
                        key={d.iso}
                        className={`py-0.5 rounded ${
                          !d.inCurrentMonth && !isSelected ? 'opacity-45' : ''
                        } ${
                          isToday && !isSelected
                            ? 'underline decoration-2 decoration-amber-500 font-bold'
                            : ''
                        }`}
                      >
                        {d.dayNum}
                      </span>
                    );
                  })}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
