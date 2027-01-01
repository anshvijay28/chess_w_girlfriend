"use client";

import { memo } from "react";

type Props = {
  symbol: "S" | "M";
  className?: string;
};

/**
 * Geometric Sun and Moon glyphs designed for instant recognition in both Light
 * and Dark themes and full colorblind safety (distinct radial vs crescent
 * silhouettes paired with amber vs blue tokens).
 */
export const TangoGlyph = memo(function TangoGlyph({
  symbol,
  className = "h-7 w-7 sm:h-8 sm:w-8",
}: Props) {
  if (symbol === "S") {
    return (
      <svg
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <circle
          cx="16"
          cy="16"
          r="7.25"
          fill="var(--tango-sun)"
          stroke="var(--tango-sun-stroke)"
          strokeWidth="1.5"
        />
        <g
          stroke="var(--tango-sun)"
          strokeWidth="2.4"
          strokeLinecap="round"
        >
          <line x1="16" y1="3.2" x2="16" y2="6.2" />
          <line x1="16" y1="25.8" x2="16" y2="28.8" />
          <line x1="3.2" y1="16" x2="6.2" y2="16" />
          <line x1="25.8" y1="16" x2="28.8" y2="16" />
          <line x1="6.95" y1="6.95" x2="9.07" y2="9.07" />
          <line x1="22.93" y1="22.93" x2="25.05" y2="25.05" />
          <line x1="25.05" y1="6.95" x2="22.93" y2="9.07" />
          <line x1="9.07" y1="22.93" x2="6.95" y2="25.05" />
        </g>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M21.4 22.8A10.1 10.1 0 0 1 11.2 12.6c0-2.67 1.04-5.1 2.74-6.91A10.35 10.35 0 1 0 26.31 20.06a10.04 10.04 0 0 1-4.91 2.74Z"
        fill="var(--tango-moon)"
        stroke="var(--tango-moon-stroke)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
});
