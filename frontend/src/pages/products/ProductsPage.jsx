import { useState, useEffect, useCallback, useMemo } from 'react';
import API from '../../api/axios';
import { isWorker } from '../../utils/Permissions';
import ProductTable, { ALL_PRODUCT_COLUMNS } from '../../components/products/ProductTable';
import ProductForm from '../../components/products/ProductForm';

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

  // Column visibility preferences saved in browser localStorage
  const [showColMenu, setShowColMenu] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved
      ? JSON.parse(saved)
      : ALL_PRODUCT_COLUMNS.filter((c) => c.defaultVisible).map((c) => c.key);
  });

  // Bulk selection & modal form state
  const [selectedIds, setSelectedIds] = useState([]);
  const [editingProduct, setEditingProduct] = useState(null);
  const [showFormModal, setShowFormModal] = useState(false);

  const canManage = !isWorker();

  // Save toggled columns in localStorage so the selected layout remembered even after refresh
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

  // Apply local filtering + sorting inside useMemo so table controls always respond immediately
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
        valA = Number(a.selling_price) > 0 ? (Number(a.selling_price) - Number(a.unit_cost)) / Number(a.selling_price) : 0;
        valB = Number(b.selling_price) > 0 ? (Number(b.selling_price) - Number(b.unit_cost)) / Number(b.selling_price) : 0;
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

  // Export checked rows to CSV
  const handleExportCsv = () => {
    const rows = displayedProducts.filter((p) => selectedIds.includes(p.id));
    const headers = ['ID', 'Name', 'Weather Type', 'Quantity', 'Unit Cost', 'Selling Price', 'Expire Date'];
    const csv = [
      headers.join(','),
      ...rows.map((r) =>
        [r.id, `"${r.name}"`, r.type, r.quantity, r.unit_cost, r.selling_price, r.expire_date].join(',')
      ),
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'products_export.csv';
    a.click();
  };

  // Track which product is waiting for delete confirmation (null = modal closed)
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Runs soft-delete only after user clicks "Yes, Delete" inside the popup
  const confirmSoftDelete = async () => {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    try {
      await API.delete(`/inventory/product/${deleteTargetId}`, { is_deleted: true }); // custom soft-delete flips 'is_deleted' flag
      setDeleteTargetId(null); // close popup
      fetchProducts();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Products ({totalCount})</h1>
          <p className="text-sm text-gray-500">Manage catalog, pricing, shelf allocations, and expiry</p>
        </div>

        <div className="flex items-center gap-2">
          {/* Column Customizer Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowColMenu((prev) => !prev)}
              className="px-3 py-2 text-sm font-medium bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              Columns ({visibleColumns.length})
            </button>
            {showColMenu && (
              <div className="absolute right-0 mt-2 w-52 bg-white border border-gray-200 rounded-xl shadow-lg p-3 z-20 space-y-2">
                <p className="text-xs font-semibold text-gray-400 uppercase">Show / Hide Columns</p>
                {ALL_PRODUCT_COLUMNS.map((col) => (
                  <label key={col.key} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={visibleColumns.includes(col.key)}
                      onChange={() => toggleColumn(col.key)}
                      className="rounded text-indigo-600"
                    />
                    <span>{col.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {canManage && (
            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setShowFormModal(true);
              }}
              className="px-4 py-2 text-sm font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
            >
              + Add Product
            </button>
          )}
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white p-3 rounded-xl border border-gray-200 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search product name..."
          className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg w-64 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
        />

        <select
          value={weatherType}
          onChange={(e) => {
            setWeatherType(e.target.value);
            setPage(1);
          }}
          className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white"
        >
          <option value="">All Weather Types</option>
          <option value="HEAT_BOOST">Heat-Responsive</option>
          <option value="COLD_BOOST">Cold-Responsive</option>
          <option value="WEATHER_NEUTRAL">Weather-Neutral</option>
        </select>

        <select
          value={expiryFilter}
          onChange={(e) => {
            setExpiryFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white"
        >
          <option value="">All Expiry Status</option>
          <option value="expiring_soon">Expiring Soon (≤ 7d)</option>
          <option value="expired">Expired</option>
        </select>

        {/* Toggle Active vs Deleted Products Filter */}
        <button
          type="button"
          onClick={() => {
            setDeletedFilter((prev) => (prev === 'active' ? 'all' : 'active')); // flip active-only <-> show all
            setPage(1); // go back to page 1 so we don't get stuck on an empty page
          }}
          className={`px-3 py-1.5 text-sm font-medium rounded-lg border transition-colors ${
            deletedFilter === 'all'
              ? 'bg-rose-50 text-rose-700 border-rose-300'
              : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
          }`}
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
            className="text-xs text-gray-500 hover:text-gray-900 underline"
          >
            Clear filters
          </button>
        )}

        {/* Bulk Action Bar: appears only when >= 1 row is checked */}
        {selectedIds.length > 0 && (
          <div className="ml-auto flex items-center gap-3 bg-indigo-50/90 border border-indigo-200/80 px-3.5 py-1.5 rounded-lg shadow-xs">
            {/* Selected row counter badge */}
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-800">
              {selectedIds.length} selected
            </span>

            <span className="h-4 w-px bg-indigo-300" />

            {/* Primary bulk action: download checked rows as CSV */}
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-2.5 py-1 text-xs font-semibold bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors cursor-pointer"
            >
              Export CSV
            </button>
          </div>
        )}
      </div>

      {/* Product Data Table */}
      {loading ? (
        <div className="py-12 text-center text-gray-400 text-sm">Loading products...</div>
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
      <div className="flex items-center justify-between text-sm text-gray-600">
        <div className="flex items-center gap-2">
          <span>Rows per page:</span>
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            className="border border-gray-300 rounded px-2 py-1 bg-white"
          >
            {[10, 25, 50, 100].map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="px-3 py-1 border border-gray-300 rounded disabled:opacity-40"
          >
            Prev
          </button>
          <span>
            Page <strong>{page}</strong> of <strong>{totalPages}</strong>
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1 border border-gray-300 rounded disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>

      {/* Modal Wrapper around ProductForm */}
      {showFormModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold">
                {editingProduct ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="text-gray-400 hover:text-gray-700"
              >
                ✕
              </button>
            </div>
            <ProductForm
              initialData={editingProduct}
              onSuccess={() => {
                setShowFormModal(false);
                fetchProducts();
              }}
            />
          </div>
        </div>
      )}

      {/* Custom Delete Confirmation Popup */}
      {deleteTargetId !== null && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-gray-900">Delete Product?</h3>
            <p className="text-sm text-gray-600">
              Are you sure you want to delete this product?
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
                onClick={confirmSoftDelete}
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
