import { Link } from 'react-router-dom';

// Master column list matching ProductTable / OrderPredTable pattern
const ALL_SPOILAGE_COLUMNS = [
  { key: 'id', label: 'Check #', sortable: true },
  { key: 'level', label: 'Risk Level', sortable: true },
  { key: 'product', label: 'Product', sortable: false },
  { key: 'message', label: 'Spoilage Assessment', sortable: false },
  { key: 'created_at', label: 'Checked At', sortable: true },
];

// Status badge tokens matching ShelfDetailPage/SaleDetailPage for instant severity scan
const LEVEL_STYLES = {
  DANGER: {
    pill: 'bg-[#FCEEF0] text-[#BB3544] border-[#BB3544]/40',
    dot: 'bg-[#BB3544]',
  },
  WARNING: {
    pill: 'bg-[#FFF6E5] text-[#af7510] border-[#af7510]/40',
    dot: 'bg-[#af7510]',
  },
};

export default function SpoilCheckTable({
  records,
  ordering,
  onSortChange,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onDeleteClick,
}) {
  // Flip ascending <-> descending sort when user clicks a column header
  const handleHeaderSort = (colKey) => {
    if (ordering === colKey) {
      onSortChange(`-${colKey}`);
    } else {
      onSortChange(colKey);
    }
  };

  // Format ISO timestamp into readable 24-hour date (e.g., "Dec 8, 2026, 17:05")
  const formatDate = (isoString) => {
    if (!isoString) return 'N/A';
    return new Date(isoString).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  };

  // Only treat as select-all when every currently visible row is checked
  const allSelected = records.length > 0 && records.every((r) => selectedIds.includes(r.id));

  return (
    <div className="erp-panel overflow-hidden">
      {/* allow keyboard users to focus and scroll wide tables horizontally */}
      <div
        tabIndex={0}
        aria-label="Spoilage checks data table"
        className="overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--inverse-ground)]"
      >
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[var(--surface)] border-b-[1.5px] border-[var(--border-clear)] text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
              {/* Select all checkbox */}
              <th className="py-3 px-4 w-10">
                <input
                  type="checkbox"
                  aria-label="Select all visible spoilage checks"
                  checked={allSelected}
                  onChange={onToggleSelectAll}
                  className="rounded border-[var(--border-clear)] accent-[var(--inverse-ground)] cursor-pointer"
                />
              </th>

              {/* Dynamic sortable column headers matching ProductTable */}
              {ALL_SPOILAGE_COLUMNS.map((col) => {
                const isAsc = ordering === col.key;
                const isDesc = ordering === `-${col.key}`;

                return (
                  <th
                    key={col.key}
                    onClick={() => col.sortable && handleHeaderSort(col.key)}
                    className={`py-3 px-4 select-none whitespace-nowrap ${
                      col.sortable
                        ? 'cursor-pointer hover:text-[var(--text-primary)] transition-colors'
                        : ''
                    }`}
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>{col.label}</span>
                      {col.sortable && (
                        <span
                          className={`text-[10px] ${
                            isAsc || isDesc
                              ? 'text-[var(--text-primary)] font-bold'
                              : 'text-[var(--text-muted)]/60'
                          }`}
                        >
                          {isAsc ? '▲' : isDesc ? '▼' : '⇅'}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}

              <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--hairline)] text-[13.5px] bg-[var(--workspace-bg)]">
            {records.length === 0 ? (
              <tr>
                <td
                  colSpan={ALL_SPOILAGE_COLUMNS.length + 2}
                  className="py-10 text-center text-[13px] text-[var(--text-muted)]"
                >
                  No spoilage check records match your current filter.
                </td>
              </tr>
            ) : (
              records.map((item) => {
                const isSelected = selectedIds.includes(item.id);
                const style = LEVEL_STYLES[item.level] || LEVEL_STYLES.WARNING;

                // Read product ID & name safely whether serializer sends nested object or flat ID
                const prodObj =
                  item.product_obj || (typeof item.product === 'object' ? item.product : null);
                const prodId = prodObj?.id ?? item.product;
                const hasProdId = prodId !== null && prodId !== undefined && prodId !== '';
                const prodName =
                  prodObj?.name || item.product_name || (hasProdId ? `Product #${prodId}` : '');

                return (
                  <tr
                    key={item.id}
                    className={`transition-colors ${
                      isSelected
                        ? 'bg-[var(--action-fill)]/20'
                        : 'hover:bg-[var(--surface)]/60'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        aria-label={`Select spoilage check #${item.id}`}
                        checked={isSelected}
                        onChange={() => onToggleSelect(item.id)}
                        className="rounded border-[var(--border-clear)] accent-[var(--inverse-ground)] cursor-pointer"
                      />
                    </td>

                    <td className="py-3 px-4 font-mono text-[12px] font-semibold text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                      #{item.id}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold rounded-full border ${style.pill}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                        {item.level}
                      </span>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      {hasProdId ? (
                        <div className="inline-flex items-center gap-2">
                          <Link
                            to={`/products/${prodId}`}
                            className="font-semibold text-[var(--text-primary)] hover:underline underline-offset-2"
                          >
                            {prodName}
                          </Link>
                        </div>
                      ) : (
                        <span className="text-[13px] italic text-[var(--text-muted)]">
                          Unknown Product
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-[var(--text-secondary)] max-w-md">
                      <p className="line-clamp-2 text-[12.5px] leading-relaxed">{item.message}</p>
                    </td>

                    <td className="py-3 px-4 text-[12px] text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                      {formatDate(item.created_at)}
                    </td>

                    <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onDeleteClick(item.id)}
                        className="erp-btn-ghost !text-[#BB3544] hover:opacity-80"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
