/**
 * Card — elevated surface container following the Sentinel / ZipCrib recipe.
 *
 * Why: enforces consistent 16px border radius, 1px #EEE8D5 border, and soft
 * shadow across listing cards, dashboard panels, and booking summary cards.
 *
 * @param {object} props
 * @param {'none'|'sm'|'md'|'lg'} [props.padding='md'] - Inner spacing preset.
 * @param {boolean} [props.hoverable=false] - Adds subtle lift on hover.
 * @param {string} [props.className=''] - Extra Tailwind classes.
 * @param {React.ReactNode} props.children - Card body content.
 */
export default function Card({
  padding = 'md',
  hoverable = false,
  className = '',
  children,
  ...rest
}) {
  const paddings = {
    none: '',
    sm: 'p-3',
    md: 'p-5',
    lg: 'p-6',
  };

  return (
    <div
      className={`bg-white rounded-card border border-surface-alt shadow-card transition-all duration-150 ${
        hoverable ? 'hover:border-sage-fill hover:shadow-md' : ''
      } ${paddings[padding] ?? paddings.md} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
