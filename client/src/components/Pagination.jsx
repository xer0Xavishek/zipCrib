/**
 * Pagination — page navigation bar matching the ?page=1&limit=12 API convention.
 *
 * Why: keeps long lists scannable by rendering compact page buttons with
 * ellipses when totalPages grows large.
 *
 * @param {object} props
 * @param {number} props.page - Current 1-based page number.
 * @param {number} props.totalPages - Total number of pages available.
 * @param {(nextPage: number) => void} props.onPageChange - Handler called with target page.
 * @param {string} [props.className=''] - Extra Tailwind classes.
 */
export default function Pagination({ page, totalPages, onPageChange, className = '' }) {
  if (!totalPages || totalPages <= 1) return null;

  // Build compact page list: always show first, last, current, and neighbors
  const buildPages = () => {
    const pages = [];
    for (let i = 1; i <= totalPages; i += 1) {
      if (i === 1 || i === totalPages || Math.abs(i - page) <= 1) {
        pages.push(i);
      } else if (pages[pages.length - 1] !== '...') {
        pages.push('...');
      }
    }
    return pages;
  };

  const pages = buildPages();

  return (
    <nav aria-label="Pagination" className={`flex items-center justify-center gap-1 ${className}`}>
      <button
        type="button"
        onClick={() => onPageChange(page - 1)}
        disabled={page <= 1}
        aria-label="Previous page"
        className="rounded-lg border border-surface-alt bg-white px-3 py-1.5 text-sm font-medium text-heading transition-colors duration-150 hover:bg-sage-tint disabled:opacity-40 disabled:cursor-not-allowed"
      >
        Prev
      </button>

      {pages.map((item, idx) =>
        item === '...' ? (
          <span key={`ellipsis-${idx}`} className="px-2 text-sm text-body" aria-hidden="true">
            …
          </span>
        ) : (
          <button
            key={item}
            type="button"
            onClick={() => onPageChange(item)}
            aria-current={item === page ? 'page' : undefined}
            className={`min-w-[36px] rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150 ${
              item === page
                ? 'bg-primary text-white border border-primary'
                : 'border border-surface-alt bg-white text-heading hover:bg-sage-tint'
            }`}
          >
            {item}
          </button>
        )
      )}

      <button
        type="button"
        onClick={() => onPageChange(page + 1)}
        disabled={page >= totalPages}
        aria-label="Next page"
        className="rounded-lg border border-surface-alt bg-white px-3 py-1.5 text-sm font-medium text-heading transition-colors duration-150 hover:bg-sage-tint disabled:opacity-40 disabled:cursor-not-allowed"
      >
        Next
      </button>
    </nav>
  );
}
