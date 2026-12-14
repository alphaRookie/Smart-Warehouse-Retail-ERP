import { useState, useEffect, useCallback, useMemo } from 'react';
import API from '../../api/axios';
import { isManager, isSuperUser } from '../../utils/Permissions';
import SalesTable from '../../components/sales/SaleTable'; // verify filename matches SaleTable.jsx vs SalesTable.jsx
import SalesCalendar from '../../components/sales/SalesCalendar'; // needed for calendar view
import SaleForm from '../../components/sales/SaleForm';
import toast from 'react-hot-toast';

export default function SalesPage() {
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'calendar'
  const [selectedDate, setSelectedDate] = useState(''); // drills into a specific YYYY-MM-DD from calendar

  // Search, date range, and sorting states
  const [searchQuery, setSearchQuery] = useState('');
  const [dateRange, setDateRange] = useState('all'); // 'all' | 'today' | '7d' | '30d'
  const [ordering, setOrdering] = useState('-created_at'); // newest sales first by default

  // Bulk selection & modals
  const [selectedIds, setSelectedIds] = useState([]);
  const [showSaleModal, setShowSaleModal] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const canDelete = isManager() || isSuperUser();

  // Fetch sales ledger from Django
  const fetchSales = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get('/inventory/sales');
      const list = Array.isArray(res.data) ? res.data : res.data.results || [];
      setSales(list);
      setSelectedIds([]);
    } catch (err) {
      console.error('Failed to load sales:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSales();
  }, [fetchSales]);

  // Apply search, date window, exact calendar date, and column sorting
  const filteredSales = useMemo(() => {
    const now = Date.now();
    const startOfToday = new Date().setHours(0, 0, 0, 0);

    let list = sales.filter((s) => {
      // Search by product name or receipt #ID
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const prodName = (s.product_obj?.name || '').toLowerCase();
        const idMatch = String(s.id).includes(q);
        if (!prodName.includes(q) && !idMatch) return false;
      }

      // Filter by preset date window
      if (dateRange !== 'all' && s.created_at) {
        const createdMs = new Date(s.created_at).getTime();
        if (dateRange === 'today' && createdMs < startOfToday) return false;
        if (dateRange === '7d' && now - createdMs > 7 * 86400000) return false;
        if (dateRange === '30d' && now - createdMs > 30 * 86400000) return false;
      }

      // Exact-date filtering when a calendar day cell was clicked
      if (selectedDate && s.created_at) {
        const d = new Date(s.created_at);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (key !== selectedDate) return false;
      }

      return true;
    });

    // Dynamic sorting by column key
    const desc = ordering.startsWith('-');
    const field = desc ? ordering.slice(1) : ordering;

    list.sort((a, b) => {
      let valA = a[field];
      let valB = b[field];
      if (field === 'created_at') {
        valA = new Date(valA).getTime();
        valB = new Date(valB).getTime();
      } else {
        valA = Number(valA || 0);
        valB = Number(valB || 0);
      }
      return desc ? valB - valA : valA - valB;
    });

    return list;
  }, [sales, searchQuery, dateRange, selectedDate, ordering]); // include selectedDate so clicking a day updates table

  // KPI metrics computed from currently filtered sales
  const totalRevenue = filteredSales.reduce((sum, s) => sum + Number(s.total_revenue || 0), 0);
  const totalUnits = filteredSales.reduce((sum, s) => sum + Number(s.quantity_sold || 0), 0);
  const avgOrderValue = filteredSales.length > 0 ? totalRevenue / filteredSales.length : 0;

  // Export checked rows to CSV
  const handleExportCsv = () => {
    const rowsToExport = filteredSales.filter((s) => selectedIds.includes(s.id));
    if (!rowsToExport.length) return;

    const header = ['Receipt ID', 'Product', 'Quantity Sold', 'Total Revenue', 'Date'];
    const csvRows = [
      header.join(','),
      ...rowsToExport.map((s) =>
        [
          s.id,
          `"${(s.product_obj?.name || '').replace(/"/g, '""')}"`,
          s.quantity_sold,
          Number(s.total_revenue).toFixed(2),
          s.created_at,
        ].join(',')
      ),
    ];

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sales_export_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Single shared delete handler
  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    try {
      await API.delete(`/inventory/sales/${deleteTargetId}`);
      toast.success(`Sales record #${deleteTargetId} deleted!`);
      setDeleteTargetId(null);
      fetchSales();
    } catch {
      toast.error('Failed to delete sales record.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + View Switcher + Record Sale CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Sales Ledger</h1>
          <p className="text-sm text-gray-500">Track POS transactions, revenue, and automated shelf deductions</p>
        </div>

        <div className="flex items-center gap-2">
          {/* Table / Calendar Switcher */}
          <div className="inline-flex rounded-lg border border-gray-300 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                viewMode === 'table' ? 'bg-indigo-600 text-white' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              📋 Table View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                viewMode === 'calendar' ? 'bg-indigo-600 text-white' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              📅 Calendar View
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowSaleModal(true)}
            className="px-4 py-2 text-sm font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
          >
            + Record Sale
          </button>
        </div>
      </div>

      {/* Top KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <p className="text-xs font-medium text-gray-500 uppercase">Total Revenue</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">${totalRevenue.toFixed(2)}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <p className="text-xs font-medium text-gray-500 uppercase">Units Sold</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{totalUnits} units</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <p className="text-xs font-medium text-gray-500 uppercase">Avg. Transaction</p>
          <p className="text-2xl font-bold text-indigo-600 mt-1">${avgOrderValue.toFixed(2)}</p>
        </div>
      </div>

      {/* Search, Date Filter & Bulk Action Toolbar */}
      <div className="bg-white p-3 rounded-xl border border-gray-200 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search product or receipt #..."
          className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg w-64 focus:ring-indigo-500 focus:border-indigo-500"
        />

        <select
          value={dateRange}
          onChange={(e) => {
            setDateRange(e.target.value);
            setSelectedDate(''); // clear exact calendar day when switching preset range
          }}
          className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white"
        >
          <option value="all">All Time</option>
          <option value="today">Today</option>
          <option value="7d">Last 7 Days</option>
          <option value="30d">Last 30 Days</option>
        </select>

        {/* Active Calendar Date Chip */}
        {selectedDate && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200">
            Date: {selectedDate}
            <button
              type="button"
              onClick={() => setSelectedDate('')}
              className="hover:text-indigo-950 font-bold"
            >
              ✕
            </button>
          </span>
        )}

        {/* Bulk CSV Export Bar */}
        {selectedIds.length > 0 && (
          <div className="ml-auto flex items-center gap-3 bg-indigo-50/90 border border-indigo-200/80 px-3.5 py-1.5 rounded-lg">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-800">
              <span className="h-2 w-2 rounded-full bg-indigo-600" />
              {selectedIds.length} selected
            </span>
            <span className="h-4 w-px bg-indigo-200" />
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-2.5 py-1 text-xs font-semibold bg-indigo-600 text-white rounded-md hover:bg-indigo-700 cursor-pointer"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-900 cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Main Content Area: renders either SalesCalendar OR SalesTable (only once!) */}
      {loading ? (
        <div className="py-12 text-center text-gray-400 text-sm">Loading sales ledger...</div>
      ) : viewMode === 'calendar' ? (
        <SalesCalendar
          sales={sales}
          onSelectDay={(dateKey) => {
            setSelectedDate(dateKey); // filter table to that exact date
            setDateRange('all');
            setViewMode('table'); // switch back to table so user sees that day's sales immediately
          }}
        />
      ) : (
        <SalesTable
          sales={filteredSales}
          ordering={ordering}
          onSortChange={setOrdering}
          selectedIds={selectedIds}
          onToggleSelect={(id) =>
            setSelectedIds((prev) =>
              prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
            )
          }
          onToggleSelectAll={() =>
            setSelectedIds(
              selectedIds.length === filteredSales.length ? [] : filteredSales.map((s) => s.id)
            )
          }
          onDeleteClick={(id) => setDeleteTargetId(id)}
          canDelete={canDelete}
        />
      )}

      {/* Record New Sale Modal */}
      {showSaleModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold">Record New Sale</h2>
              <button
                type="button"
                onClick={() => setShowSaleModal(false)}
                className="text-gray-400 hover:text-gray-700"
              >
                ✕
              </button>
            </div>
            <SaleForm
              onSuccess={() => {
                setShowSaleModal(false);
                fetchSales();
              }}
            />
          </div>
        </div>
      )}

      {/* Single Shared Delete Confirmation Modal */}
      {deleteTargetId !== null && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-gray-900">Delete Sale #{deleteTargetId}?</h3>
            <p className="text-sm text-gray-600">
              Are you sure you want to delete this sales record?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTargetId(null)}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDelete}
                className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg"
              >
                {isDeleting ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
