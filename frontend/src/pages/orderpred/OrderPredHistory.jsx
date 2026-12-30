import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import API from '../../api/axios';
import OrderPredTable from '../../components/orderpred/OrderPredTable';
import toast from 'react-hot-toast';
import Modal from '../../components/customs/Modal';
import exportToCsv from '../../utils/CsvExport';

// Parse YYYY-MM-DD in local time so sorting never shifts dates by timezone
const parseLocalDate = (dateStr) => {
  if (!dateStr) return 0;
  const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).getTime();
  }
  const ts = new Date(dateStr).getTime();
  return Number.isNaN(ts) ? 0 : ts;
};

export default function OrderPredHistory() {
  const [orderpred, setOrderPred] = useState([]);
  const [loading, setLoading] = useState(true); // tracks initial data download

  // Filter & sort states
  const [searchQuery, setSearchQuery] = useState('');
  const [restockFilter, setRestockFilter] = useState('all'); // 'all' | 'restock_needed' | 'sufficient'
  const [ordering, setOrdering] = useState('-target_timing'); // newest target dates first

  // Bulk selection & delete modal states
  const [selectedIds, setSelectedIds] = useState([]);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Fetch all order prediction logs from Django
  const fetchInitialData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get('/inventory/predictions');
      const list = Array.isArray(res.data) ? res.data : res.data.results || [];
      setOrderPred(list);
      setSelectedIds([]);
    } catch (err) {
      console.error('Error fetching order predictions:', err);
      toast.error('Failed to load order prediction history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  // Apply search, restock filter, and column sorting
  const filteredPredictions = useMemo(() => {
    const list = orderpred.filter((op) => {
      // filter by restock actionability
      const orderQty = Number(op.order_suggestion || 0);
      if (restockFilter === 'restock_needed' && orderQty <= 0) return false;
      if (restockFilter === 'sufficient' && orderQty > 0) return false;

      // search by product name or prediction #ID
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const prodName = (
          op.product_obj?.name ||
          op.product?.name ||
          op.product_name ||
          ''
        ).toLowerCase();
        const idMatch = String(op.id).includes(q);
        if (!prodName.includes(q) && !idMatch) return false;
      }

      return true;
    });

    // dynamic sorting driven by clicked table header
    const desc = ordering.startsWith('-');
    const field = desc ? ordering.slice(1) : ordering;

    list.sort((a, b) => {
      if (field === 'target_timing') {
        const diff = parseLocalDate(a.target_timing) - parseLocalDate(b.target_timing);
        return desc ? -diff : diff;
      }
      const diff = Number(a[field] || 0) - Number(b[field] || 0);
      return desc ? -diff : diff;
    });

    return list;
  }, [orderpred, searchQuery, restockFilter, ordering]);

  const handleExportCsv = () => {
    const rows = filteredPredictions
      .filter((op) => selectedIds.includes(op.id))
      .map((op) => [
        op.id,
        op.product_obj?.name || op.product?.name || 'Unknown Product',
        op.demand_prediction,
        op.order_suggestion,
        op.target_timing,
      ]);
    exportToCsv('order_predictions', ['Prediction ID', 'Product', 'Predicted Demand', 'Order Suggestion', 'Target Date'], rows);
  };

  // Delete single prediction record after modal confirmation
  const confirmDeleteSingle = async () => {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    try {
      await API.delete(`/inventory/predictions/${deleteTargetId}`);
      toast.success(`Prediction #${deleteTargetId} deleted.`);
      setDeleteTargetId(null);
      fetchInitialData();
    } catch {
      toast.error('Failed to delete prediction record.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Delete all checked records in parallel only after user confirms in modal
  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    setIsDeleting(true);
    try {
      await Promise.all(selectedIds.map((id) => API.delete(`/inventory/predictions/${id}`)));
      toast.success(`Deleted ${selectedIds.length} prediction records.`);
      setShowBulkDeleteModal(false);
      fetchInitialData();
    } catch {
      toast.error('Some prediction records could not be deleted.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header + Direct Link to Run New Forecast */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[24px] font-semibold tracking-[-0.8px] text-[var(--text-primary)]">
              Order Prediction History
            </h1>
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--hairline)] tabular-nums">
              {filteredPredictions.length}
            </span>
          </div>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Grouped by{' '}
            <span className="font-semibold text-[var(--text-secondary)]">
              future target prediction date
            </span>{' '}
            (unlike sales, which are grouped by when they occurred).
          </p>
        </div>

        <Link to="/orderpred/forecast" className="erp-btn-primary whitespace-nowrap">
          + Run New Forecast
        </Link>
      </div>

      {/* Search, Filter Tabs & Bulk Action Toolbar */}
      <div className="erp-panel p-3.5 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search product or pred #..."
          className="erp-input w-full sm:w-64 placeholder:text-[var(--text-muted)]"
        />

        {/* Actionability Segmented Tabs */}
        <div className="erp-surface !rounded-[9px] !border p-0.5 inline-flex items-center text-xs font-semibold">
          {[
            { label: 'All Forecasts', val: 'all' },
            { label: 'Restock Needed', val: 'restock_needed' },
            { label: 'Stock Sufficient', val: 'sufficient' },
          ].map((tab) => (
            <button
              key={tab.val}
              type="button"
              onClick={() => setRestockFilter(tab.val)}
              className={`px-3 py-1.5 rounded-[7px] transition-colors cursor-pointer whitespace-nowrap ${
                restockFilter === tab.val
                  ? 'bg-[var(--inverse-ground)] text-[var(--inverse-text)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Bulk CSV Export & Delete Bar */}
        {selectedIds.length > 0 && (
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
            <span className="h-4 w-px bg-[var(--border-clear)]" />
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => setShowBulkDeleteModal(true)}
              className="erp-btn-danger erp-btn-sm"
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </button>
          </div>
        )}
      </div>

      {/* Main Predictions Table */}
      {loading ? (
        <div className="erp-panel py-12 text-center text-[var(--text-muted)] text-sm">
          Loading order predictions...
        </div>
      ) : (
        <OrderPredTable
          predictions={filteredPredictions}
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
              selectedIds.length === filteredPredictions.length
                ? []
                : filteredPredictions.map((p) => p.id)
            )
          }
          onDeleteClick={(id) => setDeleteTargetId(id)}
        />
      )}

      {/* Single Delete Confirmation Popup */}
      {deleteTargetId !== null && (
        <Modal
          onClose={() => setDeleteTargetId(null)}
          title={`Delete Prediction #${deleteTargetId}?`}
          maxWidth="max-w-sm"
          closeOnBackdrop
          busy={isDeleting}
        >
          <p className="text-sm text-[var(--text-muted)] mb-5">
            Are you sure you want to delete prediction #{deleteTargetId}? This cannot be undone.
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
              onClick={confirmDeleteSingle}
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
          title={`Delete ${selectedIds.length} Predictions?`}
          maxWidth="max-w-sm"
          closeOnBackdrop
          busy={isDeleting}
        >
          <p className="text-sm text-[var(--text-muted)] mb-5">
            Are you sure you want to delete {selectedIds.length} selected{' '}
            {selectedIds.length === 1 ? 'record' : 'records'}? This cannot be undone.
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
