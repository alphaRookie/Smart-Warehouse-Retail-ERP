import { useState, useEffect, useCallback, useMemo } from 'react';
import toast from 'react-hot-toast';
import API from '../../api/axios';
import SpoilCheckTable from '../../components/spoilcheck/SpoilageCheckTable';
import SpoilCheckForm from '../../components/spoilcheck/SpoilCheckForm';
import Modal from '../../components/customs/Modal';
import exportToCsv from '../../utils/CsvExport';

export default function SpoilCheckPage() {
  const [spoilnotif, setSpoilNotif] = useState([]);
  const [loading, setLoading] = useState(true); // tracks initial page load
  const [errorMessage, setErrorMessage] = useState(''); // inline fallback when GET fails
  const [showFormModal, setShowFormModal] = useState(false);

  // Filter & sort states
  const [levelFilter, setLevelFilter] = useState(''); // '' | 'DANGER' | 'WARNING'
  const [searchQuery, setSearchQuery] = useState('');
  const [ordering, setOrdering] = useState('-created_at'); // newest checks first

  // Bulk & single delete modal states
  const [selectedIds, setSelectedIds] = useState([]);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false); // missing state that crashed bulk delete
  const [isDeleting, setIsDeleting] = useState(false);

  // Fetch spoilage check history from Django
  const fetchInitialData = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const res = await API.get('/inventory/spoilage-notif');
      const list = Array.isArray(res.data) ? res.data : res.data.results || [];
      setSpoilNotif(list);
      setSelectedIds([]);
    } catch (err) {
      console.error('Error fetching spoilage notification history:', err);
      const msg = err.response?.data?.detail || 'Failed to load spoilage check history.';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  // Refresh history & close modal after SpoilCheckForm completes a scan
  const handleFormSuccess = async () => {
    await fetchInitialData();
    setShowFormModal(false);
  };

  // Filter by severity + search query, then sort by chosen column
  const filteredRecords = useMemo(() => {
    const list = spoilnotif.filter((item) => {
      if (levelFilter && item.level !== levelFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const prodName = (
          item.product_obj?.name ||
          item.product?.name ||
          item.product_name ||
          ''
        ).toLowerCase();
        const msg = (item.message || '').toLowerCase();
        const idMatch = String(item.id).includes(q);
        if (!prodName.includes(q) && !msg.includes(q) && !idMatch) return false;
      }

      return true;
    });

    const desc = ordering.startsWith('-');
    const field = desc ? ordering.slice(1) : ordering;

    list.sort((a, b) => {
      if (field === 'created_at') {
        const diff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        return desc ? -diff : diff;
      }
      if (field === 'level') {
        // Rank DANGER (2) higher than WARNING (1)
        const rank = { DANGER: 2, WARNING: 1 };
        const diff = (rank[a.level] || 0) - (rank[b.level] || 0);
        return desc ? -diff : diff;
      }
      const diff = Number(a.id) - Number(b.id);
      return desc ? -diff : diff;
    });

    return list;
  }, [spoilnotif, levelFilter, searchQuery, ordering]);

  // Live KPI counts computed across all check records
  const dangerCount = spoilnotif.filter((s) => s.level === 'DANGER').length;
  const warningCount = spoilnotif.filter((s) => s.level === 'WARNING').length;
  const uniqueSkusChecked = new Set(
    spoilnotif.map((s) => s.product_obj?.id ?? s.product?.id ?? s.product).filter(Boolean)
  ).size;

  // Scope Select All to currently visible rows so hidden filtered IDs never interfere
  const handleToggleSelectAll = () => {
    const visibleIds = filteredRecords.map((r) => r.id);
    const allVisibleSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  // Delete single record only after modal confirmation
  const confirmDeleteSingle = async () => {
    if (deleteTargetId === null) return;
    setIsDeleting(true);
    try {
      await API.delete(`/inventory/spoilage-notif/${deleteTargetId}`);
      toast.success(`Spoilage check #${deleteTargetId} deleted.`);
      setDeleteTargetId(null);
      fetchInitialData();
    } catch (err) {
      console.error('Failed to delete spoilage check record:', err);
      toast.error(err.response?.data?.detail || 'Failed to delete spoilage check record.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Build CSV strictly from checked rows currently visible after filtering
  const handleExportCsv = () => {
    const rows = filteredRecords
      .filter((item) => selectedIds.includes(item.id))
      .map((item) => [
        item.id,
        item.level,
        item.product_obj?.name || item.product?.name || 'Unknown Product',
        item.message || '',
        item.created_at || '',
      ]);
    exportToCsv('spoilage_checks', ['Check ID', 'Risk Level', 'Product', 'Message', 'Checked At'], rows);
  };

  // Delete all checked records in parallel and close the popup once finished
  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    setIsDeleting(true);
    try {
      await Promise.all(selectedIds.map((id) => API.delete(`/inventory/spoilage-notif/${id}`)));
      toast.success(`Deleted ${selectedIds.length} records.`);
      setShowBulkDeleteModal(false);
      fetchInitialData();
    } catch (err) {
      console.error('Bulk delete failed:', err);
      toast.error('Some records could not be deleted.');
    } finally {
      setIsDeleting(false);
    }
  };
  
  return (
    <div className="space-y-5">
      {/* Header aligned vertically centered to match Products/Sales/Shelves/History */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[24px] font-semibold tracking-[-0.8px] text-[var(--text-primary)]">
              Spoilage Management
            </h1>
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--hairline)] tabular-nums">
              {filteredRecords.length}
            </span>
          </div>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Check the possibility of product spoilage and track historical risk assessments
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowFormModal(true)}
          className="erp-btn-primary whitespace-nowrap"
        >
          + Run Spoilage Check
        </button>
      </div>

      {/* Inline error fallback when initial or refresh GET fails */}
      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-[#FCEEF0] border-[1.5px] border-[#BB3544]/40 text-xs font-medium text-[#BB3544] flex items-center justify-between gap-3">
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={fetchInitialData}
            className="font-semibold underline underline-offset-2 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Top Risk KPI Summary Strip (click Danger/Warning cards to toggle severity filter) */}
<div className="erp-panel overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--hairline)]">
          {/* ring-inset draws the thick red border inside the cell so layout never shifts */}
          <button
            type="button"
            onClick={() => setLevelFilter(levelFilter === 'DANGER' ? '' : 'DANGER')}
            className={`text-left p-5 cursor-pointer transition-colors sm:rounded-l-[18px] ${
              levelFilter === 'DANGER'
                ? 'ring-2 ring-inset ring-[#BB3544] relative z-10'
                : 'hover:bg-[var(--surface)]/60'
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#BB3544]">
              Danger Assessments
            </p>
            <p className="text-[24px] font-semibold tracking-[-0.6px] text-[#BB3544] mt-1 tabular-nums">
              {dangerCount}
            </p>
            <p className="text-[12px] text-[var(--text-muted)] mt-1">
              High risk of expiring before sell-through
            </p>
          </button>

          {/* ring-inset draws the thick yellow border inside the cell so dividers stay intact */}
          <button
            type="button"
            onClick={() => setLevelFilter(levelFilter === 'WARNING' ? '' : 'WARNING')}
            className={`text-left p-5 cursor-pointer transition-colors ${
              levelFilter === 'WARNING'
                ? 'ring-2 ring-inset ring-[#af7510] relative z-10'
                : 'hover:bg-[var(--surface)]/60'
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#af7510]">
              Warning Assessments
            </p>
            <p className="text-[24px] font-semibold tracking-[-0.6px] text-[#af7510] mt-1 tabular-nums">
              {warningCount}
            </p>
            <p className="text-[12px] text-[var(--text-muted)] mt-1">
              Moderate spoilage risk — monitor closely
            </p>
          </button>

          <div className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
              Products Checked
            </p>
            <p className="text-[24px] font-semibold tracking-[-0.6px] text-[var(--text-primary)] mt-1 tabular-nums">
              {uniqueSkusChecked}
            </p>
            <p className="text-[12px] text-[var(--text-muted)] mt-1">Unique SKUs evaluated</p>
          </div>
        </div>
      </div>

      {/* Search, Severity Tabs & Bulk Delete Toolbar */}
      <div className="erp-panel p-3 flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.65}
            stroke="currentColor"
            className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 1 0 6.05 6.05a7.5 7.5 0 0 0 10.6 10.6Z"
            />
          </svg>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search product, message, or check #..."
            className="erp-input w-full !pl-9 placeholder:text-[var(--text-muted)]/60"
          />
        </div>

        {/* Severity Filter Segmented Tabs */}
        <div className="erp-surface !rounded-[9px] p-0.5 inline-flex items-center text-xs font-semibold">
          {[
            { label: 'All Checks', val: '' },
            { label: 'Danger', val: 'DANGER' },
            { label: 'Warning', val: 'WARNING' },
          ].map((tab) => (
            <button
              key={tab.val}
              type="button"
              onClick={() => setLevelFilter(tab.val)}
              className={`px-3 py-1.5 rounded-[7px] transition-colors cursor-pointer whitespace-nowrap ${
                levelFilter === tab.val
                  ? 'bg-[var(--inverse-ground)] text-[var(--inverse-text)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Bulk Delete Action Bar */}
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

      {/* Main Spoilage Check Table */}
      {loading ? (
        <div className="erp-panel py-12 text-center text-[var(--text-muted)] text-sm">
          Loading spoilage checks...
        </div>
      ) : (
        <SpoilCheckTable
          records={filteredRecords}
          ordering={ordering}
          onSortChange={setOrdering}
          selectedIds={selectedIds}
          onToggleSelect={(id) =>
            setSelectedIds((prev) =>
              prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
            )
          }
          onToggleSelectAll={handleToggleSelectAll}
          onDeleteClick={(id) => setDeleteTargetId(id)}
        />
      )}

      {/* Run Spoilage Check Form Modal */}
      {showFormModal && (
        <Modal
          onClose={() => setShowFormModal(false)}
          title="Run Spoilage Check"
          maxWidth="max-w-md"
          closeOnBackdrop
        >
          <SpoilCheckForm onSuccess={handleFormSuccess} />
        </Modal>
      )}

      {/* Single Delete Confirmation Modal */}
      {deleteTargetId !== null && (
        <Modal
          onClose={() => setDeleteTargetId(null)}
          title={`Delete Check #${deleteTargetId}`}
          maxWidth="max-w-sm"
          closeOnBackdrop
          busy={isDeleting}
        >
          <p className="text-sm text-[var(--text-muted)] mb-5">
            Are you sure you want to delete this spoilage check record?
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
