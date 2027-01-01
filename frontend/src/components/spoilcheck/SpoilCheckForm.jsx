// self-contained POST form that runs a spoilage check and obeys index.css theme tokens
import { useState } from 'react';
import API from '../../api/axios';
import toast from 'react-hot-toast';

export default function SpoilCheckForm({ onSuccess }) {
  const [isChecking, setIsChecking] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // EXACT field keys expected by Django spoilage-check endpoint
  const [formData, setFormData] = useState({
    days_to_expire: '',
    lookback_days_sales: '',
    target_days_prediction: '',
  });

  // Send POST request to run spoilage check across expiring products
  const handleRunSpoilCheck = async (e) => {
    e.preventDefault();
    setIsChecking(true);
    setErrorMessage('');

    try {
      const response = await API.post('/inventory/spoilage-check', formData);
      toast.success(response.data?.notif_count ?? 'Spoilage check completed.');
      onSuccess(); // notify parent to refresh history and close modal
    } catch (err) {
      // Inline msg for validation error and Toast msg for server error
      if (err.response?.status === 400) {
        setErrorMessage(
          typeof err.response?.data === 'string'
            ? err.response.data
            : JSON.stringify(err.response?.data)
        );
      } else {
        toast.error(err.response?.data?.service_err || 'Could not contact Django backend engine');
      }
      console.error('Error to run Spoilage check:', err);
    } finally {
      setIsChecking(false);
    }
  };

  // Keep blank string when cleared so backspace doesn't jump to 0
  const handleNumberChange = (field) => (e) => {
    setFormData((prev) => ({
      ...prev,
      [field]: e.target.value === '' ? '' : Number(e.target.value),
    }));
  };

  // shared form tokens reading CSS variables from index.css for automatic theme support
  const labelClass =
    'block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5';
  const inputClass =
    'erp-input w-full placeholder:text-[var(--text-muted)]/60 transition-colors';

  return (
    <form onSubmit={handleRunSpoilCheck} className="flex flex-col gap-4 w-full">
      {errorMessage && (
        <div className="flex items-start gap-2 text-xs font-medium text-[#BB3544] bg-[#FCEEF0] border border-[#BB3544]/40 px-3.5 py-2.5 rounded-xl">
          <span className="h-1.5 w-1.5 rounded-full bg-[#BB3544] mt-1.5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div>
        <label className={labelClass}>Expiration Window (Days)</label>
        <input
          type="number"
          placeholder="Days to be Expired"
          min="1"
          value={formData.days_to_expire}
          onChange={handleNumberChange('days_to_expire')}
          required
          disabled={isChecking}
          className={`${inputClass} tabular-nums`}
        />
        <p className="mt-2.5 erp-surface px-3.5 py-2.5 text-xs text-[var(--text-muted)] leading-relaxed">
          <strong className="font-semibold text-[var(--text-primary)]">How it works?</strong> For
          example, if you type <strong className="text-[var(--text-primary)]">7</strong>, it lists
          products expiring within the next 7 days and evaluates leftover stock to determine risk
          level (Warning or Danger).
        </p>
      </div>

      <div>
        <label className={labelClass}>Historical Lookback (Days)</label>
        <input
          type="number"
          name="lookback_days"
          placeholder="Days of past sales data to analyze (e.g. 3)"
          min="1"
          value={formData.lookback_days_sales}
          onChange={handleNumberChange('lookback_days_sales')}
          required
          disabled={isChecking}
          className={`${inputClass} tabular-nums`}
        />
      </div>

      <div>
        <label className={labelClass}>Target Prediction Period (Days)</label>
        <input
          type="number"
          name="target_days"
          placeholder="Upcoming days to prepare stock for (e.g. 1-5)"
          min="1"
          max="5"
          value={formData.target_days_prediction}
          onChange={handleNumberChange('target_days_prediction')}
          required
          disabled={isChecking}
          className={`${inputClass} tabular-nums`}
        />
        <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
          *Max 5 days due to OpenWeather free-tier limits.
        </p>
      </div>

      <button
        type="submit"
        disabled={isChecking}
        className="erp-btn-inverse mt-2 w-full"
      >
        {isChecking ? 'Running...' : 'Run Spoilage Check'}
      </button>
    </form>
  );
}
