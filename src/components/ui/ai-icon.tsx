"use client";

import React from "react";

interface AiIconProps {
  size?: number;
  className?: string;
}

/**
 * BeeKost AI Sparkle Icon (Warm Honey-Gold Gradient)
 */
export function AiIcon({ size = 22, className = "" }: AiIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`ai-icon-svg shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="aiGlowGrad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFE5A3" />
          <stop offset="0.5" stopColor="#FFAD18" />
          <stop offset="1" stopColor="#F98419" />
        </linearGradient>
      </defs>
      <path
        d="M12 2C12 7.2 7.2 12 2 12C7.2 12 12 16.8 12 22C12 16.8 16.8 12 22 12C16.8 12 12 7.2 12 2Z"
        fill="url(#aiGlowGrad)"
      />
      <path
        d="M19 2C19 3.8 17.8 5 16 5C17.8 5 19 6.2 19 8C19 6.2 20.2 5 22 5C20.2 5 19 3.8 19 2Z"
        fill="#FFFDF8"
        opacity="0.95"
      />
      <circle cx="5.5" cy="18.5" r="1.5" fill="#FFAD18" opacity="0.9" />
    </svg>
  );
}
