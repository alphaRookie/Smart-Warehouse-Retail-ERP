// self-contained POST/PATCH form that obeys index.css theme tokens
import { useState, useEffect } from 'react';
import API from '../../api/axios';
import toast from 'react-hot-toast';
import FormDropdown from '../customs/FormDropdown';

export default function ShelfForm({ initialData = null, onSuccess }) {
  const isEditing = Boolean(initialData?.id); // initialData with id switches POST -> PATCH
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // EXACT field keys expected by Django Shelf serializer
  const [formData, setFormData] = useState({
    category: '',
    max_shelf_capacity: '',
  });

  // Auto-fill fields when editing an existing shelf (use ?? so 0 stays intact)
  useEffect(() => {
    if (initialData) {
      setFormData({
        category: initialData.category || '',
        max_shelf_capacity: initialData.max_shelf_capacity ?? '',
      });
    }
  }, [initialData]);

  // Send POST (create) or PATCH (edit) request to Django
  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    // FormDropdown isn't a native <select>, so enforce category before hitting Django
    if (!formData.category) {
      setErrorMessage('Please select a shelf category.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (isEditing) {
        await API.patch(`/inventory/shelf/${initialData.id}`, formData);
      } else {
        await API.post('/inventory/shelf', formData);
      }
      toast.success(
        isEditing ? `Shelf #${initialData.id} updated!` : 'New Shelf successfully created!'
      );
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
      console.error('Form Submission Error by Shelf:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Shared form classes matching ProductForm and index.css variables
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
        <label className={labelClass}>Shelf Category</label>
        <FormDropdown
          fullWidth
          value={formData.category}
          placeholder="-- Select Category --"
          onChange={(val) => setFormData({ ...formData, category: val })}
          options={[
            { value: 'PERISHABLE', label: 'Perishable Goods' },
            { value: 'NON_PERISHABLE', label: 'Non-Perishable Goods' },
            { value: 'FROZEN', label: 'Frozen Food' },
            { value: 'HAZMAT', label: 'Hazardous Materials' },
          ]}
        />
      </div>

      <div>
        <label className={labelClass}>Max Shelf Capacity</label>
        <input
          type="number"
          placeholder="e.g. 100"
          min="1"
          value={formData.max_shelf_capacity}
          onChange={(e) =>
            setFormData({
              ...formData,
              max_shelf_capacity: e.target.value === '' ? '' : Number(e.target.value),
            })
          }
          required
          className={`${inputClass} tabular-nums`}
        />
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="erp-btn-inverse mt-2 w-full"
      >
        {isSubmitting
          ? isEditing
            ? 'Updating...'
            : 'Creating...'
          : isEditing
          ? 'Update Shelf'
          : 'Create Shelf'}
      </button>
    </form>
  );
}
