"use client";

import { useEffect, type RefObject } from "react";

/**
 * Soft progressive resistance past boundary (e.g., pulling a bottom sheet upward or over-swiping a row).
 * Formula distilled from Apple WWDC Fluid Interfaces / mobile-apps-nobee.
 */
export function rubberband(overshoot: number, dimension = 300, constant = 0.55): number {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

/**
 * Exponential-decay momentum projection (px/s -> resting travel distance in px).
 */
export function projectMomentum(velocityPxPerSec: number, decelerationRate = 0.992): number {
  return ((velocityPxPerSec / 1000) * decelerationRate) / (1 - decelerationRate);
}

/**
 * Subtle synchronized haptic feedback on meaningful user commits only.
 * - 5-6ms: tab select, mode switch, row expand, sheet close
 * - 8-12ms: delete confirm armed, swipe threshold crossed, primary orb commit
 * - [8, 18, 10]: save completed, refresh completed
 */
export function triggerHaptic(pattern: number | number[] = 6): void {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(pattern);
    } catch {
      /* ignore unsupported devices or blocked vibration */
    }
  }
}

let cachedDisplaySupport: boolean | undefined;

/**
 * Feature-detect reliable discrete display exit transitions (handles browsers lacking allow-discrete exit).
 */
export function canTransitionDisplay(): boolean {
  if (cachedDisplaySupport !== undefined) return cachedDisplaySupport;
  if (
    typeof window === "undefined" ||
    !window.CSS?.supports?.("transition-behavior", "allow-discrete") ||
    !document.body
  ) {
    return false;
  }
  const probe = document.createElement("div");
  probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
  document.body.appendChild(probe);
  const before = getComputedStyle(probe).display;
  probe.style.display = "none";
  cachedDisplaySupport = before === "block" && getComputedStyle(probe).display === "block";
  probe.remove();
  return cachedDisplaySupport;
}

/**
 * Gracefully close a native <dialog> top-layer sheet while letting CSS exit transitions finish.
 */
export async function closeTopLayerDialog(dialog: HTMLDialogElement | null): Promise<void> {
  if (!dialog || !dialog.open) return;
  const nativeTopLayerExit =
    typeof window !== "undefined" &&
    Boolean(window.CSS?.supports?.("overlay", "auto")) &&
    canTransitionDisplay();

  if (!nativeTopLayerExit) {
    dialog.setAttribute("data-closing", "");
    const animations =
      typeof dialog.getAnimations === "function" ? dialog.getAnimations({ subtree: true }) : [];
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise<void>((resolve) => window.setTimeout(resolve, 360)),
      ]);
    }
    if (!dialog.hasAttribute("data-closing")) return;
    dialog.removeAttribute("data-closing");
  }
  if (dialog.open) dialog.close();
}

/**
 * Attach 1:1 PointerEvents swipe-down dismissal to a mobile bottom sheet (<= 767px).
 * Supports 8px lock threshold, upward rubberband, velocity projection (> 110px dismisses), and spring-back.
 */
export function useSwipeDownSheet(
  sheetRef: RefObject<HTMLElement | null>,
  handleRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  onRequestClose: () => void
) {
  useEffect(() => {
    const handle = handleRef.current;
    const sheet = sheetRef.current;
    if (!enabled || !handle || !sheet) return;

    let pointerId: number | null = null;
    let startY = 0;
    let dragging = false;
    let samples: { y: number; t: number }[] = [];

    const onPointerDown = (e: PointerEvent) => {
      if (typeof window === "undefined" || window.innerWidth > 767) return;
      if (e.button !== 0 && e.pointerType === "mouse") return;
      // Do not hijack clicks on interactive buttons inside the header
      const target = e.target as HTMLElement | null;
      if (target?.closest("button, a, input, select, textarea")) return;

      pointerId = e.pointerId;
      startY = e.clientY;
      dragging = false;
      samples = [{ y: e.clientY, t: performance.now() }];
      try {
        handle.setPointerCapture(e.pointerId);
      } catch {}
    };

    const onPointerMove = (e: PointerEvent) => {
      if (pointerId !== e.pointerId) return;
      const rawDelta = e.clientY - startY;

      if (!dragging) {
        if (Math.abs(rawDelta) < 8) return;
        dragging = true;
        sheet.style.transition = "none";
      }

      const now = performance.now();
      samples.push({ y: e.clientY, t: now });
      if (samples.length > 5) samples.shift();

      const offset = rawDelta < 0 ? rubberband(rawDelta, 240, 0.35) : rawDelta;
      sheet.style.transform = `translate3d(0, ${offset}px, 0)`;
    };

    const finishDrag = (e: PointerEvent, cancelled = false) => {
      if (pointerId !== e.pointerId) return;
      pointerId = null;
      try {
        if (handle.hasPointerCapture(e.pointerId)) {
          handle.releasePointerCapture(e.pointerId);
        }
      } catch {}

      if (!dragging) return;
      dragging = false;

      const rawDelta = e.clientY - startY;
      let velocity = 0;
      if (samples.length >= 2) {
        const first = samples[0];
        const last = samples[samples.length - 1];
        const dt = (last.t - first.t) / 1000;
        if (dt > 0.004) velocity = (last.y - first.y) / dt;
      }

      const projected = rawDelta + projectMomentum(Math.max(0, velocity));

      if (!cancelled && rawDelta > 20 && projected > 110) {
        triggerHaptic(6);
        sheet.style.transition = "transform 240ms cubic-bezier(0.23, 1, 0.32, 1), opacity 220ms ease-out";
        sheet.style.transform = "translate3d(0, 100%, 0)";
        sheet.style.opacity = "0";
        window.setTimeout(() => {
          sheet.style.transition = "";
          sheet.style.transform = "";
          sheet.style.opacity = "";
          onRequestClose();
        }, 210);
      } else {
        sheet.style.transition = "transform 340ms var(--app-spring-sheet)";
        sheet.style.transform = "translate3d(0, 0, 0)";
        window.setTimeout(() => {
          sheet.style.transition = "";
          sheet.style.transform = "";
        }, 350);
      }
    };

    const onPointerUp = (e: PointerEvent) => finishDrag(e, false);
    const onPointerCancel = (e: PointerEvent) => finishDrag(e, true);

    handle.addEventListener("pointerdown", onPointerDown);
    handle.addEventListener("pointermove", onPointerMove);
    handle.addEventListener("pointerup", onPointerUp);
    handle.addEventListener("pointercancel", onPointerCancel);

    return () => {
      handle.removeEventListener("pointerdown", onPointerDown);
      handle.removeEventListener("pointermove", onPointerMove);
      handle.removeEventListener("pointerup", onPointerUp);
      handle.removeEventListener("pointercancel", onPointerCancel);
    };
  }, [sheetRef, handleRef, enabled, onRequestClose]);
}
