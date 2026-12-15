import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import API from '../../api/axios';
import toast from 'react-hot-toast';

export default function SpoilCheckDetailPage() {
  const { id } = useParams(); // grabs dynamic :id from URL (/spoilage/:id)
  const navigate = useNavigate();

  const [alert, setAlert] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showDismissModal, setShowDismissModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Fetch target spoilage alert details whenever URL :id changes
  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await API.get(`/inventory/spoilage-notif/${id}`);
      setAlert(res.data);
    } catch (error) {
      console.error('Error loading spoilage alert:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [id]);

  // Dismisses alert record and navigates back to spoilage list
  const handleConfirmDismiss = async () => {
    setIsDeleting(true);
    try {
      await API.delete(`/inventory/spoilage/${id}`);
      toast.success(`Spoilage alert #${id} dismissed.`);
      navigate('/spoilage');
    } catch {
      toast.error('Failed to dismiss alert.');
    } finally {
      setIsDeleting(false);
      setShowDismissModal(false);
    }
  };

  if (loading) {
    return <div className="py-10 text-center text-sm text-gray-400">Loading spoilage alert...</div>;
  }
  if (!alert) {
    return <div className="py-10 text-center text-sm text-gray-500">Spoilage alert not found.</div>;
  }

  const isDanger = alert.level === 'DANGER';
  const prodObj = alert.product_obj || (typeof alert.product === 'object' ? alert.product : null);
  const prodId = prodObj?.id ?? alert.product;
  const prodName = prodObj?.name || alert.product_name || `Product #${prodId}`;

  const formattedDate = alert.created_at
    ? new Date(alert.created_at).toLocaleString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : 'N/A';

  return (
    <div className="max-w-3xl space-y-6">
      {/* Back navigation */}
      <Link
        to="/spoilage"
        className="inline-flex items-center text-sm font-medium text-indigo-600 hover:text-indigo-800 transition-colors"
      >
        ⬅ Back to Spoilage Monitor
      </Link>

      {/* Header + Dismiss Action */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-gray-900">Alert #{alert.id}</h1>
            <span
              className={`px-2.5 py-0.5 text-xs font-bold rounded-full border ${
                isDanger
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {alert.level}
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1">Detected on {formattedDate}</p>
        </div>

        <button
          type="button"
          onClick={() => setShowDismissModal(true)}
          className="px-4 py-2 text-sm font-medium text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors cursor-pointer"
        >
          Dismiss Alert
        </button>
      </div>

      {/* Alert Diagnostic Callout Banner */}
      <div
        className={`p-5 rounded-xl border ${
          isDanger
            ? 'bg-rose-50/70 border-rose-200 text-rose-900'
            : 'bg-amber-50/70 border-amber-200 text-amber-900'
        }`}
      >
        <p className="text-xs font-bold uppercase tracking-wider opacity-75 mb-1">
          System Diagnostic Message
        </p>
        <p className="text-sm font-medium leading-relaxed">{alert.message}</p>
      </div>

      {/* Affected Product & Remediation Card */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-gray-800">Affected Inventory Item</h2>
            <p className="text-sm text-gray-600 mt-0.5">
              {prodName} <span className="text-xs text-gray-400">(#{prodId})</span>
            </p>
          </div>

          {/* Direct shortcut to inspect or soft-delete the expiring product */}
          {prodId && (
            <Link
              to={`/products/${prodId}`}
              className="px-4 py-2 text-sm font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
            >
              Manage Product Stock ➔
            </Link>
          )}
        </div>

        {/* Extra product snapshot fields if returned by serializer */}
        {prodObj && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-sm">
            <div className="p-3 rounded-lg bg-gray-50 border border-gray-100">
              <span className="block text-xs text-gray-500">Current Quantity</span>
              <span className="font-bold text-gray-900">{prodObj.quantity ?? 'N/A'} units</span>
            </div>
            <div className="p-3 rounded-lg bg-gray-50 border border-gray-100">
              <span className="block text-xs text-gray-500">Expiration Date</span>
              <span className="font-bold text-gray-900">{prodObj.expire_date || 'N/A'}</span>
            </div>
            <div className="p-3 rounded-lg bg-gray-50 border border-gray-100">
              <span className="block text-xs text-gray-500">At-Risk Cost Value</span>
              <span className="font-bold text-rose-600">
                {prodObj.unit_cost != null && prodObj.quantity != null
                  ? `$${(Number(prodObj.unit_cost) * Number(prodObj.quantity)).toFixed(2)}`
                  : 'N/A'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Dismiss Confirmation Modal */}
      {showDismissModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-gray-900">Dismiss Alert #{alert.id}?</h3>
            <p className="text-sm text-gray-600">
              Are you sure you want to dismiss this spoilage alert?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setShowDismissModal(false)}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDismiss}
                className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg"
              >
                {isDeleting ? 'Dismissing...' : 'Yes, Dismiss'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
