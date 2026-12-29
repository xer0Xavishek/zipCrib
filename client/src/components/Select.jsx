import { useId } from 'react';

/**
 * Select — labeled dropdown field matching the Solarized/sage Input styling.
 *
 * @param {object} props
 * @param {string} [props.label] - Visible field label.
 * @param {Array<{value: string, label: string}|string>} [props.options=[]] - Choices.
 * @param {string} [props.placeholder] - Optional disabled first option text.
 * @param {string} [props.error] - Validation error message.
 * @param {string} [props.helperText] - Hint text shown when there is no error.
 * @param {string} [props.id] - Optional explicit DOM id.
 * @param {string} [props.className=''] - Extra classes for the select element.
 * @param {string} [props.wrapperClassName=''] - Extra classes for the outer wrapper.
 */
export default function Select({
  label,
  options = [],
  placeholder,
  error,
  helperText,
  id,
  className = '',
  wrapperClassName = '',
  children,
  ...rest
}) {
  const generatedId = useId();
  const selectId = id || generatedId;
  const feedbackId = `${selectId}-feedback`;

  return (
    <div className={`flex flex-col gap-1 ${wrapperClassName}`}>
      {label && (
        <label htmlFor={selectId} className="text-sm font-medium text-heading">
          {label}
          {rest.required && <span className="text-error ml-0.5" aria-hidden="true">*</span>}
        </label>
      )}
      <select
        id={selectId}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error || helperText ? feedbackId : undefined}
        className={`h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-heading transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-offset-bg disabled:bg-surface-alt/60 disabled:cursor-not-allowed ${
          error
            ? 'border-error focus:ring-error'
            : 'border-surface-alt hover:border-sage-fill focus:border-primary focus:ring-primary'
        } ${className}`}
        {...rest}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((opt) => {
          const val = typeof opt === 'string' ? opt : opt.value;
          const text = typeof opt === 'string' ? opt : opt.label;
          return (
            <option key={val} value={val}>
              {text}
            </option>
          );
        })}
        {children}
      </select>
      {error && (
        <p id={feedbackId} className="text-xs text-error" role="alert">
          {error}
        </p>
      )}
      {!error && helperText && (
        <p id={feedbackId} className="text-xs text-body">
          {helperText}
        </p>
      )}
    </div>
  );
}
