import { useState } from 'react';
import { Link } from 'react-router-dom';
import API from '../../api/axios';
import toast from 'react-hot-toast';

// Deterministic golden-ratio hue spacing so adjacent product ID pills stay distinct
const getProductPillStyle = (productId) => {
  const hue = Math.round(((Number(productId) * 0.618033988749895) % 1) * 360);
  const tier = Number(productId) % 3;
  return {
    backgroundColor: `hsl(${hue}, ${[85, 72, 95][tier]}%, ${[93, 89, 96][tier]}%)`,
    color: `hsl(${hue}, 75%, 24%)`,
    borderColor: `hsl(${hue}, 60%, 76%)`,
  };
};

export default function BatchPrediction({ products = [] }) {
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [formData, setFormData] = useState({
    lookbackDays: '',
    targetDays: '',
  });

  // Trigger batch FastAPI forecast via Django and replace previous table rows
  const handlePredict = async (e) => {
    e.preventDefault();

    // Wipe old results & errors right away so user never reads stale forecast data
    setLoading(true);
    setErrorMessage('');
    setPredictions([]);

    try {
      const response = await API.post('/inventory/predict-batch', {
        // EXACT keys expected by Django batch prediction endpoint
        lookback_days_sales: Number(formData.lookbackDays),
        target_days_prediction: Number(formData.targetDays),
      });
      const list = Array.isArray(response.data) ? response.data : [];
      setPredictions(list);
      toast.success(`Generated ${list.length} batch ${list.length === 1 ? 'prediction' : 'predictions'}!`);
    } catch (err) {
      // Inline banner for 400 validation errors; toast dynamically handles Django/FastAPI outages
      if (err.response?.status === 400) {
        setErrorMessage(
          typeof err.response?.data === 'string'
            ? err.response.data
            : JSON.stringify(err.response?.data)
        );
      } else {
        toast.error(err.response?.data?.error_msg || 'Could not contact Django backend engine');
      }
      console.error('Error running batch prediction:', err.response?.data);
    } finally {
      setLoading(false);
    }
  };

  // Count how many SKUs need restocking so the result header shows a quick summary
  const restockCount = predictions.filter(
    (item) => Number(item.suggested_order ?? 0) > 0
  ).length;

  // Shared form tokens matching ProductForm, ShelfForm, and SaleForm
  const labelClass =
    'block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5';
  const inputClass =
    'erp-input w-full placeholder:text-[var(--text-muted)]/60 transition-colors';

  return (
    <>
      {/* Kept as 2 sibling cards inside a fragment to fit the parent page's grid layout */}

      {/* Input Form Card */}
      <div className="erp-panel overflow-hidden">
        <div className="p-5 sm:p-6 border-b-[1.5px] border-[var(--border-clear)]">
          <h2 className="text-[16px] font-semibold tracking-[-0.2px] text-[var(--text-primary)]">
            Batch Order Prediction
          </h2>
          <p className="text-[12.5px] text-[var(--text-muted)] mt-1">
            Forecast order quantity for all products using historical demand and weather patterns.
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
            {loading ? 'Calculating Forecast...' : 'Run All Predictions'}
          </button>
        </form>
      </div>

      {/* Prediction Result Card */}
      <div className="erp-panel overflow-hidden flex flex-col">
        <div className="p-5 sm:p-6 border-b-[1.5px] border-[var(--border-clear)] flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[16px] font-semibold tracking-[-0.2px] text-[var(--text-primary)]">
                Prediction Result
              </h2>
              {predictions.length > 0 && (
                <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--hairline)] tabular-nums">
                  {predictions.length}
                </span>
              )}
            </div>
            <p className="text-[12.5px] text-[var(--text-muted)] mt-1">
              AI model recommendation based on real-time weather and stock.
            </p>
          </div>

          {predictions.length > 0 && (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold rounded-full border tabular-nums ${
                restockCount > 0
                  ? 'bg-[#FFF6E5] text-[#af7510] border-[#af7510]/40'
                  : 'bg-[#EAF7EF] text-[#1e905e] border-[#1e905e]/40'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  restockCount > 0 ? 'bg-[#af7510]' : 'bg-[#1e905e]'
                }`}
              />
              {restockCount > 0 ? `${restockCount} need restock` : 'All sufficient'}
            </span>
          )}
        </div>

        {/* Results Table vs Empty State */}
        {loading ? (
          <div className="py-12 px-6 text-center text-sm text-[var(--text-muted)]">
            Calculating batch forecast...
          </div>
        ) : predictions.length > 0 ? (
          <div
            tabIndex={0}
            aria-label="Batch prediction results"
            className="overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--inverse-ground)]"
          >
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--surface)] border-b-[1.5px] border-[var(--border-clear)] text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  <th className="py-3 px-4 whitespace-nowrap">Product</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Current Stock</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Predicted Demand</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Suggested Order</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)] text-sm bg-[var(--workspace-bg)]">
                {predictions.map((item, idx) => {
                  // Match raw FastAPI product_id back to full frontend product record for name & stock
                  const prodId = item.product_id ?? item.product;
                  const matchedProduct = products.find((p) => p.id === Number(prodId));
                  const demand = Number(item.predicted_demand ?? 0);
                  const suggestion = Number(item.suggested_order ?? 0);
                  const needsRestock = suggestion > 0;

                  return (
                    <tr
                      key={prodId ?? idx}
                      className="hover:bg-[var(--surface)]/60 transition-colors"
                    >
                      <td className="py-3 px-4 font-semibold text-[var(--text-primary)] whitespace-nowrap">
                        {prodId !== undefined && prodId !== null ? (
                          <div className="flex items-center gap-2">
                            <span
                              style={getProductPillStyle(prodId)}
                              className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-full border tabular-nums shrink-0"
                            >
                              #{prodId}
                            </span>
                            <Link
                              to={`/products/${prodId}`}
                              className="hover:underline underline-offset-2"
                            >
                              {matchedProduct?.name || `Product #${prodId}`}
                            </Link>
                          </div>
                        ) : (
                          <span className="text-xs italic font-normal text-[var(--text-muted)]">
                            Unknown Product
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right text-[var(--text-secondary)] tabular-nums">
                        {matchedProduct?.quantity ?? '—'}
                      </td>

                      <td className="py-3 px-4 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                        {demand}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold rounded-full border tabular-nums ${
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
                          {needsRestock
                            ? `Order ${suggestion} ${suggestion === 1 ? 'unit' : 'units'}`
                            : 'Sufficient Stock'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-5 sm:p-6 flex-1 flex items-center">
            <div className="w-full py-12 px-4 text-center border-[1.5px] border-dashed border-[var(--border-clear)] rounded-xl bg-[var(--surface)]/30 text-[var(--text-muted)] text-sm">
              No batch predictions generated yet. Click &ldquo;Run All Predictions&rdquo; to begin.
            </div>
          </div>
        )}
      </div>
    </>
  );
}
