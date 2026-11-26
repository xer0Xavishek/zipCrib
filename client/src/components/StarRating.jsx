import { useState } from 'react';

/**
 * StarRating — displays or collects a 1–5 star rating.
 *
 * Why: supports both read-only listing/profile displays and interactive
 * review submission forms with hover previews.
 *
 * @param {object} props
 * @param {number} [props.value=0] - Current score from 0 to 5.
 * @param {(rating: number) => void} [props.onChange] - Providing onChange enables interactive mode.
 * @param {number} [props.count] - Optional review count shown beside the stars.
 * @param {boolean} [props.showValue=false] - Shows numeric score (e.g. 4.8).
 * @param {'sm'|'md'|'lg'} [props.size='md'] - Star icon size.
 * @param {string} [props.className=''] - Extra Tailwind classes.
 */
export default function StarRating({
  value = 0,
  onChange,
  count,
  showValue = false,
  size = 'md',
  className = '',
}) {
  const [hovered, setHovered] = useState(0);
  const interactive = typeof onChange === 'function';
  const activeValue = interactive && hovered > 0 ? hovered : value;

  const sizes = {
    sm: 'h-4 w-4',
    md: 'h-5 w-5',
    lg: 'h-6 w-6',
  };

  return (
    <div
      className={`inline-flex items-center gap-1.5 ${className}`}
      role={interactive ? 'radiogroup' : undefined}
      aria-label={interactive ? 'Select star rating' : `Rated ${value} out of 5`}
    >
      <div className="inline-flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = activeValue >= star - 0.25;
          const starSvg = (
            <svg
              className={`${sizes[size] || sizes.md} transition-colors duration-150 ${
                filled ? 'text-primary fill-primary' : 'text-sage-fill/60 fill-none'
              }`}
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="1.75"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z"
              />
            </svg>
          );

          if (!interactive) {
            return <span key={star}>{starSvg}</span>;
          }

          return (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={value === star}
              aria-label={`${star} star${star > 1 ? 's' : ''}`}
              onClick={() => onChange(star)}
              onMouseEnter={() => setHovered(star)}
              onMouseLeave={() => setHovered(0)}
              className="rounded p-0.5 hover:scale-110 transition-transform duration-150"
            >
              {starSvg}
            </button>
          );
        })}
      </div>

      {showValue && (
        <span className="text-sm font-medium text-heading">
          {Number(value || 0).toFixed(1)}
        </span>
      )}
      {typeof count === 'number' && (
        <span className="text-xs text-body">({count})</span>
      )}
    </div>
  );
}
