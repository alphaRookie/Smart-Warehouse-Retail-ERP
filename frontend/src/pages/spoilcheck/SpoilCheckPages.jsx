import { useState, useEffect, useCallback, useMemo } from 'react';
import API from '../../api/axios';
import SpoilCheckTable from '../../components/spoilcheck/SpoilageCheckTable';
import SpoilCheckForm from '../../components/spoilcheck/SpoilCheckForm';
import toast from 'react-hot-toast';

export default function SpoilCheckPage() {
  const [spoilnotif, setSpoilNotif] = useState([]);
  const [loading, setLoading] = useState(true); // tracks initial page load
  const [showFormModal, setShowFormModal] = useState(false); // controls Run Spoilage Check modal

  // Filter & sort states
  const [levelFilter, setLevelFilter] = useState(''); // '' | 'DANGER' | 'WARNING'
  const [searchQuery, setSearchQuery] = useState('');
  const [ordering, setOrdering] = useState('-created_at'); // newest checks first

  // Bulk delete & single delete confirmation modal
  const [selectedIds, setSelectedIds] = useState([]);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Fetch spoilage check history from Django
  const fetchInitialData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get('/inventory/spoilage-notif');
      const list = Array.isArray(res.data) ? res.data : res.data.results || [];
      setSpoilNotif(list);
      setSelectedIds([]);
    } catch (err) {
      console.error('Error fetching spoilage notification history:', err);
      toast.error('Failed to load spoilage check history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  // Re-fetch list & close modal after SpoilCheckForm finishes running a new check
  const handleFormSuccess = async () => {
    await fetchInitialData();
    setShowFormModal(false);
  };

  // Filter by risk level + search query, then sort by chosen column
  const filteredRecords = useMemo(() => {
    let list = spoilnotif.filter((item) => {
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

  // Live KPI summary counts across all check records
  const dangerCount = spoilnotif.filter((s) => s.level === 'DANGER').length;
  const warningCount = spoilnotif.filter((s) => s.level === 'WARNING').length;
  const uniqueSkusChecked = new Set(
    spoilnotif.map((s) => s.product_obj?.id ?? s.product?.id ?? s.product).filter(Boolean)
  ).size;

  // Delete single record after user confirms inside popup
  const confirmDeleteSingle = async () => {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    try {
      await API.delete(`/inventory/spoilage-notif/${deleteTargetId}`);
      toast.success(`Spoilage check #${deleteTargetId} deleted.`);
      setDeleteTargetId(null);
      fetchInitialData();
    } catch {
      toast.error('Failed to delete spoilage check record.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Delete all checked records in bulk
  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    setIsDeleting(true);
    try {
      await Promise.all(selectedIds.map((id) => API.delete(`/inventory/spoilage-notif/${id}`)));
      toast.success(`Deleted ${selectedIds.length} records.`);
      fetchInitialData();
    } catch {
      toast.error('Some records could not be deleted.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header & Run Spoilage Check CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Spoilage Management ({filteredRecords.length})
          </h1>
          <p className="text-sm text-gray-500">
            Check the possibility of product spoilage and track historical risk assessments
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowFormModal(true)}
          className="px-4 py-2 text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg shadow-xs transition-colors cursor-pointer"
        >
          + Run Spoilage Check
        </button>
      </div>

      {/* Top Risk KPI Summary Cards (click to filter by severity) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setLevelFilter(levelFilter === 'DANGER' ? '' : 'DANGER')}
          className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
            levelFilter === 'DANGER'
              ? 'bg-rose-50 border-rose-400 ring-1 ring-rose-400'
              : 'bg-white border-gray-200 hover:border-rose-300'
          }`}
        >
          <p className="text-xs font-semibold text-rose-600 uppercase">Danger Assessments</p>
          <p className="text-2xl font-bold text-rose-700 mt-1">{dangerCount}</p>
          <p className="text-[11px] text-gray-500 mt-0.5">High risk of expiring before sell-through</p>
        </button>

        <button
          type="button"
          onClick={() => setLevelFilter(levelFilter === 'WARNING' ? '' : 'WARNING')}
          className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
            levelFilter === 'WARNING'
              ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-400'
              : 'bg-white border-gray-200 hover:border-amber-300'
          }`}
        >
          <p className="text-xs font-semibold text-amber-700 uppercase">Warning Assessments</p>
          <p className="text-2xl font-bold text-amber-700 mt-1">{warningCount}</p>
          <p className="text-[11px] text-gray-500 mt-0.5">Moderate spoilage risk — monitor closely</p>
        </button>

        <div className="bg-white p-4 rounded-xl border border-gray-200">
          <p className="text-xs font-semibold text-gray-500 uppercase">Products Checked</p>
          <p className="text-2xl font-bold text-indigo-600 mt-1">{uniqueSkusChecked}</p>
          <p className="text-[11px] text-gray-500 mt-0.5">Unique SKUs evaluated</p>
        </div>
      </div>

      {/* Search, Severity Tabs & Bulk Action Toolbar */}
      <div className="bg-white p-3 rounded-xl border border-gray-200 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search product, message, or check #..."
          className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg w-64 focus:ring-indigo-500 focus:border-indigo-500"
        />

        {/* Risk Level Filter Pills */}
        <div className="inline-flex rounded-lg border border-gray-300 bg-gray-50 p-0.5 text-xs font-semibold">
          {[
            { label: 'All Checks', val: '' },
            { label: 'Danger', val: 'DANGER' },
            { label: 'Warning', val: 'WARNING' },
          ].map((tab) => (
            <button
              key={tab.val}
              type="button"
              onClick={() => setLevelFilter(tab.val)}
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                levelFilter === tab.val
                  ? 'bg-indigo-600 text-white'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Bulk Delete Bar */}
        {selectedIds.length > 0 && (
          <div className="ml-auto flex items-center gap-3 bg-rose-50/90 border border-rose-200 px-3.5 py-1.5 rounded-lg">
            <span className="text-xs font-semibold text-rose-800">
              {selectedIds.length} selected
            </span>
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleBulkDelete}
              className="px-2.5 py-1 text-xs font-semibold bg-rose-600 text-white rounded-md hover:bg-rose-700 cursor-pointer"
            >
              {isDeleting ? 'Deleting...' : 'Delete Selected'}
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs font-medium text-rose-700 hover:text-rose-950 cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Main Spoilage Check Table */}
      {loading ? (
        <div className="py-12 text-center text-gray-400 text-sm">Loading spoilage checks...</div>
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
          onToggleSelectAll={() =>
            setSelectedIds(
              selectedIds.length === filteredRecords.length ? [] : filteredRecords.map((r) => r.id)
            )
          }
          onDeleteClick={(id) => setDeleteTargetId(id)}
        />
      )}

      {/* Modal Wrapper around your existing SpoilCheckForm */}
      {showFormModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-bold text-gray-900">Run Spoilage Check</h2>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <SpoilCheckForm
              initialData={null}
              onSuccess={handleFormSuccess}
            />
          </div>
        </div>
      )}

      {/* Single Delete Confirmation Modal */}
      {deleteTargetId !== null && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-gray-900">Delete Check #{deleteTargetId}?</h3>
            <p className="text-sm text-gray-600">
              Are you sure you want to delete this spoilage check record?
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
                onClick={confirmDeleteSingle}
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
