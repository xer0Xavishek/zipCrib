import { useEffect, useId, useRef, useState } from 'react';

/**
 * ImageUploader — multi-file image picker with instant previews and removal.
 *
 * Why: lets features (Listing photos, Inventory check-in, Dispute evidence)
 * preview local selections before submitting FormData to the Express/Cloudinary
 * backend, and cleanly revokes object URLs to avoid memory leaks.
 *
 * @param {object} props
 * @param {Array<{file?: File, url: string, name?: string}>} [props.value] - Optional controlled items.
 * @param {(items: Array<{file?: File, url: string, name?: string}>) => void} [props.onChange] - Fired when images are added or removed.
 * @param {number} [props.maxFiles=6] - Maximum number of images allowed.
 * @param {number} [props.maxSizeMB=5] - Per-file size limit in megabytes.
 * @param {string} [props.label='Upload photos'] - Section label.
 * @param {string} [props.helperText] - Hint text shown under the label.
 */
export default function ImageUploader({
  value,
  onChange,
  maxFiles = 6,
  maxSizeMB = 5,
  label = 'Upload photos',
  helperText,
}) {
  const inputId = useId();
  const inputRef = useRef(null);
  const [internalItems, setInternalItems] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');

  // Support both controlled (value + onChange) and uncontrolled local usage
  const items = value !== undefined ? value : internalItems;
  const createdUrlsRef = useRef([]);

  useEffect(() => {
    return () => {
      createdUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const updateItems = (next) => {
    if (value === undefined) setInternalItems(next);
    if (onChange) onChange(next);
  };

  const handleFiles = (fileList) => {
    setErrorMsg('');
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;

    const remaining = maxFiles - items.length;
    if (remaining <= 0) {
      setErrorMsg(`You can upload up to ${maxFiles} images.`);
      return;
    }

    const accepted = [];
    for (const file of incoming.slice(0, remaining)) {
      if (!file.type.startsWith('image/')) {
        setErrorMsg('Only image files (JPG, PNG, WebP) are allowed.');
        continue;
      }
      if (file.size > maxSizeMB * 1024 * 1024) {
        setErrorMsg(`Each image must be under ${maxSizeMB} MB.`);
        continue;
      }
      const url = URL.createObjectURL(file);
      createdUrlsRef.current.push(url);
      accepted.push({ file, url, name: file.name });
    }

    if (accepted.length) {
      updateItems([...items, ...accepted]);
    }
  };

  const handleRemove = (index) => {
    const target = items[index];
    if (target?.file && target.url) {
      URL.revokeObjectURL(target.url);
    }
    updateItems(items.filter((_, idx) => idx !== index));
  };

  return (
    <div className="flex flex-col gap-2">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-heading">
          {label}
        </label>
      )}
      {helperText && <p className="text-xs text-body">{helperText}</p>}

      {/* Dropzone trigger */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleFiles(e.dataTransfer.files);
        }}
        className="flex flex-col items-center justify-center gap-1.5 rounded-card border-2 border-dashed border-sage-fill bg-sage-tint/30 px-4 py-6 text-center cursor-pointer transition-colors duration-150 hover:bg-sage-tint/60"
      >
        <svg
          className="h-7 w-7 text-primary"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
        </svg>
        <p className="text-sm font-medium text-heading">
          Click to choose photos or drag and drop
        </p>
        <p className="text-xs text-body">
          Up to {maxFiles} images · Max {maxSizeMB} MB each ({items.length}/{maxFiles})
        </p>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {errorMsg && (
        <p className="text-xs text-error" role="alert">
          {errorMsg}
        </p>
      )}

      {/* Preview grid */}
      {items.length > 0 && (
        <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pt-1">
          {items.map((item, idx) => (
            <li
              key={`${item.url}-${idx}`}
              className="group relative aspect-square overflow-hidden rounded-xl border border-surface-alt bg-white"
            >
              <img
                src={item.url}
                alt={item.name || `Uploaded preview ${idx + 1}`}
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => handleRemove(idx)}
                aria-label={`Remove ${item.name || `image ${idx + 1}`}`}
                className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-heading/80 text-white hover:bg-error transition-colors duration-150"
              >
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
