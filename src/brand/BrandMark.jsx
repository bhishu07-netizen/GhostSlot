import React from "react";

// ─────────────────────────────────────────────────────────────────────────────
// GhostSlot mark: a small monochrome ghost drawn inline (no image request).
// The app icon / favicons / manifest icons stay the PNGs in public/brand/.
// ─────────────────────────────────────────────────────────────────────────────
export const LOGO_SRC = "/brand/logo-192.png";

export function GhostMark({ size = 24, title }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <path fill="currentColor" d="M12 2.6c-4.2 0-7.3 3.1-7.3 7.3v10.6c0 .5.6.8 1 .5l1.9-1.4 2 1.5c.3.2.6.2.9 0l1.5-1.2 1.5 1.2c.3.2.6.2.9 0l2-1.5 1.9 1.4c.4.3 1 0 1-.5V9.9c0-4.2-3.1-7.3-7.3-7.3Z" />
      <ellipse cx="9.4" cy="10.2" rx="1.25" ry="1.6" fill="#07090D" />
      <ellipse cx="14.6" cy="10.2" rx="1.25" ry="1.6" fill="#07090D" />
    </svg>
  );
}

// Kept for older imports: the mark on its own.
export function BrandMark({ size = 28 }) {
  return <GhostMark size={size} />;
}

export function Wordmark({ size = 18 }) {
  return <span style={{ font: `600 ${size}px/1 var(--display)`, letterSpacing: "-0.035em", color: "var(--ink)" }}>GhostSlot</span>;
}
