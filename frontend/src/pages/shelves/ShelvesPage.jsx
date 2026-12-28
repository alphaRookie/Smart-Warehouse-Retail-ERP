import { useState, useEffect, useCallback, useMemo } from 'react';
import toast from 'react-hot-toast';
import API from '../../api/axios';
import { isWorker } from '../../utils/Permissions';
import ShelfCard from '../../components/shelves/ShelfCard';
import ShelfForm from '../../components/shelves/ShelfForm';
import FormDropdown from '../../components/customs/FormDropdown';
import Modal from '../../components/customs/Modal';

export default function ShelvesPage() {
  const [shelves, setShelves] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filter & sort states
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [capacityFilter, setCapacityFilter] = useState(''); // '' | 'nearly_full' | 'plenty_space' | 'empty'
  const [sortBy, setSortBy] = useState('id'); // 'id' | '-utilization' | 'utilization'

  // Modal state for creating/editing a shelf
  const [editingShelf, setEditingShelf] = useState(null);
  const [showFormModal, setShowFormModal] = useState(false);

  // Track which shelf is waiting for delete confirmation (null = modal closed)
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const canManage = !isWorker();

  // Fetch all shelves from Django (handles both plain arrays and paginated responses)
  const fetchShelves = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get('/inventory/shelf');
      const list = Array.isArray(res.data) ? res.data : res.data.results || [];
      setShelves(list);
    } catch (err) {
      console.error('Failed to load shelves:', err);
      toast.error('Failed to load shelves.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchShelves();
  }, [fetchShelves]);

  // Precompute fill % once, then filter & sort locally for instant feedback
  const filteredShelves = useMemo(() => {
    let list = shelves.map((s) => {
      const pctg =
        s.max_shelf_capacity > 0 ? (s.current_stock / s.max_shelf_capacity) * 100 : 0;
      return { ...s, _pctg: pctg };
    });

    // 1. Search by shelf ID, category, or any active product seated on it
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((s) => {
        const matchesMeta =
          String(s.id).includes(q) || s.category?.toLowerCase().includes(q);
        const matchesProduct = (s.product_allocations || []).some(
          (a) =>
            a.quantity > 0 &&
            !a.product?.is_deleted &&
            !a.product?.is_expired &&
            a.product?.name?.toLowerCase().includes(q)
        );
        return matchesMeta || matchesProduct;
      });
    }

    // 2. Filter by storage category
    if (categoryFilter) {
      list = list.filter((s) => s.category === categoryFilter);
    }

    // 3. Filter by capacity utilization bucket
    if (capacityFilter === 'nearly_full') {
      list = list.filter((s) => s._pctg >= 80);
    } else if (capacityFilter === 'plenty_space') {
      list = list.filter((s) => s._pctg > 0 && s._pctg <= 25);
    } else if (capacityFilter === 'empty') {
      list = list.filter((s) => Number(s.current_stock) === 0);
    }

    // 4. Sort by shelf ID or load %
    list.sort((a, b) => {
      if (sortBy === '-utilization') return b._pctg - a._pctg;
      if (sortBy === 'utilization') return a._pctg - b._pctg;
      return a.id - b.id;
    });

    return list;
  }, [shelves, search, categoryFilter, capacityFilter, sortBy]);

  // Quick warehouse-wide capacity summary for the header subtitle
  const totalUsed = shelves.reduce((sum, s) => sum + Number(s.current_stock || 0), 0);
  const totalCap = shelves.reduce((sum, s) => sum + Number(s.max_shelf_capacity || 0), 0);
  const overallPctg = totalCap > 0 ? ((totalUsed / totalCap) * 100).toFixed(1) : '0.0';

  // Run delete only after user confirms inside the modal
  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    try {
      await API.delete(`/inventory/shelf/${deleteTargetId}`);
      toast.success(`Shelf #${deleteTargetId} deleted!`);
      setDeleteTargetId(null);
      fetchShelves();
    } catch (err) {
      console.error('Failed to delete shelf:', err);
      toast.error(err.response?.data?.detail || 'Failed to delete shelf.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[24px] font-semibold tracking-[-0.8px] text-[var(--text-primary)]">
              Shelves
            </h1>
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--hairline)] tabular-nums">
              {filteredShelves.length}
            </span>
          </div>
          <p className="text-sm text-[var(--text-muted)] mt-0.5 tabular-nums">
            Warehouse usage:{' '}
            <strong className="text-[var(--text-primary)]">{totalUsed}</strong> / {totalCap} units (
            {overallPctg}% full)
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => {
              setEditingShelf(null);
              setShowFormModal(true);
            }}
            className="erp-btn-primary"
          >
            + Add Shelf
          </button>
        )}
      </div>

      {/* Search, Filter & Sort Toolbar */}
      <div className="erp-panel p-3.5 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search shelf # or product..."
          className="erp-input w-full sm:w-64 placeholder:text-[var(--text-muted)]"
        />

        <FormDropdown
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={[
            { value: '', label: 'All Categories' },
            { value: 'PERISHABLE', label: 'Perishable Goods' },
            { value: 'NON_PERISHABLE', label: 'Non-Perishable Goods' },
            { value: 'FROZEN', label: 'Frozen Food' },
            { value: 'HAZMAT', label: 'Hazardous Materials' },
          ]}
        />

        <FormDropdown
          value={capacityFilter}
          onChange={setCapacityFilter}
          options={[
            { value: '', label: 'All Capacity Levels' },
            { value: 'nearly_full', label: 'Nearly Full (≥ 80%)' },
            { value: 'plenty_space', label: 'Plenty of Space (1–25%)' },
            { value: 'empty', label: 'Empty (0 units)' },
          ]}
        />

        <FormDropdown
          value={sortBy}
          onChange={setSortBy}
          options={[
            { value: 'id', label: 'Sort: Shelf ID (ASC)' },
            { value: '-utilization', label: 'Sort: Most Loaded' },
            { value: 'utilization', label: 'Sort: Least Loaded' },
          ]}
        />

        {(search || categoryFilter || capacityFilter) && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryFilter('');
              setCapacityFilter('');
            }}
            className="erp-btn-ghost underline underline-offset-2"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Responsive Shelf Card Grid */}
      {loading ? (
        <div className="py-12 text-center text-[var(--text-muted)] text-sm">
          Loading shelves...
        </div>
      ) : filteredShelves.length === 0 ? (
        <div className="erp-panel py-12 text-center text-[var(--text-muted)] text-sm">
          No shelves match your current search or filter.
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
        <Modal
          onClose={() => setShowFormModal(false)}
          title={editingShelf ? `Edit Shelf #${editingShelf.id}` : 'Add New Shelf'}
        >
          <ShelfForm
            initialData={editingShelf}
            onSuccess={() => {
              setShowFormModal(false);
              fetchShelves();
            }}
          />
        </Modal>
      )}

      {/* Delete Confirmation Popup */}
      {deleteTargetId !== null && (
        <Modal
          onClose={() => setDeleteTargetId(null)}
          title="Delete Shelf"
          maxWidth="max-w-sm"
          closeOnBackdrop
          busy={isDeleting}
        >
          <p className="text-sm text-[var(--text-muted)] mb-5">
            Are you sure you want to delete Shelf #{deleteTargetId}?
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
    </div>
  );
}
