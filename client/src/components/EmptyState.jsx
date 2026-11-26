/**
 * EmptyState — friendly placeholder shown when a query returns no records.
 *
 * Why: Hard Rule 1 forbids hardcoded or mock fallback items. Every empty list
 * renders this component instead with a clear next action.
 *
 * @param {object} props
 * @param {React.ReactNode} [props.icon] - Optional custom icon element.
 * @param {string} props.title - Short headline explaining what is missing.
 * @param {string} [props.description] - Helpful guidance on what to do next.
 * @param {React.ReactNode} [props.action] - Optional CTA button or link.
 * @param {string} [props.className=''] - Extra Tailwind classes.
 */
export default function EmptyState({
  icon,
  title,
  description,
  action,
  className = '',
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center rounded-card border border-dashed border-sage-fill bg-bg/60 px-6 py-12 ${className}`}
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-sage-tint text-primary">
        {icon || (
          <svg
            className="h-6 w-6"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
            <path d="m3.3 7 8.7 5 8.7-5" />
            <path d="M12 22V12" />
          </svg>
        )}
      </div>
      <h3 className="font-display text-lg font-medium text-heading">{title}</h3>
      {description && (
        <p className="mt-1 max-w-sm text-sm text-body">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
