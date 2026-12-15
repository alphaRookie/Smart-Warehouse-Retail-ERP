import { Link } from 'react-router-dom';

// Visual badge colors for SpoilageCheck severity levels ('DANGER' vs 'WARNING')
const LEVEL_STYLES = {
  DANGER: {
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'bg-rose-500',
    rowTint: 'hover:bg-gray-50',
  },
  WARNING: {
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    rowTint: 'hover:bg-gray-50',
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
  // Flip ascending <-> descending sort order when user clicks a column header
  const handleHeaderSort = (colKey) => {
    if (ordering === colKey) {
      onSortChange(`-${colKey}`);
    } else {
      onSortChange(colKey);
    }
  };

  // Show ▲ / ▼ arrow on the currently sorted column
  const renderSortArrow = (colKey) => {
    const isAsc = ordering === colKey;
    const isDesc = ordering === `-${colKey}`;
    return (
      <span className={`text-[11px] ${isAsc || isDesc ? 'text-indigo-600 font-bold' : 'text-gray-400'}`}>
        {isAsc ? '▲' : isDesc ? '▼' : '⇅'}
      </span>
    );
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

  const allSelected = records.length > 0 && selectedIds.length === records.length;

  return (
    <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {/* Bulk select checkbox */}
              <th className="py-3 px-4 w-10">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={onToggleSelectAll}
                  className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                />
              </th>

              {/* Check ID */}
              <th
                onClick={() => handleHeaderSort('id')}
                className="py-3 px-4 cursor-pointer hover:text-gray-900 select-none"
              >
                <div className="inline-flex items-center gap-1">
                  <span>Check #</span>
                  {renderSortArrow('id')}
                </div>
              </th>

              {/* Severity Level ('DANGER' vs 'WARNING') */}
              <th
                onClick={() => handleHeaderSort('level')}
                className="py-3 px-4 cursor-pointer hover:text-gray-900 select-none"
              >
                <div className="inline-flex items-center gap-1">
                  <span>Risk Level</span>
                  {renderSortArrow('level')}
                </div>
              </th>

              {/* Target Product */}
              <th className="py-3 px-4">Product</th>

              {/* Diagnostic Message */}
              <th className="py-3 px-4">Spoilage Assessment</th>

              {/* Checked Timestamp */}
              <th
                onClick={() => handleHeaderSort('created_at')}
                className="py-3 px-4 cursor-pointer hover:text-gray-900 select-none"
              >
                <div className="inline-flex items-center gap-1">
                  <span>Checked At</span>
                  {renderSortArrow('created_at')}
                </div>
              </th>

              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-100 text-sm">
            {records.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-gray-400 text-sm">
                  No spoilage check records match your current filter.
                </td>
              </tr>
            ) : (
              records.map((item) => {
                const isSelected = selectedIds.includes(item.id);
                const style = LEVEL_STYLES[item.level] || LEVEL_STYLES.WARNING;

                // Safely grab product ID & name whether serializer returns nested object or flat ID
                const prodObj =
                  item.product_obj || (typeof item.product === 'object' ? item.product : null);
                const prodId = prodObj?.id ?? item.product;
                const prodName = prodObj?.name || item.product_name || `Product #${prodId}`;

                return (
                  <tr
                    key={item.id}
                    className={`transition-colors ${
                      isSelected ? 'bg-indigo-50/50' : style.rowTint
                    }`}
                  >
                    {/* Row checkbox */}
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelect(item.id)}
                        className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                      />
                    </td>

                    {/* Record #ID */}
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-gray-600">
                      #{item.id}
                    </td>

                    {/* Risk Level Pill */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-bold rounded-full border ${style.badge}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                        {item.level}
                      </span>
                    </td>

                    {/* Clickable link straight to that product's detail page */}
                    <td className="py-3 px-4 font-medium text-gray-900 whitespace-nowrap">
                      {prodId ? (
                        <Link to={`/products/${prodId}`} className="hover:text-indigo-600">
                          {prodName}{' '}
                          <span className="text-xs font-normal text-gray-400">#{prodId}</span>
                        </Link>
                      ) : (
                        <span className="text-gray-400 italic">Unknown Product</span>
                      )}
                    </td>

                    {/* Assessment message */}
                    <td className="py-3 px-4 text-gray-600 max-w-md">
                      <p className="line-clamp-2 text-xs leading-relaxed">{item.message}</p>
                    </td>

                    {/* Timestamp */}
                    <td className="py-3 px-4 text-xs text-gray-500 whitespace-nowrap">
                      {formatDate(item.created_at)}
                    </td>

                    {/* Inspect / Delete actions */}
                    <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                      <Link
                        to={`/spoilage/${item.id}`}
                        className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
                      >
                        View
                      </Link>

                      <button
                        type="button"
                        onClick={() => onDeleteClick(item.id)}
                        className="text-xs font-medium text-rose-600 hover:text-rose-800 cursor-pointer"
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
