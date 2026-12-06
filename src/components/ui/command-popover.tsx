"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { ChevronRight, MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { triggerHaptic } from "@/lib/fluid-motion";

export interface CommandPopoverItem {
  id: string;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  onSelect: () => void;
  tone?: "default" | "accent" | "danger";
  dividerBefore?: boolean;
  disabled?: boolean;
}

interface CommandPopoverProps {
  items: CommandPopoverItem[];
  triggerLabel?: string;
  triggerClassName?: string;
  align?: "left" | "right";
}

/**
 * Anchored Frosted Overflow Command Menu ("•••") modeled after mobile-apps-nobee.
 * 18px rounded liquid-glass popover, 48px rows with 34x34px icon chips, arrow-key navigation & Escape dismiss.
 */
export function CommandPopover({
  items,
  triggerLabel = "Menu aksi lainnya",
  triggerClassName,
  align = "right",
}: CommandPopoverProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        return;
      }
      const enabledBtns = itemRefs.current.filter((b): b is HTMLButtonElement => Boolean(b && !b.disabled));
      if (!enabledBtns.length) return;
      const currentIdx = enabledBtns.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "ArrowDown") {
        e.preventDefault();
        enabledBtns[(currentIdx + 1) % enabledBtns.length]?.focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        enabledBtns[(currentIdx - 1 + enabledBtns.length) % enabledBtns.length]?.focus();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (items.length === 0) return null;

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        type="button"
        aria-label={triggerLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => {
          triggerHaptic(5);
          setOpen((prev) => !prev);
        }}
        className={cn(
          "inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)] shadow-xs transition-all active:scale-95",
          open && "border-[#FFAD18] bg-[var(--app-accent-soft)]",
          triggerClassName
        )}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          data-align={align}
          className={cn(
            "app-command-popover absolute top-full z-50 mt-2 animate-in fade-in zoom-in-95 duration-150",
            align === "right" ? "right-0 origin-top-right" : "left-0 origin-top-left"
          )}
        >
          {items.map((item, idx) => (
            <React.Fragment key={item.id}>
              {item.dividerBefore && (
                <hr className="my-1.5 border-0 border-t border-[var(--app-border-soft)]" />
              )}
              <button
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  triggerHaptic(6);
                  setOpen(false);
                  item.onSelect();
                }}
                className="app-command-item disabled:opacity-40"
              >
                <span
                  className={cn(
                    "flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px]",
                    item.tone === "danger"
                      ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                      : item.tone === "accent"
                      ? "bg-gradient-to-b from-[#FFDA91] to-[#FFAD18] text-[#382317]"
                      : "bg-[var(--app-surface-subtle)] text-[var(--app-ink-strong)]"
                  )}
                >
                  {item.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "block truncate text-xs font-extrabold leading-tight",
                      item.tone === "danger"
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-[var(--app-ink-strong)]"
                    )}
                  >
                    {item.title}
                  </span>
                  {item.subtitle && (
                    <span className="mt-0.5 block truncate text-[11px] font-medium text-[var(--app-ink-muted)]">
                      {item.subtitle}
                    </span>
                  )}
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--app-ink-subtle)]" />
              </button>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
}
