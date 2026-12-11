import { useState, useEffect, useCallback, useMemo } from 'react';
import API from '../../api/axios';
import { isWorker } from '../../utils/Permissions';
import ShelfCard from '../../components/shelves/ShelfCard';
import ShelfForm from '../../components/shelves/ShelfForm';

export default function ShelvesPage() {
  const [shelves, setShelves] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filter & sort states
  const [categoryFilter, setCategoryFilter] = useState('');
  const [capacityFilter, setCapacityFilter] = useState(''); // '' | 'nearly_full' | 'available' | 'empty'
  const [sortBy, setSortBy] = useState('id'); // 'id' | '-utilization' | 'utilization'

  // Modal state for creating/editing a shelf
  const [editingShelf, setEditingShelf] = useState(null);
  const [showFormModal, setShowFormModal] = useState(false);

  const canManage = !isWorker();

  // Fetch all shelves from Django
  const fetchShelves = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get('/inventory/shelf'); // check exact route in inventory/urls.py
      const list = Array.isArray(res.data) ? res.data : res.data.results || [];
      setShelves(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchShelves();
  }, [fetchShelves]);

  // Apply category filter, capacity threshold filter, and sorting locally
  const filteredShelves = useMemo(() => {
    let list = shelves.map((s) => {
      const pctg =
        s.max_shelf_capacity > 0 ? (s.current_stock / s.max_shelf_capacity) * 100 : 0;
      return { ...s, _pctg: pctg };
    });

    if (categoryFilter) {
      list = list.filter((s) => s.category === categoryFilter);
    }

    // Capacity filter buckets (mutually clear & accurate labels)
    if (capacityFilter === 'nearly_full') {
      list = list.filter((s) => s._pctg >= 80); // 80% - 100% full (low space left)
    } else if (capacityFilter === 'plenty_space') {
      list = list.filter((s) => s._pctg > 0 && s._pctg <= 25); // 1% - 25% full (plenty of space left)
    } else if (capacityFilter === 'empty') {
      list = list.filter((s) => Number(s.current_stock) === 0); // 0% full
    }

    list.sort((a, b) => {
      if (sortBy === '-utilization') return b._pctg - a._pctg;
      if (sortBy === 'utilization') return a._pctg - b._pctg;
      return a.id - b.id;
    });

    return list;
  }, [shelves, categoryFilter, capacityFilter, sortBy]);

  // Quick warehouse-wide capacity summary
  const totalUsed = shelves.reduce((sum, s) => sum + Number(s.current_stock || 0), 0);
  const totalCap = shelves.reduce((sum, s) => sum + Number(s.max_shelf_capacity || 0), 0);
  const overallPctg = totalCap > 0 ? ((totalUsed / totalCap) * 100).toFixed(1) : '0.0';

  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // delete only after user clicks "Yes, Delete" inside the popup
  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    try {
      await API.delete(`/inventory/shelf/${deleteTargetId}`); 
      setDeleteTargetId(null); // close popup
      fetchShelves();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + Overall Warehouse Capacity Pill */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Shelves ({filteredShelves.length})</h1>
          <p className="text-sm text-gray-500">
            Warehouse usage: <strong>{totalUsed}</strong> / {totalCap} units ({overallPctg}% full)
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => {
              setEditingShelf(null);
              setShowFormModal(true);
            }}
            className="px-4 py-2 text-sm font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
          >
            + Add Shelf
          </button>
        )}
      </div>

      {/* Filter & Sort Toolbar */}
      <div className="bg-white p-3 rounded-xl border border-gray-200 flex flex-wrap items-center gap-3">
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white"
        >
          <option value="">All Categories</option>
          <option value="PERISHABLE">Perishable Goods</option>
          <option value="NON_PERISHABLE">Non-Perishable Goods</option>
          <option value="FROZEN">Frozen Food</option>
          <option value="HAZMAT">Hazardous Materials</option>
        </select>

        <select
          value={capacityFilter}
          onChange={(e) => setCapacityFilter(e.target.value)}
          className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white"
        >
          <option value="">All Capacity Levels</option>
          <option value="nearly_full">Nearly Full (≥ 80%)</option>
          <option value="plenty_space">Plenty of Space (&lt; 25%)</option>
          <option value="empty">Empty (0 units)</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white"
        >
          <option value="id">Sort: Shelf ID (ASC)</option>
          <option value="-utilization">Sort: Most Loads</option>
          <option value="utilization">Sort: Least Loads</option>
        </select>

        {(categoryFilter || capacityFilter) && (
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('');
              setCapacityFilter('');
            }}
            className="text-xs text-gray-500 hover:text-gray-900 underline"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Responsive Shelf Card Grid */}
      {loading ? (
        <div className="py-12 text-center text-gray-400 text-sm">Loading shelves...</div>
      ) : filteredShelves.length === 0 ? (
        <div className="py-12 text-center text-gray-400 text-sm bg-white rounded-xl border border-gray-200">
          No shelves match your current filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredShelves.map((shelf) => (
            <ShelfCard
              key={shelf.id}
              shelf={shelf}
              canManage={canManage}
              onEditClick={(s) => {
                setEditingShelf(s);
                setShowFormModal(true);
              }}
              onDeleteClick={(id) => setDeleteTargetId(id)} 
            />
          ))}
        </div>
      )}

      {/* Modal Wrapper around ShelfForm */}
      {showFormModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold">
                {editingShelf ? `Edit Shelf #${editingShelf.id}` : 'Create New Shelf'}
              </h2>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="text-gray-400 hover:text-gray-700"
              >
                ✕
              </button>
            </div>
            <ShelfForm
              initialData={editingShelf}
              onSuccess={() => {
                setShowFormModal(false);
                fetchShelves();
              }}
            />
          </div>
        </div>
      )}

      {/* Custom Delete Confirmation Popup */}
      {deleteTargetId !== null && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-gray-900">Delete Shelf?</h3>
            <p className="text-sm text-gray-600">
              Are you sure you want to delete this Shelf?
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTargetId(null)}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDelete}
                className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg disabled:opacity-50"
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
