// POST-only sale form that fetches active products internally and obeys index.css theme tokens
import { useState, useEffect } from 'react';
import API from '../../api/axios';
import toast from 'react-hot-toast';
import FormDropdown from '../customs/FormDropdown';

export default function SalesForm({ onSuccess }) {
  const [errorMessage, setErrorMessage] = useState('');
  const [products, setProducts] = useState([]); // self-owned list for product dropdown
  const [isSubmitting, setIsSubmitting] = useState(false);

  // EXACT field keys expected by Django Sales serializer
  const [formData, setFormData] = useState({
    product: '',
    quantity_sold: '',
  });

  // Load products once when form mounts (handles plain arrays and paginated responses)
  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const res = await API.get('/inventory/product');
        const list = Array.isArray(res.data) ? res.data : res.data.results || [];
        setProducts(list);
      } catch (err) {
        console.error('Error fetching products:', err);
      }
    };

    fetchProducts();
  }, []);

  // Only allow selling products that are active and not expired
  const sellableProducts = products.filter((p) => !p.is_deleted && !p.is_expired);
  const selectedProduct = sellableProducts.find(
    (p) => String(p.id) === String(formData.product)
  );
  const qtyNum = Number(formData.quantity_sold || 0);
  const estimatedTotal =
    selectedProduct && qtyNum > 0
      ? Number(selectedProduct.selling_price || 0) * qtyNum
      : null;
  const exceedsStock =
    selectedProduct && qtyNum > Number(selectedProduct.quantity ?? 0);

  // Send POST request to create sale and trigger automatic shelf deduction on backend
  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    // FormDropdown skips native required validation, so guard here before hitting Django
    if (!formData.product) {
      setErrorMessage('Please select a product.');
      return;
    }
    if (!formData.quantity_sold || Number(formData.quantity_sold) <= 0) {
      setErrorMessage('Quantity sold must be greater than zero.');
      return;
    }

    setIsSubmitting(true);
    try {
      await API.post('/inventory/sales', formData);
      // Keep the same product selected so logging another sale of it is faster
      setFormData((prev) => ({ product: prev.product, quantity_sold: '' }));
      toast.success('Sale successfully recorded!');
      onSuccess();
    } catch (err) {
      // Inline banner for 400 validation errors, toast for server/network failures
      if (err.response?.status === 400) {
        setErrorMessage(
          typeof err.response?.data === 'string'
            ? err.response.data
            : JSON.stringify(err.response?.data)
        );
      } else {
        toast.error('Could not contact Django backend engine');
      }
      console.error('Form Submission Error by Sale:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Shared form classes matching ProductForm and ShelfForm
  const labelClass =
    'block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5';
  const inputClass =
    'erp-input w-full placeholder:text-[var(--text-muted)]/60 transition-colors';

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 w-full">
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
          value={formData.product}
          placeholder="-- Select a Product --"
          emptyMessage="No active sellable products found"
          onChange={(val) =>
            setFormData({ ...formData, product: val === '' ? '' : Number(val) })
          }
          options={sellableProducts.map((p) => ({
            value: p.id,
            label: `${p.name} (ID: ${p.id} · ${p.quantity} in stock)`,
          }))}
        />
      </div>

      <div>
        <label className={labelClass}>Quantity Sold</label>
        <input
          type="number"
          placeholder="Quantity to be sold"
          min="1"
          value={formData.quantity_sold}
          onChange={(e) =>
            setFormData({
              ...formData,
              // Keep blank string when cleared so backspace doesn't jump to 0
              quantity_sold: e.target.value === '' ? '' : Number(e.target.value),
            })
          }
          required
          className={`${inputClass} tabular-nums`}
        />
      </div>

      {/* Live readout of stock left and expected revenue before committing sale */}
      {selectedProduct && (
        <div className="erp-surface px-3.5 py-2.5 flex items-center justify-between text-xs">
          <div>
            <p className="text-[var(--text-muted)]">Available Stock</p>
            <p
              className={`font-semibold tabular-nums mt-0.5 ${
                exceedsStock ? 'text-[#BB3544]' : 'text-[var(--text-primary)]'
              }`}
            >
              {selectedProduct.quantity} units
              {exceedsStock ? ' (insufficient)' : ''}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[var(--text-muted)]">
              Est. Total (${Number(selectedProduct.selling_price || 0).toFixed(2)}/ea)
            </p>
            <p className="font-semibold text-[#1e905e] tabular-nums mt-0.5">
              {estimatedTotal !== null ? `$${estimatedTotal.toFixed(2)}` : '—'}
            </p>
          </div>
        </div>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="erp-btn-inverse mt-2 w-full"
      >
        {isSubmitting ? 'Saving...' : 'Save Sale Record'}
      </button>
    </form>
  );
}
