import { useId } from 'react';

/**
 * Textarea — multi-line labeled input with validation feedback.
 *
 * @param {object} props
 * @param {string} [props.label] - Visible field label.
 * @param {string} [props.error] - Validation error message.
 * @param {string} [props.helperText] - Hint text shown when there is no error.
 * @param {number} [props.rows=4] - Initial visible line count.
 * @param {string} [props.id] - Optional explicit DOM id.
 * @param {string} [props.className=''] - Extra classes for the textarea element.
 * @param {string} [props.wrapperClassName=''] - Extra classes for the outer wrapper.
 */
export default function Textarea({
  label,
  error,
  helperText,
  rows = 4,
  id,
  className = '',
  wrapperClassName = '',
  ...rest
}) {
  const generatedId = useId();
  const textareaId = id || generatedId;
  const feedbackId = `${textareaId}-feedback`;

  return (
    <div className={`flex flex-col gap-1 ${wrapperClassName}`}>
      {label && (
        <label htmlFor={textareaId} className="text-sm font-medium text-heading">
          {label}
          {rest.required && <span className="text-error ml-0.5" aria-hidden="true">*</span>}
        </label>
      )}
      <textarea
        id={textareaId}
        rows={rows}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error || helperText ? feedbackId : undefined}
        className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-heading placeholder:text-body/60 transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-offset-bg disabled:bg-surface-alt/60 disabled:cursor-not-allowed ${
          error
            ? 'border-error focus:ring-error'
            : 'border-surface-alt hover:border-sage-fill focus:border-primary focus:ring-primary'
        } ${className}`}
        {...rest}
      />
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
