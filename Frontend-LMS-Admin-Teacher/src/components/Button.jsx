import React, { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Loader2 } from 'lucide-react';

function extractButtonText(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractButtonText).join(' ');
  if (React.isValidElement(node)) return extractButtonText(node.props?.children);
  return '';
}

// Infers calm/destructive styling for generic labels when no explicit semantic variant is passed.
function resolveSemanticVariant(variant, labelText) {
  const explicitSemantic = new Set(['info', 'indigo', 'warning', 'danger', 'success', 'teal', 'purple', 'neutral']);
  if (explicitSemantic.has(variant)) return variant;

  const label = String(labelText || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!label) return variant;

  // Keep cancel/close/back/filter controls calm neutral
  if (/^(batal|tutup|kembali|cancel|close|reset filter|muat ulang|refresh|cetak)\b/i.test(label)) {
    return variant === 'primary' ? 'secondary' : variant;
  }

  // Only keep explicit destructive actions red; leave outline/secondary/ghost buttons calm & flat
  if (
    (variant === 'outline' || variant === 'secondary' || variant === 'ghost') &&
    /\b(hapus|delete|remove)\b/i.test(label)
  ) {
    return 'danger';
  }

  return variant;
}

// Shared button with semantic variant normalization and click-lock / async double-submit guard.
export default function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  iconRight,
  disabled,
  onClick,
  className = '',
  children,
  ...props
}) {
  const effectiveVariant = resolveSemanticVariant(
    variant,
    `${extractButtonText(children)} ${props['aria-label'] || ''} ${props.title || ''}`
  );
  const [pending, setPending] = useState(false);
  const lockRef = useRef(false);
  const timeoutRef = useRef(null);
  const effectiveLoading = loading || pending;

  useEffect(
    () => () => {
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    },
    []
  );

  // Locks async clicks until settled (30s failsafe) and throttles sync clicks for 300ms to prevent double submits.
  function handleClick(event) {
    if (lockRef.current || disabled || loading) {
      event.preventDefault();
      return;
    }
    lockRef.current = true;
    let result;
    try {
      result = onClick?.(event);
    } catch (error) {
      timeoutRef.current = window.setTimeout(() => {
        timeoutRef.current = null;
        lockRef.current = false;
      }, 300);
      throw error;
    }
    const isAsync = result && typeof result.then === 'function';
    const release = () => {
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
      setPending(false);
      lockRef.current = false;
    };
    if (isAsync) {
      setPending(true);
      // Network/API code has its own timeout; this is a final UI failsafe.
      timeoutRef.current = window.setTimeout(release, 30000);
      Promise.resolve(result).then(release, release);
    } else {
      timeoutRef.current = window.setTimeout(release, 300);
    }
  }

  const variants = {
    primary: 'bg-[#d71920] text-white hover:bg-[#b9141b] border border-[#d71920]',
    secondary:
      'border border-[#e2dfda] bg-white text-[#25292e] hover:bg-[#f3f1ee] dark:bg-[#242424] dark:text-[#ededed] dark:border-[#3f3f3f] dark:hover:bg-[#2e2e2e]',
    outline:
      'border border-[#e2dfda] bg-white text-[#25292e] font-semibold hover:bg-[#f3f1ee] dark:bg-[#1a1a1a] dark:text-[#ededed] dark:border-[#3f3f3f] dark:hover:bg-[#242424]',
    ghost:
      'border border-transparent bg-transparent text-[#475569] hover:bg-[#f3f1ee] hover:text-[#25292e] dark:text-[#b8b8b8] dark:hover:bg-[#242424] dark:hover:text-[#ededed]',
    info: 'border border-[#cfd8e3] bg-[#e8eef5] text-[#173e67] hover:bg-[#dce5f0] dark:bg-[#2c5282]/20 dark:text-[#93c5fd] dark:border-[#2c5282]/40 dark:hover:bg-[#2c5282]/30',
    indigo:
      'border border-[#e2dfda] bg-[#f8f7f5] text-[#25292e] hover:bg-[#eceae6] dark:bg-[#242424] dark:text-[#ededed] dark:border-[#3f3f3f] dark:hover:bg-[#2e2e2e]',
    warning:
      'border border-[#fde68a] bg-[#fef3c7] text-[#92400e] hover:bg-[#fde68a]/70 dark:bg-[#b45309]/20 dark:text-[#fbbf24] dark:border-[#b45309]/40 dark:hover:bg-[#b45309]/30',
    danger:
      'border border-[#fecdd3] bg-[#fff1f2] text-[#b9141b] hover:bg-[#d71920] hover:text-white disabled:opacity-65 dark:bg-[#d71920]/15 dark:text-[#fca5a5] dark:border-[#d71920]/45 dark:hover:bg-[#d71920] dark:hover:text-white',
    success:
      'border border-[#bbf7d0] bg-[#dcfce7] text-[#15803d] hover:bg-[#bbf7d0]/70 dark:bg-[#15803d]/20 dark:text-[#4ade80] dark:border-[#15803d]/40 dark:hover:bg-[#15803d]/30',
    teal: 'border border-[#e2dfda] bg-white text-[#25292e] hover:bg-[#f3f1ee] dark:bg-[#242424] dark:text-[#ededed] dark:border-[#3f3f3f] dark:hover:bg-[#2e2e2e]',
    purple:
      'border border-[#e2dfda] bg-white text-[#25292e] hover:bg-[#f3f1ee] dark:bg-[#242424] dark:text-[#ededed] dark:border-[#3f3f3f] dark:hover:bg-[#2e2e2e]',
    neutral:
      'border border-[#e2dfda] bg-[#f3f1ee] text-[#25292e] hover:bg-[#e5e2dc] dark:bg-[#242424] dark:text-[#ededed] dark:border-[#3f3f3f] dark:hover:bg-[#2e2e2e]',
  };

  const sizes = {
    xs: 'min-h-9 sm:min-h-0 h-9 sm:h-7 px-3 sm:px-2.5 text-xs gap-1.5 rounded-lg sm:rounded-md',
    sm: 'min-h-10 sm:min-h-0 h-10 sm:h-8 px-3.5 sm:px-3 text-xs gap-1.5 rounded-lg',
    md: 'h-10 px-4 text-sm gap-2 rounded-lg',
    lg: 'h-11 px-5 text-sm gap-2 rounded-lg',
  };

  return (
    <button
      type={props.type || 'button'}
      disabled={disabled || effectiveLoading}
      aria-busy={effectiveLoading || undefined}
      className={`dls-btn relative inline-flex min-w-0 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap font-medium leading-none transition-colors active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${
        variants[effectiveVariant] || variants.primary
      } ${sizes[size] || sizes.md} ${className}`}
      {...props}
      onClick={handleClick}
    >
      <span
        className={`dls-btn-content inline-flex min-w-0 items-center justify-center [gap:inherit] ${effectiveLoading ? 'opacity-0 invisible' : ''}`}
      >
        {icon &&
          (typeof icon === 'string' ? (
            <span className="material-symbol text-[18px] leading-none">{icon}</span>
          ) : (
            <span className="inline-flex shrink-0 items-center">{icon}</span>
          ))}

        {children && <span>{children}</span>}

        {iconRight &&
          (typeof iconRight === 'string' ? (
            <span className="material-symbol text-[18px] leading-none">{iconRight}</span>
          ) : (
            <span className="inline-flex shrink-0 items-center">{iconRight}</span>
          ))}
      </span>
      {effectiveLoading && (
        <span className="dls-btn-spinner-wrap" aria-hidden="true">
          <Loader2 className="size-4 animate-spin" />
        </span>
      )}
    </button>
  );
}

Button.propTypes = {
  variant: PropTypes.string,
  size: PropTypes.string,
  loading: PropTypes.bool,
  icon: PropTypes.node,
  iconRight: PropTypes.node,
  disabled: PropTypes.bool,
  onClick: PropTypes.func,
  className: PropTypes.string,
  children: PropTypes.node,
  type: PropTypes.string,
  'aria-label': PropTypes.string,
  title: PropTypes.string,
};
