import React from 'react';

/**
 * Canonical 5-bar HAKI architectural barbell-H monogram.
 * Pure flat geometric vectors (zero gradients, zero raw hex).
 */
export default function HakiLogo({
  size = 40,
  animated = false,
  className = '',
  ariaLabel,
}) {
  const isLabeled = Boolean(ariaLabel);
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      role={isLabeled ? 'img' : undefined}
      aria-label={ariaLabel}
      aria-hidden={isLabeled ? undefined : 'true'}
      className={`shrink-0 ${className}`.trim()}
    >
      <rect
        x="5"
        y="19"
        width="5"
        height="26"
        rx="2"
        fill="var(--text-secondary)"
        className={animated ? 'haki-logo-plate-l' : undefined}
      />
      <rect
        x="13"
        y="10"
        width="10"
        height="44"
        rx="2.5"
        fill="var(--text-primary)"
        className={animated ? 'haki-logo-pillar-l' : undefined}
      />
      <rect
        x="25"
        y="28"
        width="14"
        height="8"
        rx="2"
        fill="var(--ember)"
        className={animated ? 'haki-logo-bar' : undefined}
      />
      <rect
        x="41"
        y="10"
        width="10"
        height="44"
        rx="2.5"
        fill="var(--text-primary)"
        className={animated ? 'haki-logo-pillar-r' : undefined}
      />
      <rect
        x="54"
        y="19"
        width="5"
        height="26"
        rx="2"
        fill="var(--text-secondary)"
        className={animated ? 'haki-logo-plate-r' : undefined}
      />
    </svg>
  );
}
