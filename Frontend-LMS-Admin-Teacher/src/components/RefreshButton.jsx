import React, { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Loader2, RefreshCw } from 'lucide-react';
import Button from './Button';
import { topProgress } from '../utils/topProgress';

// Reusable refresh button matching the portal's "Muat Ulang" action style with spin feedback.
export default function RefreshButton({
  onClick,
  loading = false,
  disabled = false,
  label = 'Muat Ulang',
  size = 'sm',
  variant = 'outline',
  responsiveIconOnly = false,
  className = '',
  title = 'Muat ulang data halaman ini',
}) {
  const [pending, setPending] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  function handleClick(event) {
    const result = onClick?.(event);
    if (result && typeof result.then === 'function') {
      setPending(true);
      const token = topProgress.start({ immediate: true });
      return Promise.resolve(result).finally(() => {
        topProgress.done(token);
        if (mountedRef.current) setPending(false);
      });
    }
    topProgress.beginTransition(140, { immediate: true });
    return result;
  }

  const isSpinning = Boolean(loading || pending);

  // Render directly for responsiveIconOnly so no hidden wrapper <span> introduces an off-center flex gap on mobile.
  if (responsiveIconOnly) {
    return (
      <button
        type="button"
        disabled={disabled || isSpinning}
        aria-busy={isSpinning || undefined}
        onClick={handleClick}
        title={title}
        aria-label={label}
        data-dls-action-ignore="true"
        className={`inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#e2dfda] bg-white p-0 text-[#25292e] shadow-xs transition-colors hover:bg-[#f3f1ee] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 sm:h-8 sm:w-auto sm:gap-1.5 sm:rounded-lg sm:px-3 sm:text-xs sm:font-semibold sm:shadow-none dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed] dark:hover:bg-[#242424] ${className}`.trim()}
      >
        {isSpinning ? (
          <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
        ) : (
          <RefreshCw className="size-4 shrink-0" aria-hidden="true" />
        )}
        <span className="hidden whitespace-nowrap sm:inline">{label}</span>
      </button>
    );
  }

  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      loading={isSpinning}
      disabled={disabled || isSpinning}
      onClick={handleClick}
      title={title}
      aria-label={label}
      className={className}
      icon={<RefreshCw className={`size-4 ${isSpinning ? 'animate-spin' : ''}`} aria-hidden="true" />}
    >
      {label}
    </Button>
  );
}

RefreshButton.propTypes = {
  onClick: PropTypes.func,
  loading: PropTypes.bool,
  disabled: PropTypes.bool,
  label: PropTypes.string,
  size: PropTypes.string,
  variant: PropTypes.string,
  responsiveIconOnly: PropTypes.bool,
  className: PropTypes.string,
  title: PropTypes.string,
};
