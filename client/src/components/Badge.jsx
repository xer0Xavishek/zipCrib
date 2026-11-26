/**
 * Badge — compact status or category pill.
 *
 * Design rule: light sage is used as fill with dark text for AA contrast.
 * Solarized orange (`highlight`) is reserved for seasonal badges, "available now"
 * pins, and advisory warnings.
 *
 * @param {object} props
 * @param {'sage'|'primary'|'neutral'|'highlight'|'error'} [props.variant='sage'] - Visual tone.
 * @param {string} [props.className=''] - Extra Tailwind classes.
 * @param {React.ReactNode} props.children - Badge text or icon.
 */
export default function Badge({ variant = 'sage', className = '', children }) {
  const variants = {
    sage: 'bg-sage-tint text-heading border-sage-fill/60',
    primary: 'bg-primary text-white border-transparent',
    neutral: 'bg-surface-alt text-heading border-surface-alt',
    highlight: 'bg-highlight/10 text-highlight border-highlight/30',
    error: 'bg-error/10 text-error border-error/30',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium leading-5 ${
        variants[variant] || variants.sage
      } ${className}`}
    >
      {children}
    </span>
  );
}
