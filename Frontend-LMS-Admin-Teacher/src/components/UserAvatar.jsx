import { useState } from 'react';
import PropTypes from 'prop-types';
import { API_BASE } from '../api/client';
import ProgressiveImage from './ProgressiveImage';

// Resolves avatar paths against API_BASE while mapping /uploads/ assets to the Student app origin.
export function resolveAvatarUrl(avatarPath) {
  const value = String(avatarPath || '').trim();
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith('/uploads/')) {
    let studentOrigin = String(import.meta.env?.VITE_STUDENT_APP_URL || 'http://127.0.0.1:8082');
    while (studentOrigin.endsWith('/')) studentOrigin = studentOrigin.slice(0, -1);
    return `${studentOrigin}${value}`;
  }
  let base = String(API_BASE || '');
  while (base.endsWith('/')) base = base.slice(0, -1);
  const pathPart = value.startsWith('/') ? value : `/${value}`;
  return `${base}${pathPart}`;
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
  const [failedSrc, setFailedSrc] = useState(null);
  const rawUrl = resolveAvatarUrl(avatarPath);
  const src = failedSrc === rawUrl ? '' : rawUrl;
  const initial = String(name || 'U').trim().charAt(0).toUpperCase() || 'U';

  if (src) {
    return (
      <span className={`${sizeClass} shrink-0 overflow-hidden ${roundedClass} border border-outline/40 dark:border-[#3f3f3f]`}>
        <ProgressiveImage
          src={src}
          alt={name || 'Foto profil'}
          width={64}
          height={64}
          onError={() => setFailedSrc(rawUrl)}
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

UserAvatar.propTypes = {
  name: PropTypes.string,
  avatarPath: PropTypes.string,
  sizeClass: PropTypes.string,
  roundedClass: PropTypes.string,
  textClass: PropTypes.string,
  fallbackClass: PropTypes.string,
};

