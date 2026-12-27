import { useState, useEffect, useCallback, useMemo } from 'react';
import API from '../../api/axios';
import toast from 'react-hot-toast';
import { isWorker } from '../../utils/Permissions';
import ProductTable, { ALL_PRODUCT_COLUMNS } from '../../components/products/ProductTable';
import ProductForm from '../../components/products/ProductForm';
import FormDropdown from '../../components/customs/FormDropdown';
import AutoClose from '../../components/customs/AutoClose';
import Modal from '../../components/customs/Modal';
import exportToCsv from '../../utils/CsvExport';

const STORAGE_KEY = 'erp_product_visible_cols';

export default function ProductsPage() {
  const [rawProducts, setRawProducts] = useState([]);
  const [serverTotal, setServerTotal] = useState(null);
  const [loading, setLoading] = useState(true);

  // Filter, sort & pagination states
  const [search, setSearch] = useState('');
  const [weatherType, setWeatherType] = useState('');
  const [expiryFilter, setExpiryFilter] = useState(''); // '' | 'expiring_soon' | 'expired'
  const [deletedFilter, setDeletedFilter] = useState('active'); // 'active' | 'deleted' | 'all'
  const [ordering, setOrdering] = useState('name');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // persist column layout in localStorage so user preferences survive refresh
  const [showColMenu, setShowColMenu] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved
      ? JSON.parse(saved)
      : ALL_PRODUCT_COLUMNS.filter((c) => c.defaultVisible).map((c) => c.key);
  });

  // Bulk selection & modal states
  const [selectedIds, setSelectedIds] = useState([]);
  const [editingProduct, setEditingProduct] = useState(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const canManage = !isWorker();

  // Save toggled columns in localStorage so the selected layout stays remembered after refresh
  const toggleColumn = (colKey) => {
    setVisibleColumns((prev) => {
      const next = prev.includes(colKey)
        ? prev.filter((k) => k !== colKey)
        : [...prev, colKey];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  // Fetch products from Django (matches singular '/inventory/product' route used in ProductForm)
  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        page,
        page_size: pageSize,
        ordering,
        ...(search ? { search } : {}),
        ...(weatherType ? { type: weatherType } : {}),
        ...(deletedFilter === 'deleted' ? { is_deleted: true } : {}),
        ...(deletedFilter === 'all' ? { include_deleted: true } : {}),
      };
      const res = await API.get('/inventory/product', { params });
      if (Array.isArray(res.data)) {
        setRawProducts(res.data);
        setServerTotal(null); // Backend returned plain list; slice pages locally
      } else {
        setRawProducts(res.data.results || []);
        setServerTotal(res.data.count ?? 0);
      }
      setSelectedIds([]);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, ordering, search, weatherType, deletedFilter]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  // filter and sort locally in useMemo for instant UI feedback without extra API round-trips
  const processedProducts = useMemo(() => {
    let list = [...rawProducts];

    // 1. Active vs soft-deleted filter
    if (deletedFilter === 'active') {
      list = list.filter((p) => !p.is_deleted);
    } else if (deletedFilter === 'deleted') {
      list = list.filter((p) => p.is_deleted);
    }

    // 2. Search by product name
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((p) => p.name?.toLowerCase().includes(q));
    }

    // 3. Filter by weather behavior
    if (weatherType) {
      list = list.filter((p) => p.type === weatherType);
    }

    // 4. Filter by expiry status
    if (expiryFilter === 'expired') {
      list = list.filter((p) => p.is_expired);
    } else if (expiryFilter === 'expiring_soon') {
      list = list.filter((p) => !p.is_expired && p.shelf_life !== undefined && p.shelf_life <= 7);
    }

    // 5. Sort by selected column ('field' = asc, '-field' = desc)
    const isDesc = ordering.startsWith('-');
    const field = isDesc ? ordering.slice(1) : ordering;

    list.sort((a, b) => {
      let valA;
      let valB;

      if (field === 'margin') {
        valA =
          Number(a.selling_price) > 0
            ? (Number(a.selling_price) - Number(a.unit_cost)) / Number(a.selling_price)
            : 0;
        valB =
          Number(b.selling_price) > 0
            ? (Number(b.selling_price) - Number(b.unit_cost)) / Number(b.selling_price)
            : 0;
      } else if (['quantity', 'unit_cost', 'selling_price'].includes(field)) {
        valA = Number(a[field] ?? 0);
        valB = Number(b[field] ?? 0);
      } else {
        valA = String(a[field] ?? '').toLowerCase();
        valB = String(b[field] ?? '').toLowerCase();
      }

      if (valA < valB) return isDesc ? 1 : -1;
      if (valA > valB) return isDesc ? -1 : 1;
      return 0;
    });

    return list;
  }, [rawProducts, search, weatherType, expiryFilter, deletedFilter, ordering]);

  // Slice locally when Django returns a full unpaginated array
  const totalCount = serverTotal !== null ? serverTotal : processedProducts.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const displayedProducts =
    serverTotal !== null
      ? processedProducts
      : processedProducts.slice((page - 1) * pageSize, page * pageSize);

  // Only target active products so we don't try to soft-delete already deleted rows
  const activeSelectedIds = displayedProducts
    .filter((p) => selectedIds.includes(p.id) && !p.is_deleted)
    .map((p) => p.id);

  // Export checked rows to CSV
  const handleExportCsv = () => {
    const rows = displayedProducts
      .filter((p) => selectedIds.includes(p.id))
      .map((p) => [p.id, p.name, p.type, p.quantity, p.unit_cost, p.selling_price, p.expire_date]);
    exportToCsv('products_export', ['ID', 'Name', 'Weather Type', 'Quantity', 'Unit Cost', 'Selling Price', 'Expire Date'], rows);
  };

  // Runs soft-delete only after user confirms inside the popup
  const confirmSoftDelete = async () => {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    try {
      await API.patch(`/inventory/product/${deleteTargetId}`, { is_deleted: true }); // flips 'is_deleted' flag
      toast.success(`Product #${deleteTargetId} deleted.`);
      setDeleteTargetId(null); // close popup
      fetchProducts();
    } catch {
      toast.error('Failed to delete product.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Soft-delete all checked active products in parallel only after user confirms in modal
  const handleBulkSoftDelete = async () => {
    if (!activeSelectedIds.length) return;
    setIsDeleting(true);
    try {
      await Promise.all(
        activeSelectedIds.map((id) => API.patch(`/inventory/product/${id}`, { is_deleted: true }))
      );
      toast.success(`Deleted ${activeSelectedIds.length} products.`);
      setShowBulkDeleteModal(false);
      fetchProducts();
    } catch {
      toast.error('Some products could not be deleted.');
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
              Products
            </h1>
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--hairline)] tabular-nums">
              {totalCount}
            </span>
          </div>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Manage catalog, pricing, shelf allocations, and expiry
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Column Customizer Dropdown */}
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
            {/* Column picker popover aligned to dropdown radius */}
            {showColMenu && (
              <div className="erp-panel !rounded-[12px] absolute right-0 mt-2 w-56 shadow-lg p-3.5 z-20 space-y-2">
                <p className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider px-1">
                  Show / Hide Columns
                </p>
                {ALL_PRODUCT_COLUMNS.map((col) => (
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

          {/* Primary Action CTA driven by --action-fill in index.css */}
          {canManage && (
            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setShowFormModal(true);
              }}
              className="erp-btn-primary"
            >
              + Add Product
            </button>
          )}
        </div>
      </div>

      {/* Search & Filter Toolbar using .erp-panel and .erp-input recipes */}
      <div className="erp-panel p-3.5 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search product name..."
          className="erp-input w-full sm:w-64 placeholder:text-[var(--text-muted)]"
        />

        <FormDropdown
          value={weatherType}
          onChange={(val) => {
            setWeatherType(val);
            setPage(1);
          }}
          options={[
            { value: '', label: 'All Weather Types' },
            { value: 'HEAT_BOOST', label: 'Heat-Responsive' },
            { value: 'COLD_BOOST', label: 'Cold-Responsive' },
            { value: 'WEATHER_NEUTRAL', label: 'Weather-Neutral' },
          ]}
        />

        <FormDropdown
          value={expiryFilter}
          onChange={(val) => {
            setExpiryFilter(val);
            setPage(1);
          }}
          options={[
            { value: '', label: 'All Expiry Status' },
            { value: 'expiring_soon', label: 'Expiring Soon (≤ 7d)' },
            { value: 'expired', label: 'Expired' },
          ]}
        />

        {/* Keep 34px toolbar height instead of taller .erp-btn-danger */}
        <button
          type="button"
          onClick={() => {
            setDeletedFilter((prev) => (prev === 'active' ? 'all' : 'active'));
            setPage(1);
          }}
          className={
            deletedFilter === 'all'
              ? 'erp-btn-secondary !border-[#BB3544] !text-[#BB3544]'
              : 'erp-btn-secondary'
          }
        >
          {deletedFilter === 'all' ? 'Hide Deleted Product' : 'Show Deleted Product'}
        </button>

        {(search || weatherType || expiryFilter || deletedFilter !== 'active') && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setWeatherType('');
              setExpiryFilter('');
              setDeletedFilter('active');
              setPage(1);
            }}
            className="erp-btn-ghost underline underline-offset-2"
          >
            Clear filters
          </button>
        )}

        {/* Bulk CSV Export & Delete Bar (appears only when >= 1 row is checked) */}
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
            {canManage && activeSelectedIds.length > 0 && (
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setShowBulkDeleteModal(true)}
                className="erp-btn-danger erp-btn-sm"
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Product Data Table */}
      {loading ? (
        <div className="py-12 text-center text-[var(--text-muted)] text-sm">
          Loading products...
        </div>
      ) : (
        <ProductTable
          products={displayedProducts}
          visibleColumns={visibleColumns}
          ordering={ordering}
          onSortChange={(nextOrder) => {
            setOrdering(nextOrder);
            setPage(1);
          }}
          selectedIds={selectedIds}
          onToggleSelect={(id) =>
            setSelectedIds((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
            )
          }
          onToggleSelectAll={() =>
            setSelectedIds((prev) =>
              prev.length === displayedProducts.length ? [] : displayedProducts.map((p) => p.id)
            )
          }
          onEditClick={(prod) => {
            setEditingProduct(prod);
            setShowFormModal(true);
          }}
          onDeleteClick={(id) => setDeleteTargetId(id)}
          onRestoreClick={async (id) => {
            await API.patch(`/inventory/product/${id}`, { is_deleted: false });
            fetchProducts();
          }}
          canManage={canManage}
        />
      )}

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
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="erp-btn-secondary erp-btn-sm disabled:opacity-40"
          >
            Prev
          </button>
          <span className="text-xs text-[var(--text-muted)]">
            Page <strong className="text-[var(--text-primary)]">{page}</strong> of{' '}
            <strong className="text-[var(--text-primary)]">{totalPages}</strong>
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="erp-btn-secondary erp-btn-sm disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>

      {/* Modal Wrapper around ProductForm */}
      {showFormModal && (
        <Modal
          onClose={() => setShowFormModal(false)}
          title={editingProduct ? 'Edit Product' : 'Add New Product'}
        >
          <ProductForm
            initialData={editingProduct}
            onSuccess={() => {
              setShowFormModal(false);
              fetchProducts();
            }}
          />
        </Modal>
      )}

      {/* Single Delete Confirmation Popup */}
      {deleteTargetId !== null && (
        <Modal
          onClose={() => setDeleteTargetId(null)}
          title="Delete Product"
          maxWidth="max-w-sm"
          closeOnBackdrop
          busy={isDeleting}
        >
          <p className="text-sm text-[var(--text-muted)] mb-5">
            Are you sure you want to delete product #{deleteTargetId}?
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
              onClick={confirmSoftDelete}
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
          title={`Delete ${activeSelectedIds.length} Products?`}
          maxWidth="max-w-sm"
          closeOnBackdrop
          busy={isDeleting}
        >
          <p className="text-sm text-[var(--text-muted)] mb-5">
            Are you sure you want to delete {activeSelectedIds.length} selected{' '}
            {activeSelectedIds.length === 1 ? 'product' : 'products'}?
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
              onClick={handleBulkSoftDelete}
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
