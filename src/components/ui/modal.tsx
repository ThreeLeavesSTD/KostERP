"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { closeTopLayerDialog, triggerHaptic, useSwipeDownSheet } from "@/lib/fluid-motion";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: "sm" | "md" | "lg" | "xl" | "2xl";
  headerAccessory?: React.ReactNode;
  footer?: React.ReactNode;
}

const MAX_WIDTH_PX: Record<NonNullable<ModalProps["maxWidth"]>, string> = {
  sm: "400px",
  md: "490px",
  lg: "560px",
  xl: "650px",
  "2xl": "740px",
};

/**
 * Native Top-Layer Bottom Sheet (<dialog>) modeled after mobile-apps-nobee:
 * - Mobile (<= 767px): Bottom-docked liquid-glass sheet (28px top corners) with grabber pill & 1:1 swipe-down dismiss
 * - Desktop (>= 768px): Centered floating frosted glass modal (28px corners)
 * - Scroll-edge radial depth shadows (.app-sheet-scroll) instead of hard dividers
 * - Safe top-layer backdrop light-dismiss + Escape support + smooth discrete exit transitions
 */
export function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  maxWidth = "lg",
  headerAccessory,
  footer,
}: ModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const grabberZoneRef = useRef<HTMLDivElement>(null);
  const pointerDownOutsideRef = useRef(false);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [mounted, setMounted] = useState(isOpen);

  useEffect(() => {
    if (isOpen) {
      closingRef.current = false;
      setMounted(true);
    }
  }, [isOpen]);

  const requestClose = useCallback(async () => {
    if (closingRef.current) return;
    closingRef.current = true;
    triggerHaptic(5);
    const dialog = dialogRef.current;
    if (dialog && dialog.open) {
      await closeTopLayerDialog(dialog);
    }
    closingRef.current = false;
    onCloseRef.current();
  }, []);

  // Open/close native <dialog> top-layer when isOpen changes
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    // Set closedby="any" progressively for browsers supporting native light-dismiss
    try {
      dialog.setAttribute("closedby", "any");
    } catch {}

    if (isOpen && mounted) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Fallback if already open in edge case
        }
      }
      const previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = previousOverflow;
      };
    }

    if (!isOpen && dialog.open) {
      let cancelled = false;
      void closeTopLayerDialog(dialog).then(() => {
        if (!cancelled) setMounted(false);
      });
      return () => {
        cancelled = true;
      };
    }

    if (!isOpen && !dialog.open) {
      setMounted(false);
    }
  }, [isOpen, mounted]);

  // Attach 1:1 PointerEvents swipe-down dismissal on mobile grabber/header
  useSwipeDownSheet(dialogRef, grabberZoneRef, isOpen && mounted, () => {
    void requestClose();
  });

  if (!mounted && !isOpen) return null;

  const isPointerOutside = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        void requestClose();
      }}
      onClose={() => {
        if (!closingRef.current && isOpen) {
          onCloseRef.current();
        }
      }}
      onPointerDown={(e) => {
        pointerDownOutsideRef.current = e.target === dialogRef.current && isPointerOutside(e);
      }}
      onPointerUp={(e) => {
        if (pointerDownOutsideRef.current && e.target === dialogRef.current && isPointerOutside(e)) {
          pointerDownOutsideRef.current = false;
          void requestClose();
        } else {
          pointerDownOutsideRef.current = false;
        }
      }}
      className={cn("app-sheet-dialog outline-none")}
      style={{ "--sheet-max-w": MAX_WIDTH_PX[maxWidth] } as React.CSSProperties}
    >
      {/* Mobile Swipe-Down Grabber & Sheet Header */}
      <div ref={grabberZoneRef} className="app-sheet-grabber-zone px-4 pb-3 pt-1 sm:px-6 sm:pt-5">
        <div className="app-sheet-grabber" aria-hidden="true" />
        <div className="mt-2.5 flex items-start justify-between gap-3 sm:mt-0">
          <div className="min-w-0 flex-1">
            <h3
              id={titleId}
              className="app-display-title text-lg font-extrabold text-[var(--app-ink-strong)] sm:text-xl"
            >
              {title}
            </h3>
            {description && (
              <p
                id={descriptionId}
                className="mt-1 text-xs font-medium leading-relaxed text-[var(--app-ink-muted)]"
              >
                {description}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {headerAccessory}
            <button
              type="button"
              aria-label={`Tutup ${title}`}
              onClick={() => void requestClose()}
              className="flex h-10 w-10 min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full border border-[var(--app-border)] bg-[var(--app-surface-subtle)] text-[var(--app-ink-muted)] transition-all active:scale-90 hover:text-[var(--app-ink-strong)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Soft Hairline + Scroll-Edge Depth Container */}
      <div className="h-px shrink-0 bg-[var(--app-border-soft)]" />
      <div
        data-has-footer={footer ? "true" : undefined}
        className="app-sheet-scroll px-4 pt-4 sm:px-6 sm:pb-6"
      >
        {children}
      </div>
      {footer && <div className="app-sheet-footer">{footer}</div>}
    </dialog>
  );
}
