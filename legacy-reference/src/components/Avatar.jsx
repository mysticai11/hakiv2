import React from 'react';

export default function Avatar({ profile, size = 40, className = '' }) {
  const rawName = (profile?.name || '').trim();
  const displayName = rawName && rawName !== 'Athlete' ? rawName : '';
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0].toUpperCase())
    .join('') || 'H';

  const photoUrl = profile?.avatarDataUrl;
  const hasPhoto = typeof photoUrl === 'string' && photoUrl.startsWith('data:image');

  return (
    <div
      className={`rounded-md overflow-hidden shrink-0 flex items-center justify-center border border-line-strong bg-surface-2 select-none ${className}`}
      style={{ width: size, height: size, boxShadow: 'var(--surface-highlight)' }}
      aria-label={displayName ? `${displayName} avatar` : 'Profile avatar'}
    >
      {hasPhoto ? (
        <img
          src={photoUrl}
          alt={displayName || 'Profile'}
          className="w-full h-full object-cover"
        />
      ) : (
        <span
          className="font-heading font-medium text-[var(--text-primary)] tracking-tight leading-none"
          style={{ fontSize: Math.max(13, Math.round(size * 0.38)) }}
        >
          {initials}
        </span>
      )}
    </div>
  );
}
