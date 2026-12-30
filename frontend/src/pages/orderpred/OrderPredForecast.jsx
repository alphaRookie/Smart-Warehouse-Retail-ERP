import { useState, useEffect } from 'react';
import API from '../../api/axios';
import toast from 'react-hot-toast';
import SinglePrediction from '../../components/orderpred/SinglePrediction';
import BatchPrediction from '../../components/orderpred/BatchPrediction';

export default function OrderPredPage() {
  const [activeTab, setActiveTab] = useState('single'); // tracks which tab am I on right now
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState([]);

  useEffect(() => {
    // skip refetch if products are already loaded
    if (products.length === 0) {
      fetchProducts();
    }
  }, []);

  // Load product list once and pass it down to both prediction tabs
  const fetchProducts = async () => {
    setLoading(true);
    try {
      const response = await API.get('/inventory/product');
      const list = Array.isArray(response.data) ? response.data : response.data.results || [];
      setProducts(list);
    } catch (err) {
      console.error('Error fetching products for prediction:', err);
      toast.error('Failed to load products.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.8px] text-[var(--text-primary)]">
            Order Demand Forecasting
          </h1>
          <p className="text-[13px] text-[var(--text-muted)] mt-1">
            Predict inventory replenishment demands using SmartSense predictive models.
          </p>
        </div>

        {/* Segmented Tab Switcher */}
        <div className="erp-surface !rounded-[9px] p-0.5 inline-flex items-center">
          {[
            { key: 'single', label: 'Single Item Prediction' },
            { key: 'batch', label: 'Batch Inventory Prediction' },
          ].map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-[7px] transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[var(--inverse-ground)] text-[var(--inverse-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Header and tabs stay fixed while products load */}
      {loading && (
        <div className="erp-panel py-12 px-6 text-center text-sm text-[var(--text-muted)]">
          Loading products...
        </div>
      )}

      {!loading && activeTab === 'single' && (
        <SinglePrediction products={products} />
      )}

      {/* Stack BatchPrediction's 2 fragment cards vertically with matching spacing */}
      {!loading && activeTab === 'batch' && (
        <div className="space-y-6">
          <BatchPrediction products={products} />
        </div>
      )}
    </div>
  );
}
