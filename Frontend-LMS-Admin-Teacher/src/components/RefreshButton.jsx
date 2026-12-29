import React, { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { RefreshCw } from 'lucide-react';
import Button from './Button';

// Reusable refresh button matching the portal's "Muat Ulang" action style with spin feedback.
export default function RefreshButton({
  onClick,
  loading = false,
  disabled = false,
  label = 'Muat Ulang',
  size = 'sm',
  variant = 'outline',
  className = '',
  title = 'Muat ulang data halaman ini'
}) {
  const [pending, setPending] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  function handleClick(event) {
    const result = onClick?.(event);
    if (result && typeof result.then === 'function') {
      setPending(true);
      return Promise.resolve(result).finally(() => {
        if (mountedRef.current) setPending(false);
      });
    }
    return result;
  }

  const isSpinning = Boolean(loading || pending);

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
  className: PropTypes.string,
  title: PropTypes.string,
};

