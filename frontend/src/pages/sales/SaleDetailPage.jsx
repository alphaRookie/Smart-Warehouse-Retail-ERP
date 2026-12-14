import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import API from '../../api/axios';
import { isManager, isSuperUser } from '../../utils/Permissions';
import toast from 'react-hot-toast';

export default function SaleDetailPage() {
  const { id } = useParams(); // grabs dynamic :id parameter from URL path (e.g., /sales/3)

  const [sale, setSale] = useState(null);
  const [loading, setLoading] = useState(true);

  // Fetches target sale record details whenever URL :id changes
  const fetchData = async () => {
    setLoading(true);
    try {
      const saleRes = await API.get(`/inventory/sales/${id}`);
      setSale(saleRes.data); // save target sale data to state
    } catch (error) {
      console.error('Error loading sale details:', error);
    } finally {
      setLoading(false); // stop loading whether succeeded or failed
    }
  };

  useEffect(() => {
    fetchData();
  }, [id]);

  if (loading) {
    return <div className="py-10 text-center text-sm text-gray-400">Loading sale details...</div>;
  }
  if (!sale) {
    return <div className="py-10 text-center text-sm text-gray-500">Sale record not found.</div>;
  }

  // Compute historical unit price and profit metrics from transaction snapshot
  const qty = Number(sale.quantity_sold || 0);
  const revenue = Number(sale.total_revenue || 0);
  const unitPrice = qty > 0 ? revenue / qty : 0;
  const unitCost = Number(sale.product_obj?.unit_cost || 0);
  const estimatedProfit = unitCost > 0 ? revenue - unitCost * qty : null;

  // Format ISO timestamp into readable 24-hour date string (e.g., "Dec 7, 2026, 14:30")
  const formattedDate = sale.created_at
    ? new Date(sale.created_at).toLocaleString(undefined, {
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
      {/* SPA Navigation back to main ledger without full page reload */}
      <Link
        to="/sales"
        className="inline-flex items-center text-sm font-medium text-indigo-600 hover:text-indigo-800 transition-colors"
      >
        く Back to Sales Ledger
      </Link>

      {/* Header + Manager Delete Action */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-gray-900">Receipt #{sale.id}</h1>
          </div>
          <p className="text-s text-gray-500 mt-1">Recorded on {formattedDate}</p>
        </div>
      </div>

      {/* Financial Snapshot KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <p className="text-xs font-medium text-gray-500 uppercase">Total Revenue</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">${revenue.toFixed(2)}</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <p className="text-xs font-medium text-gray-500 uppercase">Quantity × Unit Price</p>
          <p className="text-lg font-bold text-gray-900 mt-1.5">
            {qty} units × ${unitPrice.toFixed(2)}
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <p className="text-xs font-medium text-gray-500 uppercase">Est. Gross Profit</p>
          <p className="text-2xl font-bold text-indigo-600 mt-1">
            {estimatedProfit !== null ? `$${estimatedProfit.toFixed(2)}` : 'N/A'}
          </p>
        </div>
      </div>

      {/* Detailed Transaction Breakdown Card */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-5">
        <h2 className="text-base font-semibold text-gray-800">Transaction Details</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="p-3 rounded-lg bg-gray-50 border border-gray-100">
            <span className="block text-xs text-gray-500">Product Sold</span>
            {sale.product_obj ? (
              <Link
                to={`/products/${sale.product_obj.id}`}
                className="font-semibold text-indigo-600 hover:text-indigo-800 mt-0.5 inline-block"
              >
                {sale.product_obj.name}{' '}
                <span className="text-xs font-normal text-gray-400">
                  (#{sale.product_obj.id})
                </span>
              </Link>
            ) : (
              <span className="font-medium text-gray-400 italic">Unknown Product</span>
            )}
          </div>

          <div className="p-3 rounded-lg bg-gray-50 border border-gray-100">
            <span className="block text-xs text-gray-500">Weather Behavior</span>
            <span className="font-semibold text-gray-800 mt-0.5 inline-block">
              {sale.product_obj?.type || 'N/A'}
            </span>
          </div>

          <div className="p-3 rounded-lg bg-gray-50 border border-gray-100">
            <span className="block text-xs text-gray-500">Units Deducted</span>
            <span className="font-semibold text-gray-800 mt-0.5 inline-block">
              {qty} units
            </span>
          </div>

          <div className="p-3 rounded-lg bg-gray-50 border border-gray-100">
            <span className="block text-xs text-gray-500">Timestamp</span>
            <span className="font-semibold text-gray-800 mt-0.5 inline-block">
              {formattedDate}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
