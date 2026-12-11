import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import API from '../../api/axios';
import ShelfForm from '../../components/shelves/ShelfForm';
import { isManager, isSuperUser } from '../../utils/Permissions';
import toast from 'react-hot-toast';

// Color-code category badges so storage zones match ShelfCard
const CATEGORY_STYLES = {
  PERISHABLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  NON_PERISHABLE: 'bg-slate-100 text-slate-700 border-slate-200',
  FROZEN: 'bg-sky-50 text-sky-700 border-sky-200',
  HAZMAT: 'bg-amber-50 text-amber-800 border-amber-200',
};

export default function ShelfDetailPage() {
  const { id } = useParams(); // Grabs dynamic :id from URL 
  const navigate = useNavigate();

  const [shelf, setShelf] = useState(null);
  const [isEditing, setIsEditing] = useState(false); // false = read-only, true = edit form
  const [loading, setLoading] = useState(true);

  const canManage = isManager() || isSuperUser();

  // Fetches target shelf details whenever URL :id changes
  const fetchData = async () => {
    try {
      const shelfRes = await API.get(`/inventory/shelf/${id}`);
      setShelf(shelfRes.data);
    } catch (error) {
      console.error('Error loading shelf details:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [id]);

  // Runs after ShelfForm finishes PATCH request
  const handleUpdateSuccess = async () => {
    await fetchData();
    setIsEditing(false);
  };

  if (loading) return <div className="py-10 text-center text-sm text-gray-400">Loading shelf details...</div>;
  if (!shelf) return <div className="py-10 text-center text-sm text-gray-500">Shelf not found.</div>;

  // Capacity math for progress bar
  const current = Number(shelf.current_stock || 0);
  const max = Number(shelf.max_shelf_capacity || 0);
  const pctg = max > 0 ? Math.min(Math.round((current / max) * 100), 100) : 0;
  const remaining = Math.max(0, max - current);
  const barColor = pctg >= 85 ? 'bg-rose-500' : pctg >= 50 ? 'bg-amber-500' : 'bg-emerald-500';

  // Filter out soft-deleted, expired, and 0-qty history rows BEFORE checking length[cite: 1]
  const activeAllocations = (shelf.product_allocations || []).filter(
    (alloc) => !alloc.product.is_deleted && !alloc.product.is_expired && alloc.quantity > 0
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Back navigation */}
      <Link
        to="/shelves"
        className="inline-flex items-center text-sm font-medium text-indigo-600 hover:text-indigo-800 transition-colors"
      >
        く Back to Shelf List
      </Link>

      {/* Header + Edit Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-gray-900">Shelf #{shelf.id}</h1>
          <span
            className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${
              CATEGORY_STYLES[shelf.category] || 'bg-gray-100 text-gray-700 border-gray-200'
            }`}
          >
            {shelf.category}
          </span>
        </div>

        {canManage && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsEditing(!isEditing)}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                isEditing
                  ? 'bg-gray-200 hover:bg-gray-300 text-gray-800'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm'
              }`}
            >
              {isEditing ? 'Cancel Edit' : 'Edit Shelf'}
            </button>
          </div>
        )}
      </div>

      {/* Edit Form vs Read-Only Details */}
      {isEditing && canManage ? (
        <div className="bg-white border-2 border-indigo-500 rounded-xl p-6 shadow-md">
          <ShelfForm initialData={shelf} onSuccess={handleUpdateSuccess} />
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-6">
          {/* Visual Capacity Load Bar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-gray-700">Capacity Utilization</span>
              <span className="font-bold text-gray-900">
                {current} / {max} units ({pctg}%)
              </span>
            </div>
            <div className="w-full bg-gray-100 rounded-full h-3 overflow-hidden border border-gray-200/70">
              <div
                className={`h-full rounded-full transition-all ${barColor}`}
                style={{ width: `${pctg}%` }}
              />
            </div>
            <p className="text-xs text-gray-500">
              <strong>{remaining}</strong> units of free space available ·{' '}
              <strong>{activeAllocations.length}</strong> active SKUs
            </p>
          </div>

          <hr className="border-gray-200" />

          {/* Allocated Active Products List */}
          <div>
            <h3 className="text-base font-semibold text-gray-800 mb-3">
              Allocated Products on this Shelf
            </h3>

            {activeAllocations.length > 0 ? (
              <ul className="divide-y divide-gray-100 border border-gray-200 rounded-lg overflow-hidden">
                {activeAllocations.map((alloc) => (
                  <li
                    key={alloc.id}
                    className="p-3.5 bg-gray-50/70 hover:bg-gray-50 flex items-center justify-between text-sm transition-colors"
                  >
                    <div>
                      <Link
                        to={`/products/${alloc.product.id}`}
                        className="font-semibold text-gray-800 hover:text-indigo-600"
                      >
                        {alloc.product.name}
                      </Link>
                      <span className="ml-2 text-xs text-gray-400">#{alloc.product.id}</span>
                    </div>
                    <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {alloc.quantity} units
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-500 italic">
                No active products allocated on this shelf yet.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
