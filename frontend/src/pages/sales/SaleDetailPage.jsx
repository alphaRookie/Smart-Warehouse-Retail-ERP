import { useEffect, useState, useCallback, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import API from '../../api/axios';
import Modal from '../../components/customs/Modal';
import { isManager, isSuperUser } from '../../utils/Permissions';

// Map backend weather enum to human-readable label (matches ProductsPage & ProductDetailPage)
const WEATHER_LABEL = {
  HEAT_BOOST: 'Heat-Responsive',
  COLD_BOOST: 'Cold-Responsive',
  WEATHER_NEUTRAL: 'Weather-Neutral',
};

// Sawtooth tear edge drawn in SVG with non-scaling stroke so border weight stays 1.5px at any width
function ReceiptEdge({ position = 'top' }) {
  const teeth = 24;
  const width = 480;
  const height = 12;
  const step = width / teeth;

  const isTop = position === 'top';
  const baseY = isTop ? height : 0;
  const peakY = isTop ? 1 : height - 1;

  const points = [];
  for (let i = 0; i <= teeth; i++) {
    const x = i * step;
    points.push(`${x},${baseY}`);
    if (i < teeth) {
      points.push(`${x + step / 2},${peakY}`);
    }
  }

  const linePath = `M ${points.join(' L ')}`;
  const fillPath = `${linePath} L ${width},${baseY} L 0,${baseY} Z`;

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className={`block w-full h-[12px] print:hidden ${isTop ? '-mb-[1px]' : '-mt-[1px]'}`}
    >
      <path d={fillPath} fill="var(--surface)" />
      <path
        d={linePath}
        fill="none"
        stroke="var(--border-clear)"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

// Semicircular cutout notch punched along the tear line so the straight side border stops cleanly at the arc
function TearNotch({ side = 'left' }) {
  const isRight = side === 'right';
  return (
    <svg
      aria-hidden="true"
      width="15"
      height="24"
      viewBox="0 0 15 24"
      className={`absolute top-1/2 pointer-events-none print:hidden ${
        isRight ? '-right-[1.5px]' : '-left-[1.5px]'
      }`}
      style={{
        transform: isRight ? 'translateY(-50%) scaleX(-1)' : 'translateY(-50%)',
      }}
    >
      {/* Fills with outer workspace color to erase the straight border behind the notch */}
      <path d="M 0 0 L 0.75 0 A 12 12 0 0 1 0.75 24 L 0 24 Z" fill="var(--workspace-bg)" />
      <path
        d="M 0.75 0 A 12 12 0 0 1 0.75 24"
        fill="none"
        stroke="var(--border-clear)"
        strokeWidth="1.5"
      />
    </svg>
  );
}

// Deterministic vertical bar pattern seeded from receipt code so every slip gets a consistent unique barcode
function ReceiptBarcode({ code }) {
  const { bars, totalWidth } = useMemo(() => {
    let hash = 2166136261;
    for (let i = 0; i < code.length; i++) {
      hash ^= code.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }

    const pattern = [];
    let x = 0;

    // Push alternating bar (true) and gap (false) units
    const pushModules = (widths, isGuard = false) => {
      widths.forEach((w, idx) => {
        const isBar = idx % 2 === 0;
        if (isBar) {
          pattern.push({ x, w, isGuard });
        }
        x += w;
      });
    };

    // Start guard bars
    pushModules([2, 2, 2, 2], true);

    // Data bars derived deterministically from hashed seed
    for (let i = 0; i < 38; i++) {
      hash = (Math.imul(hash, 1664525) + 1013904223) >>> 0;
      const barW = (hash % 3) + 1; // 1–3 units wide
      const gapW = ((hash >>> 4) % 2) + 1; // 1–2 units gap
      pattern.push({ x, w: barW, isGuard: false });
      x += barW + gapW;
    }

    // End guard bars
    pushModules([2, 2, 2], true);

    return { bars: pattern, totalWidth: x };
  }, [code]);

  return (
    <svg
      role="img"
      aria-label={`Receipt barcode ${code}`}
      viewBox={`0 0 ${totalWidth} 44`}
      preserveAspectRatio="none"
      className="w-full max-w-[280px] h-[42px] mx-auto block"
    >
      {bars.map((bar, idx) => (
        <rect
          key={idx}
          x={bar.x}
          y={0}
          width={bar.w}
          height={bar.isGuard ? 44 : 36}
          fill="var(--text-primary)"
        />
      ))}
    </svg>
  );
}

export default function SaleDetailPage() {
  const { id } = useParams(); // Grabs dynamic :id from URL (e.g., /sales/31)
  const navigate = useNavigate();

  const [sale, setSale] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const canDelete = isManager() || isSuperUser();

  // Re-fetch sale record whenever URL :id changes and clear stale state on failure
  const fetchSale = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get(`/inventory/sales/${id}`);
      setSale(res.data);
    } catch (error) {
      console.error('Error loading sale details:', error);
      setSale(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchSale();
  }, [fetchSale]);

  // Delete receipt only after modal confirm, then replace history entry so Back won't revisit it
  const confirmDelete = async () => {
    setIsDeleting(true);
    try {
      await API.delete(`/inventory/sales/${id}`);
      toast.success(`Sales record #${id} deleted!`);
      navigate('/sales', { replace: true });
    } catch (err) {
      console.error('Failed to delete sales record:', err);
      toast.error(err.response?.data?.detail || 'Failed to delete sales record.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Copy receipt number for quick pasting into support notes or logs
  const handleCopyReceiptNo = async () => {
    try {
      await navigator.clipboard.writeText(`#${sale.id}`);
      toast.success(`Copied receipt #${sale.id}`);
    } catch {
      toast.error('Could not copy receipt number.');
    }
  };

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-[var(--text-muted)]">
        Loading receipt...
      </div>
    );
  }

  if (!sale) {
    return (
      <div className="py-12 text-center text-sm font-medium text-[#BB3544]">
        Sale record not found.
      </div>
    );
  }

  // Compute historical unit rate and internal profit margin from the locked sale snapshot
  const qty = Number(sale.quantity_sold || 0);
  const revenue = Number(sale.total_revenue || 0);
  const unitPrice = qty > 0 ? revenue / qty : 0;
  const product = sale.product_obj || null;
  const unitCost = Number(product?.unit_cost || 0);
  const totalCost = unitCost > 0 ? unitCost * qty : null;
  const estimatedProfit = totalCost !== null ? revenue - totalCost : null;
  const profitMarginPct =
    estimatedProfit !== null && revenue > 0
      ? ((estimatedProfit / revenue) * 100).toFixed(1)
      : null;

  const weatherText = product?.type ? WEATHER_LABEL[product.type] || product.type : 'N/A';

  // Split timestamp into date, clock time, and compact barcode date code (YYYYMMDD)
  const createdDate = sale.created_at ? new Date(sale.created_at) : null;
  const dateLabel = createdDate
    ? createdDate.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : 'N/A';
  const timeLabel = createdDate
    ? createdDate.toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : 'N/A';
  const compactDate = createdDate
    ? `${createdDate.getFullYear()}${String(createdDate.getMonth() + 1).padStart(2, '0')}${String(
        createdDate.getDate()
      ).padStart(2, '0')}`
    : '00000000';
  const paddedReceiptNo = String(sale.id).padStart(6, '0');
  const barcodeCode = `SM-${paddedReceiptNo}-${compactDate}`;

  return (
    <div className="max-w-[500px] mx-auto space-y-5">
      {/* Top Navigation & Actions Bar (hidden when printing so only the paper slip prints) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 print:hidden">
        <Link
          to="/sales"
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.65}
            stroke="currentColor"
            className="w-[15px] h-[15px]"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          Back to Sales Ledger
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="erp-btn-secondary erp-btn-sm"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.65}
              stroke="currentColor"
              className="w-[14px] h-[14px]"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z"
              />
            </svg>
            Print
          </button>

          {canDelete && (
            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="erp-btn-danger erp-btn-sm"
            >
              Delete
            </button>
          )}
        </div>
      </div>

      {/* Physical Paper Receipt Slip (no drop shadow; depth comes from surface contrast & cut edges) */}
      <article
        aria-label={`Sales receipt #${sale.id}`}
        className="w-full print:max-w-[380px] print:mx-auto"
      >
        <ReceiptEdge position="top" />

        <div className="bg-[var(--surface)] border-x-[1.5px] border-[var(--border-clear)] print:bg-white print:text-black print:border-[1.5px] print:border-[#141314]">
          {/* Section 1: Customer-Facing Receipt Body */}
          <div className="px-6 sm:px-8 pt-6 pb-7 space-y-5">
            {/* Store Masthead */}
            <header className="text-center space-y-2 pb-5 border-b-[1.5px] border-dashed border-[var(--border-clear)]">
              <div className="w-9 h-9 mx-auto rounded-[8px] bg-[var(--inverse-ground)] border-[1.5px] border-[var(--inverse-ground)] flex items-center justify-center">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.65}
                  stroke="var(--action-fill)"
                  className="w-[18px] h-[18px]"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 3v18l2.5-1.5L9 21l3-1.5L15 21l2.5-1.5L20 21V3l-2.5 1.5L15 3l-3 1.5L9 3 6.5 4.5 4 3Z"
                  />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 9h8M8 13h5" />
                </svg>
              </div>

              <div>
                <h1 className="text-[16px] font-bold tracking-[0.22em] uppercase text-[var(--text-primary)]">
                  SmartSense
                </h1>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)] mt-0.5">
                  Warehouse POS · Customer Receipt
                </p>
              </div>
            </header>

            {/* Compact Receipt Metadata Grid */}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[12px] pb-5 border-b-[1.5px] border-dashed border-[var(--border-clear)]">
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Receipt No.
                </dt>
                <dd className="mt-0.5">
                  <button
                    type="button"
                    onClick={handleCopyReceiptNo}
                    title="Click to copy receipt ID"
                    className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)] hover:underline underline-offset-2 tabular-nums cursor-pointer"
                  >
                    #{paddedReceiptNo}
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={1.65}
                      stroke="currentColor"
                      className="w-[12px] h-[12px] text-[var(--text-muted)] print:hidden"
                    >
                      <rect x="9" y="9" width="11" height="11" rx="2" />
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                    </svg>
                  </button>
                </dd>
              </div>

              <div className="text-right">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Copy Type
                </dt>
                <dd className="font-semibold text-[var(--text-primary)] mt-0.5 uppercase tracking-[0.04em]">
                  Customer Copy
                </dd>
              </div>

              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Date
                </dt>
                <dd className="font-semibold text-[var(--text-primary)] mt-0.5 tabular-nums">
                  {dateLabel}
                </dd>
              </div>

              <div className="text-right">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Time (24H)
                </dt>
                <dd className="font-semibold text-[var(--text-primary)] mt-0.5 tabular-nums">
                  {timeLabel}
                </dd>
              </div>
            </dl>

            {/* Line Items Table mimicking a real checkout slip */}
            <div className="space-y-3 pb-4 border-b-[1.5px] border-dashed border-[var(--border-clear)]">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)] pb-1.5 border-b border-dashed border-[var(--hairline)]">
                <span>Item / Description</span>
                <span>Amount</span>
              </div>

              <div className="flex items-start justify-between gap-4 py-1">
                <div className="min-w-0 space-y-1">
                  {product ? (
                    <Link
                      to={`/products/${product.id}`}
                      className="text-[14px] font-semibold text-[var(--text-primary)] hover:underline underline-offset-2 block leading-snug print:no-underline"
                    >
                      {product.name}
                    </Link>
                  ) : (
                    <span className="text-[14px] italic text-[var(--text-muted)] block">
                      Unknown Product
                    </span>
                  )}

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-[var(--text-muted)] tabular-nums">
                    {product && <span>SKU #{product.id}</span>}
                    {product?.type && <span>· {weatherText}</span>}
                    {product?.is_deleted && (
                      <span className="px-1.5 py-0 text-[9.5px] font-bold uppercase rounded bg-[#FCEEF0] text-[#BB3544] border border-[#BB3544]/40 print:hidden">
                        Archived
                      </span>
                    )}
                  </div>

                  {/* Register math line directly beneath item name */}
                  <p className="text-[12px] text-[var(--text-secondary)] tabular-nums pt-0.5">
                    {qty} {qty === 1 ? 'unit' : 'units'} × ${unitPrice.toFixed(2)}
                  </p>
                </div>

                <span className="text-[14px] font-semibold text-[var(--text-primary)] tabular-nums shrink-0">
                  ${revenue.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Subtotal & Quantity Summary Lines */}
            <div className="space-y-1.5 text-[12.5px]">
              <div className="flex items-center justify-between text-[var(--text-secondary)]">
                <span>Units Deducted</span>
                <span className="font-medium tabular-nums">
                  {qty} {qty === 1 ? 'unit' : 'units'}
                </span>
              </div>
              <div className="flex items-center justify-between text-[var(--text-secondary)]">
                <span>Unit Rate (Locked)</span>
                <span className="font-medium tabular-nums">${unitPrice.toFixed(2)}</span>
              </div>
            </div>

            {/* Double-Ruled Accounting Grand Total */}
            <div className="pt-3.5 pb-3 border-t-[1.5px] border-b-[3px] border-double border-[var(--inverse-ground)] flex items-baseline justify-between gap-3">
              <div>
                <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[var(--text-primary)]">
                  Total Paid
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">Locked receipt amount</p>
              </div>
              <p className="text-[32px] font-bold tracking-[-1px] text-[var(--text-primary)] tabular-nums leading-none">
                ${revenue.toFixed(2)}
              </p>
            </div>

            {/* Ink Stamp Row sitting opposite factual fulfillment note (never overlaps digits) */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-[var(--text-muted)] leading-snug">
                Inventory deducted automatically
                <br />
                from assigned shelf allocation.
              </p>

              <div className="-rotate-3 shrink-0 px-3 py-1 rounded-[4px] border-[1.5px] border-[#1e905e]/70 bg-[#EAF7EF] text-[#1e905e] text-center select-none">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] leading-tight">
                  Paid
                </p>
                <p className="text-[8.5px] font-semibold uppercase tracking-[0.08em] tabular-nums leading-tight mt-0.5">
                  {dateLabel}
                </p>
              </div>
            </div>

            {/* Barcode & Closing Footer */}
            <footer className="pt-4 space-y-2 text-center">
              <ReceiptBarcode code={barcodeCode} />
              <p className="text-[10.5px] font-medium tracking-[0.22em] text-[var(--text-muted)] tabular-nums">
                {barcodeCode}
              </p>
              <p className="text-[10.5px] text-[var(--text-muted)] pt-1">
                Retain this receipt for inventory reconciliation.
              </p>
            </footer>
          </div>

          {/* Perforated Tear-Off Seam separating Customer Slip from Internal Margin Audit */}
          <div className="relative h-6 flex items-center justify-center print:hidden">
            <div className="w-full border-t-[1.5px] border-dashed border-[var(--border-clear)]" />
            <span className="absolute bg-[var(--surface)] px-2.5 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
              Internal Copy · Tear Here
            </span>
            <TearNotch side="left" />
            <TearNotch side="right" />
          </div>

          {/* Section 2: Internal Store Margin Stub (excluded when printing customer receipt) */}
          <div className="px-6 sm:px-8 pt-3 pb-6 space-y-3 print:hidden">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Store Margin Audit (Not Printed)
              </p>
              {product && (
                <Link
                  to={`/products/${product.id}`}
                  className="text-[11px] font-semibold text-[var(--text-primary)] hover:underline underline-offset-2 tabular-nums"
                >
                  Inspect SKU #{product.id} →
                </Link>
              )}
            </div>

            <div className="border-[1.5px] border-[var(--hairline)] rounded-[10px] bg-[var(--workspace-bg)] overflow-hidden divide-y divide-[var(--hairline)]">
              <div className="grid grid-cols-2 divide-x divide-[var(--hairline)]">
                <div className="px-3.5 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Catalog Unit Cost
                  </p>
                  <p className="text-[14px] font-semibold text-[var(--text-primary)] tabular-nums mt-0.5">
                    {unitCost > 0 ? `$${unitCost.toFixed(2)}` : 'N/A'}
                  </p>
                </div>

                <div className="px-3.5 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Total COGS
                  </p>
                  <p className="text-[14px] font-semibold text-[var(--text-primary)] tabular-nums mt-0.5">
                    {totalCost !== null ? `$${totalCost.toFixed(2)}` : 'N/A'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 divide-x divide-[var(--hairline)]">
                <div className="px-3.5 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Est. Gross Profit
                  </p>
                  <p
                    className={`text-[14px] font-semibold tabular-nums mt-0.5 ${
                      estimatedProfit === null
                        ? 'text-[var(--text-muted)]'
                        : estimatedProfit >= 0
                        ? 'text-[#1e905e]'
                        : 'text-[#BB3544]'
                    }`}
                  >
                    {estimatedProfit !== null ? `$${estimatedProfit.toFixed(2)}` : 'N/A'}
                  </p>
                </div>

                <div className="px-3.5 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Gross Margin
                  </p>
                  <p
                    className={`text-[14px] font-semibold tabular-nums mt-0.5 ${
                      profitMarginPct === null
                        ? 'text-[var(--text-muted)]'
                        : Number(profitMarginPct) >= 0
                        ? 'text-[#1e905e]'
                        : 'text-[#BB3544]'
                    }`}
                  >
                    {profitMarginPct !== null ? `${profitMarginPct}%` : 'N/A'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <ReceiptEdge position="bottom" />
      </article>

      {/* Delete Confirmation Popup */}
      {showDeleteModal && (
        <Modal
          onClose={() => setShowDeleteModal(false)}
          title={`Delete Sale #${sale.id}`}
          maxWidth="max-w-sm"
          closeOnBackdrop
          busy={isDeleting}
        >
          <p className="text-sm text-[var(--text-muted)] mb-5">
            Are you sure you want to delete this sales record?
          </p>
          <div className="flex justify-end gap-2">
            <button
              data-autofocus
              type="button"
              disabled={isDeleting}
              onClick={() => setShowDeleteModal(false)}
              className="erp-btn-secondary disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={confirmDelete}
              className="erp-btn-danger"
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
