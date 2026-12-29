import { useState, useEffect, useCallback, useMemo } from 'react';
import toast from 'react-hot-toast';
import API from '../../api/axios';
import { isManager, isSuperUser } from '../../utils/Permissions';
import SalesTable, { ALL_SALES_COLUMNS } from '../../components/sales/SaleTable';
import SalesCalendar from '../../components/sales/SalesCalendar';
import SaleForm from '../../components/sales/SaleForm';
import FormDropdown from '../../components/customs/FormDropdown';
import AutoClose from '../../components/customs/AutoClose';
import Modal from '../../components/customs/Modal';
import exportToCsv from '../../utils/CsvExport';
import FormDateRangePicker from '../../components/customs/FormDateRangePicker';

const STORAGE_KEY = 'erp_sales_visible_cols';
const DEFAULT_VISIBLE_COLS = ALL_SALES_COLUMNS.filter((c) => c.defaultVisible).map(
  (c) => c.key
);

// Convert ISO timestamps to local YYYY-MM-DD so date filters match the user's clock
const getLocalDayKey = (isoString) => {
  const d = new Date(isoString);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

export default function SalesPage() {
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'calendar'

  // Search, three mutually exclusive date filters (preset | custom range | exact day), sort & pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [dateRange, setDateRange] = useState('all'); // 'all' | 'today' | '7d' | '30d'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedDate, setSelectedDate] = useState(''); // drills into exact YYYY-MM-DD from calendar
  const [ordering, setOrdering] = useState('-created_at'); // newest sales first by default
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Persist toggled columns in localStorage so preferences survive refresh
  const [showColMenu, setShowColMenu] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : DEFAULT_VISIBLE_COLS;
    } catch {
      return DEFAULT_VISIBLE_COLS;
    }
  });

  // Bulk selection & modal states
  const [selectedIds, setSelectedIds] = useState([]);
  const [showSaleModal, setShowSaleModal] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const canDelete = isManager() || isSuperUser();

  // Save toggled columns to localStorage right away
  const toggleColumn = (colKey) => {
    setVisibleColumns((prev) => {
      const next = prev.includes(colKey)
        ? prev.filter((k) => k !== colKey)
        : [...prev, colKey];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  // Fetch sales ledger (handles both plain list and paginated DRF responses)
  const fetchSales = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get('/inventory/sales');
      const list = Array.isArray(res.data) ? res.data : res.data.results || [];
      setSales(list);
      setSelectedIds([]);
    } catch (err) {
      console.error('Failed to load sales:', err);
      toast.error('Failed to load sales ledger.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSales();
  }, [fetchSales]);

  // Filter by search + one active date mode (exact day > custom range > quick dropdown), then sort
  const filteredSales = useMemo(() => {
    const now = Date.now();
    const startOfToday = new Date().setHours(0, 0, 0, 0);

    const list = sales.filter((s) => {
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const prodName = (s.product_obj?.name || '').toLowerCase();
        const idMatch = String(s.id).includes(q);
        if (!prodName.includes(q) && !idMatch) return false;
      }

      if (selectedDate) {
        if (!s.created_at || getLocalDayKey(s.created_at) !== selectedDate) return false;
      } else if (startDate && endDate) {
        if (!s.created_at) return false;
        const dayKey = getLocalDayKey(s.created_at);
        // YYYY-MM-DD compares accurately as plain strings and keeps both ends inclusive
        if (dayKey < startDate || dayKey > endDate) return false;
      } else if (dateRange !== 'all') {
        if (!s.created_at) return false;
        const createdMs = new Date(s.created_at).getTime();
        if (dateRange === 'today' && createdMs < startOfToday) return false;
        if (dateRange === '7d' && now - createdMs > 7 * 86400000) return false;
        if (dateRange === '30d' && now - createdMs > 30 * 86400000) return false;
      }

      return true;
    });

    const desc = ordering.startsWith('-');
    const field = desc ? ordering.slice(1) : ordering;

    list.sort((a, b) => {
      let valA;
      let valB;
      if (field === 'created_at') {
        valA = new Date(a.created_at || 0).getTime();
        valB = new Date(b.created_at || 0).getTime();
      } else {
        valA = Number(a[field] ?? 0);
        valB = Number(b[field] ?? 0);
      }
      return desc ? valB - valA : valA - valB;
    });

    return list;
  }, [sales, searchQuery, dateRange, startDate, endDate, selectedDate, ordering]);

  // Clamp page so deleting the last row on the final page never shows an empty screen
  const totalPages = Math.max(1, Math.ceil(filteredSales.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const displayedSales = filteredSales.slice((safePage - 1) * pageSize, safePage * pageSize);

  // KPI summary derived from currently filtered sales
  const totalRevenue = filteredSales.reduce((sum, s) => sum + Number(s.total_revenue || 0), 0);
  const totalUnits = filteredSales.reduce((sum, s) => sum + Number(s.quantity_sold || 0), 0);
  const avgOrderValue = filteredSales.length > 0 ? totalRevenue / filteredSales.length : 0;

  // Export checked rows to CSV
  const handleExportCsv = () => {
    const rows = filteredSales
      .filter((s) => selectedIds.includes(s.id))
      .map((s) => [
        s.id,
        s.product_obj?.name || '',
        s.quantity_sold,
        Number(s.total_revenue || 0).toFixed(2),
        s.created_at,
      ]);
    exportToCsv(
      'sales_export',
      ['Receipt ID', 'Product', 'Quantity Sold', 'Total Revenue', 'Date'],
      rows
    );
  };

  // Run single delete only after user confirms inside the modal
  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    try {
      await API.delete(`/inventory/sales/${deleteTargetId}`);
      toast.success(`Sales record #${deleteTargetId} deleted!`);
      setDeleteTargetId(null);
      fetchSales();
    } catch (err) {
      console.error('Failed to delete sales record:', err);
      toast.error(err.response?.data?.detail || 'Failed to delete sales record.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Delete all checked sales records in parallel after user confirms in modal
  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    setIsDeleting(true);
    try {
      await Promise.all(selectedIds.map((id) => API.delete(`/inventory/sales/${id}`)));
      toast.success(`Deleted ${selectedIds.length} sales records.`);
      setShowBulkDeleteModal(false);
      fetchSales();
    } catch (err) {
      console.error('Bulk delete failed:', err);
      toast.error('Some sales records could not be deleted.');
    } finally {
      setIsDeleting(false);
    }
  };

  const hasFilters = Boolean(
    searchQuery || dateRange !== 'all' || (startDate && endDate) || selectedDate
  );
  const allDisplayedSelected =
    displayedSales.length > 0 && displayedSales.every((s) => selectedIds.includes(s.id));

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[24px] font-semibold tracking-[-0.8px] text-[var(--text-primary)]">
              Sales Ledger
            </h1>
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--hairline)] tabular-nums">
              {filteredSales.length}
            </span>
          </div>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Track POS transactions, revenue, and automated shelf deductions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Column Picker (Table View only) */}
          {viewMode === 'table' && (
            <AutoClose
              open={showColMenu}
              onClose={() => setShowColMenu(false)}
              className="relative"
            >
              <button
                type="button"
                onClick={() => setShowColMenu((prev) => !prev)}
                className="erp-btn-secondary"
              >
                Columns ({visibleColumns.length})
              </button>
              {showColMenu && (
                <div className="erp-panel !rounded-[12px] absolute right-0 mt-2 w-52 shadow-lg p-3.5 z-20 space-y-2">
                  <p className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider px-1">
                    Show / Hide Columns
                  </p>
                  {ALL_SALES_COLUMNS.map((col) => (
                    <label
                      key={col.key}
                      className="flex items-center gap-2.5 px-1.5 py-1 rounded-lg text-sm text-[var(--text-secondary)] hover:bg-[var(--surface)] cursor-pointer transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={visibleColumns.includes(col.key)}
                        onChange={() => toggleColumn(col.key)}
                        className="rounded border-[var(--border-clear)] accent-[var(--inverse-ground)]"
                      />
                      <span>{col.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </AutoClose>
          )}

          <button
            type="button"
            onClick={() => setShowSaleModal(true)}
            className="erp-btn-primary"
          >
            + Record Sale
          </button>
        </div>
      </div>

      {/* Unified Flat 3-Column KPI Strip */}
      <div className="erp-panel overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--hairline)]">
          <div className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
              Total Revenue
            </p>
            <p className="text-[24px] font-semibold tracking-[-0.6px] text-[#1e905e] mt-1 tabular-nums">
              ${totalRevenue.toFixed(2)}
            </p>
            <p className="text-[12px] text-[var(--text-muted)] mt-1 tabular-nums">
              {filteredSales.length} {filteredSales.length === 1 ? 'transaction' : 'transactions'}
            </p>
          </div>

          <div className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
              Units Sold
            </p>
            <p className="text-[24px] font-semibold tracking-[-0.6px] text-[var(--text-primary)] mt-1 tabular-nums">
              {totalUnits}
            </p>
            <p className="text-[12px] text-[var(--text-muted)] mt-1">Total items moved</p>
          </div>

          <div className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
              Avg. Transaction
            </p>
            <p className="text-[24px] font-semibold tracking-[-0.6px] text-[var(--text-primary)] mt-1 tabular-nums">
              ${avgOrderValue.toFixed(2)}
            </p>
            <p className="text-[12px] text-[var(--text-muted)] mt-1">Revenue per receipt</p>
          </div>
        </div>
      </div>

      {/* Search, Date Filter & Bulk Action Toolbar (items-center keeps all inline controls aligned without upper labels) */}
      <div className="erp-panel p-3.5 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setPage(1);
          }}
          placeholder="Search product or receipt #..."
          className="erp-input w-full sm:w-64 placeholder:text-[var(--text-muted)]"
        />

        {/* Preset Date Dropdown (clears custom range & calendar day when switched) */}
        <FormDropdown
          value={dateRange}
          onChange={(val) => {
            setDateRange(val);
            setStartDate('');
            setEndDate('');
            setSelectedDate('');
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'All Time' },
            { value: 'today', label: 'Today' },
            { value: '7d', label: 'Last 7 Days' },
            { value: '30d', label: 'Last 30 Days' },
          ]}
        />

        {/* Closed Date Range Picker with inner placeholder only (no upper label) */}
        <div className="w-full sm:w-auto sm:min-w-[180px]">
          <FormDateRangePicker
            startDate={startDate}
            endDate={endDate}
            placeholder="Select date range"
            onChange={({ startDate: s, endDate: e }) => {
              setStartDate(s);
              setEndDate(e);
              if (s && e) {
                setDateRange('all');
                setSelectedDate('');
              }
              setPage(1);
            }}
          />
        </div>

        {/* Table / Calendar Switcher */}
        <div className="erp-surface !rounded-[9px] p-0.5 inline-flex items-center h-[36px]">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-[7px] transition-colors cursor-pointer ${
              viewMode === 'table'
                ? 'bg-[var(--inverse-ground)] text-[var(--inverse-text)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Table View
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-[7px] transition-colors cursor-pointer ${
              viewMode === 'calendar'
                ? 'bg-[var(--inverse-ground)] text-[var(--inverse-text)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Calendar View
          </button>
        </div>

        {/* Active Calendar Date Chip */}
        {selectedDate && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-clear)] tabular-nums">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--inverse-ground)]" />
            Date: {selectedDate}
            <button
              type="button"
              onClick={() => {
                setSelectedDate('');
                setPage(1);
              }}
              className="erp-btn-ghost font-bold px-0.5 hover:!text-[#BB3544]"
              aria-label="Clear selected date"
            >
              ✕
            </button>
          </span>
        )}

        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setDateRange('all');
              setStartDate('');
              setEndDate('');
              setSelectedDate('');
              setPage(1);
            }}
            className="erp-btn-ghost underline underline-offset-2"
          >
            Clear filters
          </button>
        )}

        {/* Bulk CSV Export & Delete Bar (Table View only) */}
        {selectedIds.length > 0 && viewMode === 'table' && (
          <div className="erp-surface !rounded-[12px] flex flex-wrap items-center gap-[10px] px-3 py-[6px] sm:ml-auto">
            <span className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">
              {selectedIds.length} selected
            </span>
            <button
              type="button"
              onClick={handleExportCsv}
              className="erp-btn-inverse erp-btn-sm !h-auto !px-2.5 !py-1 !text-[11px] !rounded-[7px]"
            >
              Export CSV
            </button>
            {canDelete && (
              <>
                <span className="h-4 w-px bg-[var(--border-clear)]" />
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setShowBulkDeleteModal(true)}
                  className="erp-btn-danger erp-btn-sm"
                >
                  {isDeleting ? 'Deleting...' : 'Delete'}
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Main Content: Calendar OR Paginated Table */}
      {loading ? (
        <div className="py-12 text-center text-[var(--text-muted)] text-sm">
          Loading sales ledger...
        </div>
      ) : viewMode === 'calendar' ? (
        <SalesCalendar
          sales={sales}
          selectedDate={selectedDate}
          onSelectDay={(dateKey) => {
            setSelectedDate(dateKey);
            setDateRange('all');
            setStartDate('');
            setEndDate('');
            setPage(1);
            setViewMode('table'); // jump straight to that day's sales rows
          }}
        />
      ) : (
        <>
          <SalesTable
            sales={displayedSales}
            visibleColumns={visibleColumns}
            ordering={ordering}
            onSortChange={(nextOrder) => {
              setOrdering(nextOrder);
              setPage(1);
            }}
            selectedIds={selectedIds}
            onToggleSelect={(id) =>
              setSelectedIds((prev) =>
                prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
              )
            }
            onToggleSelectAll={() =>
              setSelectedIds((prev) => {
                const pageIds = displayedSales.map((s) => s.id);
                return allDisplayedSelected
                  ? prev.filter((id) => !pageIds.includes(id))
                  : Array.from(new Set([...prev, ...pageIds]));
              })
            }
            onDeleteClick={(id) => setDeleteTargetId(id)}
            canDelete={canDelete}
          />

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--text-secondary)]">
            <div className="flex items-center gap-2">
              <span className="text-[var(--text-muted)]">Rows per page:</span>
              <FormDropdown
                value={pageSize}
                minWidth="min-w-[88px]"
                onChange={(val) => {
                  setPageSize(Number(val));
                  setPage(1);
                }}
                options={[
                  { value: 10, label: '10' },
                  { value: 25, label: '25' },
                  { value: 50, label: '50' },
                  { value: 100, label: '100' },
                ]}
              />
            </div>

            <div className="flex items-center gap-2.5 tabular-nums">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="erp-btn-secondary erp-btn-sm disabled:opacity-40"
              >
                Prev
              </button>
              <span className="text-xs text-[var(--text-muted)]">
                Page <strong className="text-[var(--text-primary)]">{safePage}</strong> of{' '}
                <strong className="text-[var(--text-primary)]">{totalPages}</strong>
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="erp-btn-secondary erp-btn-sm disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}

      {/* Record New Sale Modal */}
      {showSaleModal && (
        <Modal onClose={() => setShowSaleModal(false)} title="Record New Sale">
          <SaleForm
            onSuccess={() => {
              setShowSaleModal(false);
              fetchSales();
            }}
          />
        </Modal>
      )}

      {/* Single Delete Confirmation Popup */}
      {deleteTargetId !== null && (
        <Modal
          onClose={() => setDeleteTargetId(null)}
          title={`Delete Sale #${deleteTargetId}`}
          maxWidth="max-w-sm"
          closeOnBackdrop
          busy={isDeleting}
        >
          <p className="text-sm text-[var(--text-muted)] mb-5">
            Are you sure you want to delete this sales record?
          </p>
          <div className="flex justify-end gap-2">
            <button
              data-autofocus
              type="button"
              disabled={isDeleting}
              onClick={() => setDeleteTargetId(null)}
              className="erp-btn-secondary disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={confirmDelete}
              className="erp-btn-danger"
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </button>
          </div>
        </Modal>
      )}

      {/* Bulk Delete Confirmation Popup */}
      {showBulkDeleteModal && (
        <Modal
          onClose={() => setShowBulkDeleteModal(false)}
          title={`Delete ${selectedIds.length} Sales?`}
          maxWidth="max-w-sm"
          closeOnBackdrop
          busy={isDeleting}
        >
          <p className="text-sm text-[var(--text-muted)] mb-5">
            Are you sure you want to delete {selectedIds.length} selected{' '}
            {selectedIds.length === 1 ? 'sales record' : 'sales records'}?
          </p>
          <div className="flex justify-end gap-2">
            <button
              data-autofocus
              type="button"
              disabled={isDeleting}
              onClick={() => setShowBulkDeleteModal(false)}
              className="erp-btn-secondary disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleBulkDelete}
              className="erp-btn-danger"
            >
              {isDeleting ? 'Deleting...' : 'Delete All'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
