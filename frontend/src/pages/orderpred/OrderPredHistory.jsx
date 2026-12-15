import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import API from '../../api/axios';
import OrderPredTable from '../../components/orderpred/OrderPredTable';
import toast from 'react-hot-toast';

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
    let list = orderpred.filter((op) => {
      // Filter by restock actionability ('restock_needed' vs 'sufficient')
      const orderQty = Number(op.order_suggestion || 0);
      if (restockFilter === 'restock_needed' && orderQty <= 0) return false;
      if (restockFilter === 'sufficient' && orderQty > 0) return false;

      // Search by product name or prediction #ID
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

    // Dynamic sorting by chosen column header
    const desc = ordering.startsWith('-');
    const field = desc ? ordering.slice(1) : ordering;

    list.sort((a, b) => {
      if (field === 'target_timing') {
        const diff = new Date(a.target_timing).getTime() - new Date(b.target_timing).getTime();
        return desc ? -diff : diff;
      }
      const diff = Number(a[field] || 0) - Number(b[field] || 0);
      return desc ? -diff : diff;
    });

    return list;
  }, [orderpred, searchQuery, restockFilter, ordering]);

  // Live KPI metrics computed across filtered predictions
  const totalPredictedDemand = filteredPredictions.reduce(
    (sum, op) => sum + Number(op.demand_prediction || 0),
    0
  );
  const totalSuggestedOrder = filteredPredictions.reduce(
    (sum, op) => sum + Number(op.order_suggestion || 0),
    0
  );
  const restockAlertCount = filteredPredictions.filter(
    (op) => Number(op.order_suggestion || 0) > 0
  ).length;

  // Export selected rows to CSV for supplier purchase orders
  const handleExportCsv = () => {
    const rowsToExport = filteredPredictions.filter((op) => selectedIds.includes(op.id));
    if (!rowsToExport.length) return;

    const header = ['Prediction ID', 'Product', 'Predicted Demand', 'Order Suggestion', 'Target Date'];
    const csvRows = [
      header.join(','),
      ...rowsToExport.map((op) => {
        const prodName = op.product_obj?.name || op.product?.name || op.product_name || `Product #${op.product}`;
        return [
          op.id,
          `"${prodName.replace(/"/g, '""')}"`,
          op.demand_prediction,
          op.order_suggestion,
          op.target_timing,
        ].join(',');
      }),
    ];

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `order_predictions_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Delete single prediction record after confirmation modal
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

  // Bulk delete all checked records
  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    setIsDeleting(true);
    try {
      await Promise.all(selectedIds.map((id) => API.delete(`/inventory/predictions/${id}`)));
      toast.success(`Deleted ${selectedIds.length} prediction records.`);
      fetchInitialData();
    } catch {
      toast.error('Some prediction records could not be deleted.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header + Direct Link to Run New Forecast */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Order Prediction History ({filteredPredictions.length})</h1>
          <p className="text-sm text-gray-500 mt-1">
            Track all records of order predictions check. <br/> 
            <span className="text-indigo-600 font-medium">Note:</span> Grouped by future target prediction date (unlike sales, which grouped by when they were occurred).
          </p>
        </div>

        <Link
          to="/orderpred/forecast"
          className="px-4 py-2 text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg shadow-xs transition-colors"
        >
          + Run New Forecast
        </Link>
      </div>

      {/* Top KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <p className="text-xs font-medium text-gray-500 uppercase">Total Predicted Demand</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{totalPredictedDemand} units</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <p className="text-xs font-medium text-gray-500 uppercase">Total Order Suggestion</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">+{totalSuggestedOrder} units</p>
        </div>

        <button
          type="button"
          onClick={() =>
            setRestockFilter(restockFilter === 'restock_needed' ? 'all' : 'restock_needed')
          }
          className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
            restockFilter === 'restock_needed'
              ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-400'
              : 'bg-white border-gray-200 hover:border-amber-300'
          }`}
        >
          <p className="text-xs font-semibold text-amber-700 uppercase">Restock Needed</p>
          <p className="text-2xl font-bold text-amber-700 mt-1">{restockAlertCount} SKUs</p>
          <p className="text-[11px] text-gray-500 mt-0.5">Click to toggle restock-only filter</p>
        </button>
      </div>

      {/* Search, Status Pills & Bulk Action Toolbar */}
      <div className="bg-white p-3 rounded-xl border border-gray-200 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search product or pred #..."
          className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg w-64 focus:ring-indigo-500 focus:border-indigo-500"
        />

        {/* Actionability Filter Pills */}
        <div className="inline-flex rounded-lg border border-gray-300 bg-gray-50 p-0.5 text-xs font-semibold">
          {[
            { label: 'All Forecasts', val: 'all' },
            { label: 'Restock Needed', val: 'restock_needed' },
            { label: 'Stock Sufficient', val: 'sufficient' },
          ].map((tab) => (
            <button
              key={tab.val}
              type="button"
              onClick={() => setRestockFilter(tab.val)}
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                restockFilter === tab.val
                  ? 'bg-indigo-600 text-white'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Bulk CSV Export & Delete Bar */}
        {selectedIds.length > 0 && (
          <div className="ml-auto flex items-center gap-3 bg-indigo-50/90 border border-indigo-200 px-3.5 py-1.5 rounded-lg">
            <span className="text-xs font-semibold text-indigo-800">
              {selectedIds.length} selected
            </span>
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-2.5 py-1 text-xs font-semibold bg-indigo-600 text-white rounded-md hover:bg-indigo-700 cursor-pointer"
            >
              Export PO CSV
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleBulkDelete}
              className="px-2.5 py-1 text-xs font-semibold bg-rose-600 text-white rounded-md hover:bg-rose-700 cursor-pointer"
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs font-medium text-indigo-700 hover:text-indigo-950 cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Main Predictions Table */}
      {loading ? (
        <div className="py-12 text-center text-gray-400 text-sm">Loading order predictions...</div>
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

      {/* Single Delete Confirmation Modal */}
      {deleteTargetId !== null && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-gray-900">Delete Prediction #{deleteTargetId}?</h3>
            <p className="text-sm text-gray-600">
              Are you sure you want to delete this order prediction record?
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
