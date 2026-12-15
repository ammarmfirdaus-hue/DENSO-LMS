import { useEffect, useState } from 'react';
import { API_BASE } from '../api/client';
import ProgressiveImage from './ProgressiveImage';

export function resolveAvatarUrl(avatarPath) {
  const value = String(avatarPath || '').trim();
  if (!value) return '';
  if (/^https?:\/\//i.test(value) || value.startsWith('/uploads/')) return value;
  const base = String(API_BASE || '').replace(/\/+$/, '');
  return `${base}${value.startsWith('/') ? value : `/${value}`}`;
}

/**
 * Komponen Avatar Pengguna (menampilkan foto profil WebP jika ada, atau fallback inisial berwarna).
 */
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
      <span className={`${sizeClass} shrink-0 overflow-hidden ${roundedClass} border border-outline/40 dark:border-slate-700`}>
        <ProgressiveImage
          src={src}
          alt={name || 'Foto profil'}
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

