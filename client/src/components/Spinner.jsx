/**
 * Spinner — lightweight SVG loading indicator.
 *
 * Why: uses pure inline SVG instead of an external icon package so it renders
 * immediately with zero extra bundle dependencies.
 *
 * @param {object} props
 * @param {'sm'|'md'|'lg'} [props.size='md'] - Visual diameter of the spinner.
 * @param {string} [props.label='Loading'] - Screen-reader status text.
 * @param {string} [props.className=''] - Additional Tailwind classes (e.g. text color).
 */
export default function Spinner({ size = 'md', label = 'Loading', className = '' }) {
  const sizes = {
    sm: 'h-4 w-4',
    md: 'h-6 w-6',
    lg: 'h-8 w-8',
  };

  return (
    <span role="status" aria-label={label} className={`inline-flex items-center ${className}`}>
      <svg
        className={`animate-spin ${sizes[size] || sizes.md}`}
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <circle
          className="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="3"
        />
        <path
          className="opacity-85"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
        />
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  );
}
