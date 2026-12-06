"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { triggerHaptic } from "@/lib/fluid-motion";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  badge?: string | number;
  icon?: React.ReactNode;
  disabled?: boolean;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  shape?: "pill" | "rounded";
  tone?: "accent" | "surface";
  className?: string;
  fullWidth?: boolean;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  shape = "pill",
  tone = "accent",
  className,
  fullWidth = false,
}: SegmentedControlProps<T>) {
  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );

  const handleSelect = (opt: SegmentedOption<T>) => {
    if (opt.disabled || opt.value === value) return;
    triggerHaptic(5);
    onChange(opt.value);
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-shape={shape}
      data-tone={tone}
      className={cn(
        "app-mode-switch",
        fullWidth ? "w-full" : "w-full sm:w-auto",
        className
      )}
      style={
        {
          "--switch-count": options.length,
          "--switch-idx": activeIndex,
        } as React.CSSProperties
      }
    >
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            data-compact-target="true"
            aria-selected={isActive}
            disabled={opt.disabled}
            onClick={() => handleSelect(opt)}
            className="app-mode-switch-item disabled:opacity-40"
          >
            {opt.icon && <span className="shrink-0">{opt.icon}</span>}
            <span className="truncate">{opt.label}</span>
            {opt.badge !== undefined && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums leading-none",
                  isActive
                    ? tone === "accent"
                      ? "bg-[#382317]/15 text-[#382317]"
                      : "bg-[#FFAD18] text-[#382317]"
                    : "bg-black/5 text-current dark:bg-white/10"
                )}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
