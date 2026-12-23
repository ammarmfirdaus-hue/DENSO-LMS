import { useEffect, useState } from 'react';
import { API_BASE } from '../api/client';
import ProgressiveImage from './ProgressiveImage';

// Resolves avatar paths against API_BASE while leaving absolute and /uploads/ URLs intact.
export function resolveAvatarUrl(avatarPath) {
  const value = String(avatarPath || '').trim();
  if (!value) return '';
  if (/^https?:\/\//i.test(value) || value.startsWith('/uploads/')) return value;
  let base = String(API_BASE || '');
  while (base.endsWith('/')) base = base.slice(0, -1);
  return `${base}${value.startsWith('/') ? value : `/${value}`}`;
}

// Renders a user avatar image with graceful fallback to a single uppercase initial.
export default function UserAvatar({
  name = '',
  avatarPath = null,
  sizeClass = 'size-10',
  roundedClass = 'rounded-xl',
  textClass = 'text-sm font-bold',
  fallbackClass = 'bg-primary/10 text-primary dark:bg-red-950/50 dark:text-red-200'
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [avatarPath]);

  const src = !failed ? resolveAvatarUrl(avatarPath) : '';
  const initial = String(name || 'U').trim().charAt(0).toUpperCase() || 'U';

  if (src) {
    return (
      <span className={`${sizeClass} shrink-0 overflow-hidden ${roundedClass} border border-outline/40 dark:border-[#3f3f3f]`}>
        <ProgressiveImage
          src={src}
          alt={name || 'Foto profil'}
          width={64}
          height={64}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }

  return (
    <div
      className={`grid ${sizeClass} shrink-0 place-items-center ${roundedClass} ${textClass} ${fallbackClass}`}
    >
      {initial}
    </div>
  );
}

