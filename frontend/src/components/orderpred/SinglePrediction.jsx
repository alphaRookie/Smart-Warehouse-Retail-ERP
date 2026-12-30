import { useState } from 'react';
import { Link } from 'react-router-dom';
import API from '../../api/axios';
import toast from 'react-hot-toast';
import FormDropdown from '../customs/FormDropdown';

// Deterministic golden-ratio hue spacing so product ID pills stay distinct
const getProductPillStyle = (productId) => {
  const hue = Math.round(((Number(productId) * 0.618033988749895) % 1) * 360);
  const tier = Number(productId) % 3;
  return {
    backgroundColor: `hsl(${hue}, ${[85, 72, 95][tier]}%, ${[93, 89, 96][tier]}%)`,
    color: `hsl(${hue}, 75%, 24%)`,
    borderColor: `hsl(${hue}, 60%, 76%)`,
  };
};

export default function SinglePrediction({ products = [] }) {
  const [prediction, setPrediction] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [formData, setFormData] = useState({
    selectedProduct: '',
    lookbackDays: '',
    targetDays: '',
  });

  // Trigger single-product FastAPI forecast via Django
  const handlePredict = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    // FormDropdown bypasses native required validation, so guard here before POSTing
    if (!formData.selectedProduct) {
      setErrorMessage('Please select a product.');
      return;
    }

    // Wipe previous output before fetching so old numbers never linger
    setLoading(true);
    setPrediction(null);

    try {
      const response = await API.post(`/inventory/predict/${formData.selectedProduct}`, {
        // EXACT keys expected by Django single prediction endpoint
        lookback_days_sales: Number(formData.lookbackDays),
        target_days_prediction: Number(formData.targetDays),
      });
      setPrediction(response.data);
      toast.success('Single prediction generated!');
    } catch (err) {
      // Inline banner for 400 validation errors; toast handles Django/FastAPI outages
      if (err.response?.status === 400) {
        setErrorMessage(
          typeof err.response?.data === 'string'
            ? err.response.data
            : JSON.stringify(err.response?.data)
        );
      } else {
        toast.error(err.response?.data?.error_msg || 'Could not contact Django backend engine');
      }
      console.error('Error running single prediction:', err.response?.data);
    } finally {
      setLoading(false);
    }
  };

  // Look up full product object from parent state because endpoint returns raw FastAPI JSON
  const activeProducts = products.filter((p) => !p.is_expired && !p.is_deleted);
  const matchedProduct = products.find((p) => p.id === Number(formData.selectedProduct));
  const suggestedOrder = Number(prediction?.suggested_order ?? 0);
  const predictedDemand = Number(prediction?.predicted_demand ?? 0);
  const needsRestock = suggestedOrder > 0;

  // Shared form tokens matching ProductForm, ShelfForm, and SaleForm
  const labelClass =
    'block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5';
  const inputClass =
    'erp-input w-full placeholder:text-[var(--text-muted)]/60 transition-colors';

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {/* Input Form Card */}
      <div className="erp-panel overflow-hidden">
        <div className="p-5 sm:p-6 border-b-[1.5px] border-[var(--border-clear)]">
          <h2 className="text-[16px] font-semibold tracking-[-0.2px] text-[var(--text-primary)]">
            Single Order Prediction
          </h2>
          <p className="text-[12.5px] text-[var(--text-muted)] mt-1">
            Forecast order quantity for one product using historical demand and weather patterns.
          </p>
        </div>

        <form onSubmit={handlePredict} className="p-5 sm:p-6 flex flex-col gap-4">
          {errorMessage && (
            <div className="flex items-start gap-2 text-xs font-medium text-[#BB3544] bg-[#FCEEF0] border border-[#BB3544]/40 px-3.5 py-2.5 rounded-xl">
              <span className="h-1.5 w-1.5 rounded-full bg-[#BB3544] mt-1.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div>
            <label className={labelClass}>Product</label>
            <FormDropdown
              fullWidth
              value={formData.selectedProduct}
              placeholder="-- Choose a Product --"
              emptyMessage="No active products available"
              onChange={(val) => {
                // Clear previous forecast when product changes so results never mismatch the selection
                setFormData({ ...formData, selectedProduct: val === '' ? '' : Number(val) });
                setPrediction(null);
                setErrorMessage('');
              }}
              options={activeProducts.map((p) => ({
                value: p.id,
                label: `${p.name} (Stock: ${p.quantity})`,
              }))}
            />
          </div>

          <div>
            <label className={labelClass}>Historical Lookback (Days)</label>
            <input
              type="number"
              name="lookback_days"
              placeholder="Past sales days to analyze (e.g. 3)"
              min="1"
              value={formData.lookbackDays}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  lookbackDays: e.target.value === '' ? '' : Number(e.target.value),
                })
              }
              required
              className={`${inputClass} tabular-nums`}
            />
          </div>

          <div>
            <label className={labelClass}>Target Prediction Period (Days)</label>
            <input
              type="number"
              name="target_days"
              placeholder="Upcoming days to prepare stock for (1-5)"
              min="1"
              max="5"
              value={formData.targetDays}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  targetDays: e.target.value === '' ? '' : Number(e.target.value),
                })
              }
              required
              className={`${inputClass} tabular-nums`}
            />
            <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
              Max 5 days due to OpenWeather free-tier limits.
            </p>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="erp-btn-inverse mt-2 w-full"
          >
            {loading ? 'Calculating Forecast...' : 'Generate Prediction'}
          </button>
        </form>
      </div>

      {/* Prediction Output Card */}
      <div className="erp-panel overflow-hidden flex flex-col">
        <div className="p-5 sm:p-6 border-b-[1.5px] border-[var(--border-clear)] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.2px] text-[var(--text-primary)]">
              Prediction Result
            </h2>
            <p className="text-[12.5px] text-[var(--text-muted)] mt-1">
              AI model recommendation based on real-time weather and stock.
            </p>
          </div>

          {prediction && (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold rounded-full border ${
                needsRestock
                  ? 'bg-[#FFF6E5] text-[#af7510] border-[#af7510]/40'
                  : 'bg-[#EAF7EF] text-[#1e905e] border-[#1e905e]/40'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  needsRestock ? 'bg-[#af7510]' : 'bg-[#1e905e]'
                }`}
              />
              {needsRestock ? 'Restock Needed' : 'Stock Sufficient'}
            </span>
          )}
        </div>

        {loading ? (
          <div className="flex-1 py-12 px-6 flex items-center justify-center text-sm text-[var(--text-muted)]">
            Calculating forecast...
          </div>
        ) : prediction ? (
          <div className="flex-1 flex flex-col">
            {/* Hero Callout Strip */}
            <div
              className={`p-5 sm:p-6 border-b-[1.5px] border-[var(--border-clear)] ${
                needsRestock ? 'bg-[#FFF6E5]/55' : 'bg-[#EAF7EF]/55'
              }`}
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                Suggested Order Quantity
              </p>
              <p
                className={`text-[32px] font-semibold tracking-[-0.8px] mt-1 tabular-nums ${
                  needsRestock ? 'text-[#af7510]' : 'text-[#1e905e]'
                }`}
              >
                {needsRestock
                  ? `+${suggestedOrder} ${suggestedOrder === 1 ? 'unit' : 'units'}`
                  : '0 units'}
              </p>
              <p className="text-[12px] text-[var(--text-secondary)] mt-1">
                {needsRestock
                  ? 'Recommended restock to cover forecast demand'
                  : 'Current shelf stock covers forecast demand'}
              </p>
            </div>

            {/* Flat 2-Column Metric Strip */}
            <div className="grid grid-cols-2 divide-x divide-[var(--hairline)] border-b-[1.5px] border-[var(--border-clear)]">
              <div className="p-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                  Predicted Demand
                </p>
                <p className="text-[24px] font-semibold tracking-[-0.6px] text-[var(--text-primary)] mt-1 tabular-nums">
                  {predictedDemand}
                </p>
                <p className="text-[12px] text-[var(--text-muted)] mt-1">Expected units sold</p>
              </div>

              <div className="p-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                  Current Stock
                </p>
                <p className="text-[24px] font-semibold tracking-[-0.6px] text-[var(--text-primary)] mt-1 tabular-nums">
                  {matchedProduct?.quantity ?? '—'}
                </p>
                <p className="text-[12px] text-[var(--text-muted)] mt-1">Units on hand</p>
              </div>
            </div>

            {/* Linked Product Ledger Row */}
            {matchedProduct && (
              <div className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-[13.5px] bg-[var(--surface)]/40">
                <span className="text-[var(--text-muted)] text-[12.5px]">Forecasted SKU</span>
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    style={getProductPillStyle(matchedProduct.id)}
                    className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-full border tabular-nums shrink-0"
                  >
                    #{matchedProduct.id}
                  </span>
                  <Link
                    to={`/products/${matchedProduct.id}`}
                    className="font-semibold text-[var(--text-primary)] hover:underline underline-offset-2 truncate"
                  >
                    {matchedProduct.name} →
                  </Link>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-5 sm:p-6 flex-1 flex items-center">
            <div className="w-full py-16 px-4 text-center border-[1.5px] border-dashed border-[var(--border-clear)] rounded-xl bg-[var(--surface)]/30 text-[var(--text-muted)] text-sm">
              Select a product and click &ldquo;Generate Prediction&rdquo; to view the forecast.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
