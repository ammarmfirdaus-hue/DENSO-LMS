import PropTypes from 'prop-types';
import { Search, X } from 'lucide-react';

// Reusable search input with inline clear button and Escape-to-clear behavior.
export default function SearchInput({
  value = '',
  onChange,
  onClear,
  onKeyDown,
  placeholder = 'Cari...',
  className = '',
  wrapperClassName = '',
  iconClassName = 'left-3 size-4 text-muted',
  clearLabel = 'Reset pencarian',
  clearClassName = 'right-2',
  inputRef,
  disabled = false,
  ...rest
}) {
  const handleClear = () => {
    if (disabled) return;
    if (onClear) {
      onClear();
    } else {
      onChange?.({ target: { value: '' }, currentTarget: { value: '' } });
    }
  };

  return (
    <div className={`relative ${wrapperClassName}`}>
      <Search
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 ${iconClassName}`}
        aria-hidden="true"
      />
      <input
        ref={inputRef}
        type="search"
        value={value}
        disabled={disabled}
        onChange={onChange}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && value) {
            event.preventDefault();
            handleClear();
            return;
          }
          onKeyDown?.(event);
        }}
        placeholder={placeholder}
        className={`${className} pr-10 sm:pr-8`}
        {...rest}
      />
      {Boolean(value) && !disabled && (
        <button
          type="button"
          data-dls-action-ignore="true"
          data-dls-spin-ignore="true"
          onClick={handleClear}
          aria-label={clearLabel}
          title={clearLabel}
          className={`absolute right-1 sm:${clearClassName} top-1/2 grid size-9 sm:size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-lg sm:rounded-md text-muted transition hover:bg-surface-low hover:text-primary dark:hover:bg-[#242424]`}
        >
          <X className="size-4 sm:size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

SearchInput.propTypes = {
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onChange: PropTypes.func,
  onClear: PropTypes.func,
  onKeyDown: PropTypes.func,
  placeholder: PropTypes.string,
  className: PropTypes.string,
  wrapperClassName: PropTypes.string,
  iconClassName: PropTypes.string,
  clearLabel: PropTypes.string,
  clearClassName: PropTypes.string,
  inputRef: PropTypes.any,
  disabled: PropTypes.bool,
};

