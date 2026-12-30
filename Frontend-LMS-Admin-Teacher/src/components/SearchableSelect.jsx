import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import Modal from './Modal';
import SearchInput from './SearchInput';
import useDebouncedValue from '../hooks/useDebouncedValue';

// Modal-backed searchable select that keeps its form value in a hidden native input.
// Formats accessible select label preserving visible text first for WCAG Label in Name compliance.
function formatSelectAriaLabel(ariaLabel, visibleText) {
  if (!ariaLabel) return undefined;
  const label = String(ariaLabel).trim();
  const text = String(visibleText || '').trim();
  if (!text || label.toLowerCase().includes(text.toLowerCase())) return label;
  return `${text} — ${label}`;
}

const SELECT_RENDER_BATCH = 60;

export default function SearchableSelect({
  options = [],
  value = '',
  onChange,
  name,
  id,
  placeholder = 'Ketik untuk mencari...',
  className = '',
  required = false,
  disabled = false,
  title = 'Pilih data',
  clearable = !required,
  'aria-label': ariaLabel,
  ...inputProps
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 150);
  const [renderWindow, setRenderWindow] = useState({ query: '', limit: SELECT_RENDER_BATCH });
  const visibleLimit = renderWindow.query === debouncedQuery ? renderWindow.limit : SELECT_RENDER_BATCH;
  const [internalValue, setInternalValue] = useState(value ?? '');
  const currentValue = onChange ? value : internalValue;
  const selected = useMemo(
    () => options.find((option) => String(option.value) === String(currentValue)),
    [options, currentValue]
  );
  const filteredOptions = useMemo(() => {
    const normalized = debouncedQuery.trim().toLowerCase();
    if (!normalized) return options;
    return options.filter((option) => `${option.label} ${option.value}`.toLowerCase().includes(normalized));
  }, [options, debouncedQuery]);
  const visibleOptions = useMemo(() => filteredOptions.slice(0, visibleLimit), [filteredOptions, visibleLimit]);
  const remainingCount = Math.max(0, filteredOptions.length - visibleOptions.length);

  function loadMoreOptions() {
    setRenderWindow((prev) => ({
      query: debouncedQuery,
      limit: (prev.query === debouncedQuery ? prev.limit : SELECT_RENDER_BATCH) + SELECT_RENDER_BATCH,
    }));
  }

  function handleListScroll(event) {
    if (remainingCount <= 0) return;
    const el = event.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) {
      loadMoreOptions();
    }
  }

  function choose(nextValue) {
    if (!onChange) setInternalValue(nextValue);
    onChange?.({ target: { name, value: nextValue } });
    setIsOpen(false);
    setQuery('');
    setRenderWindow({ query: '', limit: SELECT_RENDER_BATCH });
  }

  return (
    <>
      {name ? <input type="hidden" name={name} value={currentValue ?? ''} required={required} /> : null}
      <button
        {...inputProps}
        id={id}
        type="button"
        data-dls-action-ignore="true"
        disabled={disabled}
        aria-label={formatSelectAriaLabel(ariaLabel, selected?.label || placeholder)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setIsOpen(true);
        }}
        className={`${className} flex items-center justify-between gap-2 text-left`}
      >
        <span className={`min-w-0 truncate ${selected ? 'text-on-surface dark:text-[#ededed]' : 'text-muted'}`}>
          {selected?.label || placeholder}
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden="true" />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <Modal
            isOpen={isOpen}
            onClose={() => {
              setIsOpen(false);
              setQuery('');
            }}
            title={title}
            subtitle={`${options.length} pilihan tersedia`}
            maxWidth="lg"
          >
            <div className="space-y-3">
              <div>
                <SearchInput
                  data-no-persist="true"
                  autoFocus
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onClear={() => setQuery('')}
                  placeholder={`Cari ${title.toLowerCase()}...`}
                  aria-label={`Cari ${title.toLowerCase()}`}
                  className="h-10 w-full rounded-lg border border-outline bg-surface-lowest pl-9 text-sm text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
                />
              </div>

              {clearable && currentValue && (
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  onClick={() => choose('')}
                  className="w-full rounded-lg border border-dashed border-outline px-3 py-2 text-left text-xs font-semibold text-muted transition hover:border-primary hover:text-primary dark:border-[#3f3f3f]"
                >
                  Kosongkan pilihan
                </button>
              )}

              <div
                data-dls-action-ignore-subtree="true"
                onScroll={handleListScroll}
                className="max-h-[min(50vh,22rem)] overflow-y-auto rounded-lg border border-outline/60 dark:border-[#3f3f3f]"
              >
                {visibleOptions.length ? (
                  <>
                    {visibleOptions.map((option) => {
                      const isSelected = String(option.value) === String(currentValue);
                      return (
                        <button
                          type="button"
                          data-dls-action-ignore="true"
                          key={String(option.value)}
                          onClick={() => choose(option.value)}
                          className="flex w-full items-center justify-between gap-3 border-b border-outline/40 px-3 py-2.5 text-left text-sm transition last:border-b-0 hover:bg-primary/5 dark:border-[#2e2e2e] dark:hover:bg-[#242424]"
                        >
                          <span className="min-w-0 truncate text-on-surface dark:text-[#ededed]">{option.label}</span>
                          {isSelected && <Check className="size-4 shrink-0 text-primary" />}
                        </button>
                      );
                    })}
                    {remainingCount > 0 && (
                      <button
                        type="button"
                        data-dls-action-ignore="true"
                        onClick={loadMoreOptions}
                        className="w-full border-t border-outline/40 py-2 text-center text-xs font-semibold text-primary hover:bg-primary/5 transition cursor-pointer dark:border-[#2e2e2e]"
                      >
                        Tampilkan {Math.min(SELECT_RENDER_BATCH, remainingCount)} lagi ({remainingCount} tersisa)
                      </button>
                    )}
                  </>
                ) : (
                  <p className="px-4 py-8 text-center text-sm text-muted">Data tidak ditemukan.</p>
                )}
              </div>
            </div>
          </Modal>,
          document.body
        )}
    </>
  );
}

SearchableSelect.propTypes = {
  options: PropTypes.array,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onChange: PropTypes.func,
  name: PropTypes.string,
  id: PropTypes.string,
  placeholder: PropTypes.string,
  className: PropTypes.string,
  required: PropTypes.bool,
  disabled: PropTypes.bool,
  title: PropTypes.string,
  clearable: PropTypes.bool,
  'aria-label': PropTypes.string,
};
