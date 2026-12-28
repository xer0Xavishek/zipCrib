import Spinner from './Spinner';

/**
 * Button — accessible action button with primary, secondary, and ghost variants.
 *
 * Why: centralises button styling, focus rings, and loading-state locking so
 * forms cannot be double-submitted during API requests.
 *
 * @param {object} props
 * @param {'primary'|'secondary'|'ghost'} [props.variant='primary'] - Visual style.
 * @param {'sm'|'md'|'lg'} [props.size='md'] - Padding and font size preset.
 * @param {boolean} [props.loading=false] - Shows a spinner and disables clicks.
 * @param {boolean} [props.disabled=false] - Disables the button.
 * @param {'button'|'submit'|'reset'} [props.type='button'] - Native button type.
 * @param {string} [props.className=''] - Extra Tailwind classes.
 * @param {React.ReactNode} props.children - Button label or content.
 */
export default function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  children,
  ...rest
}) {
  const variants = {
    primary:
      'bg-primary text-white hover:bg-primary-hover border border-transparent',
    secondary:
      'bg-white text-heading hover:bg-sage-tint/60 border border-primary/45 shadow-sm',
    ghost:
      'bg-transparent text-heading hover:bg-surface-alt/70 border border-transparent',
  };

  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-5 py-2.5 text-base',
  };

  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-sans font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:opacity-50 disabled:cursor-not-allowed ${
        variants[variant] || variants.primary
      } ${sizes[size] || sizes.md} ${className}`}
      {...rest}
    >
      {loading && <Spinner size="sm" label="Working" />}
      {children}
    </button>
  );
}
