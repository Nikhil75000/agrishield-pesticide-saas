import React, { useState } from 'react';

export function OwnerAvatar({ name, picture, size = 'md', className = '' }) {
  const [imgError, setImgError] = useState(false);
  const sizeClass =
    size === 'sm' ? 'h-7 w-7 text-[11px]' : size === 'lg' ? 'h-12 w-12 text-base' : 'h-9 w-9 text-xs';

  const initials = String(name || 'SO')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  if (picture && !imgError) {
    return (
      <img
        src={picture}
        alt={name || 'Shop Owner'}
        onError={() => setImgError(true)}
        className={`${sizeClass} shrink-0 rounded-xl object-cover ring-1 ring-emerald-200 shadow-sm ${className}`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 font-bold text-white shadow-sm ${className}`}
    >
      {initials || 'AS'}
    </div>
  );
}

export default function OwnerLogo({ ownerName, ownerPicture, shopName, tier, size = 'md' }) {
  const displayName = ownerName || shopName || 'AgriShield SaaS';
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <OwnerAvatar name={displayName} picture={ownerPicture} size={size} />
      <div className="min-w-0">
        <div className="truncate text-sm font-bold tracking-tight text-slate-900">{displayName}</div>
        <div className="truncate text-[11px] font-medium text-emerald-700">
          {tier ? `${tier.charAt(0).toUpperCase() + tier.slice(1)} Edition` : shopName || 'Shop Owner'}
        </div>
      </div>
    </div>
  );
}
