// self-contained POST/PATCH form that fetches shelves internally and obeys index.css theme tokens
import { useState, useEffect } from 'react';
import API from '../../api/axios';
import toast from 'react-hot-toast';
import FormDropdown from '../customs/FormDropdown';
import FormDatePicker from '../customs/FormDatePicker';

export default function ProductForm({ initialData = null, onSuccess }) {
  const isEditing = Boolean(initialData?.id);
  const [shelves, setShelves] = useState([]); // self-owned shelf list for dropdown
  const [errorMessage, setErrorMessage] = useState('');

  // EXACT field keys expected by Django Product serializer
  const [formData, setFormData] = useState({
    name: '',
    type: '',
    shelf_allocations: [],
    expire_date: '',
    quantity: '',
    unit_cost: '',
    selling_price: '',
  });

  // Fetch available shelves once when the form mounts
  useEffect(() => {
    const fetchShelves = async () => {
      try {
        const res = await API.get('/inventory/shelf');
        const list = Array.isArray(res.data) ? res.data : res.data.results || [];
        setShelves(list);
      } catch (err) {
        console.error('Failed to load shelves for ProductForm:', err);
      }
    };
    fetchShelves();
  }, []);

  // Auto-fill fields when editing an existing product (PATCH)
  useEffect(() => {
    if (initialData) {
      setFormData({
        name: initialData.name || '',
        type: initialData.type || '',
        shelf_allocations: initialData.shelf_allocations || [],
        expire_date: initialData.expire_date || '',
        quantity: initialData.quantity || '',
        unit_cost: initialData.unit_cost || '',
        selling_price: initialData.selling_price || '',
      });
    }
  }, [initialData]);

  // Add or remove a shelf from the product's allocation list
  const handleShelfToggle = (shelfId) => {
    const exists = formData.shelf_allocations.some((item) => item.shelf === shelfId);
    let updatedAllocations;

    if (exists) {
      updatedAllocations = formData.shelf_allocations.filter((item) => item.shelf !== shelfId);
    } else {
      updatedAllocations = [...formData.shelf_allocations, { shelf: shelfId, quantity: 1 }];
    }

    setFormData({ ...formData, shelf_allocations: updatedAllocations });
  };

  // Update stock quantity assigned to a specific shelf
  const handleShelfQtyChange = (shelfId, qty) => {
    const updatedAllocations = formData.shelf_allocations.map((item) =>
      item.shelf === shelfId ? { ...item, quantity: Number(qty) } : item
    );
    setFormData({ ...formData, shelf_allocations: updatedAllocations });
  };

  // Send POST (create) or PATCH (edit) request to Django
  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    try {
      if (isEditing) {
        await API.patch(`/inventory/product/${initialData.id}`, formData);
      } else {
        await API.post('/inventory/product', formData);
      }
      toast.success(
        isEditing ? `Product #${initialData.id} updated!` : 'New Product successfully created!'
      );
      onSuccess(); // notify parent to refresh list and close form
    } catch (err) {
      // Inline msg for validation error and Toast msg for server error
      if (err.response?.status === 400) {
        setErrorMessage(
          typeof err.response?.data === 'string'
            ? err.response.data
            : JSON.stringify(err.response?.data)
        );
      } else {
        toast.error('Could not contact Django backend engine');
      }
      console.error('Form Submission Error by Product:', err);
    }
  };

  // Track already-picked shelf IDs so they disappear from the dropdown
  const selectedShelfIds = formData.shelf_allocations.map((item) => item.shelf);

  const labelClass = // shared form tokens reading CSS variables from index.css for automatic theme support
    'block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5';
  const inputClass = // inherit exact height, border, and radius from index.css .erp-input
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
        <label className={labelClass}>Product Name</label>
        <input
          type="text"
          placeholder="e.g. Organic Whole Milk"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          required
          className={inputClass}
        />
      </div>

      <div>
        <label className={labelClass}>Add Shelf</label>

        {/* Dropdown Shelf selection */}
        <FormDropdown
          fullWidth
          value=""
          placeholder="-- Select a shelf --"
          emptyMessage="All shelves already assigned"
          onChange={(shelfId) => handleShelfToggle(Number(shelfId))}
          options={shelves
            .filter((s) => !selectedShelfIds.includes(s.id))
            .map((s) => ({
              value: s.id,
              label: `${s.category} (ID: ${s.id})`,
            }))}
        />

        {/* Selected shelves + per-shelf quantity inputs using .erp-surface */}
        {formData.shelf_allocations.length > 0 && (
          <div className="mt-2.5 space-y-1.5">
            {formData.shelf_allocations.map((alloc) => (
              <div
                key={alloc.shelf}
                className="erp-surface px-3 py-1.5 flex items-center justify-between text-xs text-[var(--text-primary)]"
              >
                <span className="font-semibold">Shelf #{alloc.shelf}</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    value={alloc.quantity}
                    onChange={(e) => handleShelfQtyChange(alloc.shelf, e.target.value)}
                    required
                    className="erp-input w-16 !px-2 text-center font-semibold tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => handleShelfToggle(alloc.shelf)}
                    className="erp-btn-ghost font-bold px-1 hover:!text-[#BB3544]"
                    aria-label={`Remove Shelf #${alloc.shelf}`}
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <label className={labelClass}>Weather Behavior</label>
        <FormDropdown
          fullWidth
          value={formData.type}
          placeholder="-- Select Weather Responsiveness --"
          onChange={(val) => setFormData({ ...formData, type: val })}
          options={[
            { value: 'WEATHER_NEUTRAL', label: 'Weather-Neutral' },
            { value: 'HEAT_BOOST', label: 'Heat-Responsive' },
            { value: 'COLD_BOOST', label: 'Cold-Responsive' },
          ]}
        />
      </div>

      <div>
        <label className={labelClass}>Expiration Date</label>
        <FormDatePicker
          value={formData.expire_date}
          onChange={(isoDate) => setFormData({ ...formData, expire_date: isoDate })}
        />
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className={labelClass}>Quantity</label>
          <input
            type="number"
            placeholder="0"
            value={formData.quantity}
            onChange={(e) => setFormData({ ...formData, quantity: Number(e.target.value) })}
            required
            className={`${inputClass} tabular-nums`}
          />
        </div>

        <div>
          <label className={labelClass}>Unit Cost</label>
          <input
            type="number"
            step="0.01"
            placeholder="0.00"
            value={formData.unit_cost}
            onChange={(e) => setFormData({ ...formData, unit_cost: Number(e.target.value) })}
            required
            className={`${inputClass} tabular-nums`}
          />
        </div>

        <div>
          <label className={labelClass}>Selling Price</label>
          <input
            type="number"
            step="0.01"
            placeholder="0.00"
            value={formData.selling_price}
            onChange={(e) => setFormData({ ...formData, selling_price: Number(e.target.value) })}
            required
            className={`${inputClass} tabular-nums`}
          />
        </div>
      </div>

      {/* uses shared .erp-btn-primary recipe so every CTA matches the app */}
      <button
        type="submit"
        className="erp-btn-inverse mt-2 w-full"
      >
        {isEditing ? 'Update Product' : 'Save Product'}
      </button>
    </form>
  );
}
