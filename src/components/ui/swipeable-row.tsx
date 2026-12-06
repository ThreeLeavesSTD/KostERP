"use client";

import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { rubberband, triggerHaptic } from "@/lib/fluid-motion";

export interface SwipeAction {
  id: string;
  label: string;
  confirmLabel?: string;
  icon?: React.ReactNode;
  tone?: "neutral" | "accent" | "danger";
  onClick: () => void;
  disabled?: boolean;
}

interface SwipeableRowProps {
  children: React.ReactNode;
  actions: SwipeAction[];
  disabled?: boolean;
  className?: string;
  contentClassName?: string;
}

/**
 * Interruptible 1:1 horizontal swipe-to-reveal row modeled after mobile-apps-nobee.
 * - 10px axis-lock hysteresis so vertical scrolling remains effortless
 * - 74px action trays scaling 0.88 -> 1.0 with drag progress
 * - Rubber-banding past edges + velocity-aware rAF spring settle
 * - Built-in two-tap destructive confirmation guard (auto-resets after 3.5s)
 */
export function SwipeableRow({
  children,
  actions,
  disabled = false,
  className,
  contentClassName,
}: SwipeableRowProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const [armedActionId, setArmedActionId] = useState<string | null>(null);
  const armTimerRef = useRef<number | null>(null);

  const revealWidth = actions.length > 0 ? actions.length * 74 + 10 : 0;

  // Mutable animation & gesture state (kept in refs for 60-120fps rAF smoothness)
  const stateRef = useRef({
    x: 0,
    v: 0,
    target: 0,
    rafId: 0 as number | null,
    pointerId: null as number | null,
    startX: 0,
    startY: 0,
    originX: 0,
    axisLock: "none" as "none" | "horizontal" | "vertical",
    samples: [] as { x: number; t: number }[],
    crossedThreshold: false,
  });

  const applyVisual = (x: number) => {
    const content = contentRef.current;
    const tray = actionsRef.current;
    if (content) {
      content.style.transform = x === 0 ? "" : `translate3d(${x}px, 0, 0)`;
    }
    if (tray && revealWidth > 0) {
      const progress = Math.max(0, Math.min(1, -x / revealWidth));
      const scale = 0.88 + 0.12 * progress;
      tray.style.opacity = String(progress);
      tray.style.transform = `scale(${scale})`;
      tray.style.pointerEvents = progress > 0.35 ? "auto" : "none";
    }
  };

  const stopSpring = () => {
    if (stateRef.current.rafId) {
      cancelAnimationFrame(stateRef.current.rafId);
      stateRef.current.rafId = null;
    }
  };

  const animateTo = (target: number, initialVelocity = 0) => {
    stopSpring();
    const st = stateRef.current;
    st.target = target;
    st.v = initialVelocity;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      st.x = target;
      st.v = 0;
      applyVisual(target);
      return;
    }

    const response = 0.32;
    const dampingRatio = Math.abs(initialVelocity) > 220 ? 0.84 : 1.0;
    const omega = (2 * Math.PI) / response;
    const stiffness = omega * omega;
    const damping = 2 * dampingRatio * omega;

    let lastT = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (now - lastT) / 1000));
      lastT = now;

      const displacement = st.x - st.target;
      const accel = -stiffness * displacement - damping * st.v;
      st.v += accel * dt;
      st.x += st.v * dt;

      if (Math.abs(st.x - st.target) < 0.4 && Math.abs(st.v) < 4) {
        st.x = st.target;
        st.v = 0;
        st.rafId = null;
        applyVisual(st.target);
        return;
      }

      applyVisual(st.x);
      st.rafId = requestAnimationFrame(step);
    };

    st.rafId = requestAnimationFrame(step);
  };

  const closeRow = () => {
    setArmedActionId(null);
    animateTo(0, 0);
  };

  useEffect(() => {
    applyVisual(0);
    return () => {
      stopSpring();
      if (armTimerRef.current) window.clearTimeout(armTimerRef.current);
    };
  }, [revealWidth]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || actions.length === 0) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    stopSpring();
    const st = stateRef.current;
    st.pointerId = e.pointerId;
    st.startX = e.clientX;
    st.startY = e.clientY;
    st.originX = st.x;
    st.axisLock = "none";
    st.samples = [{ x: e.clientX, t: performance.now() }];
    st.crossedThreshold = st.x <= -revealWidth * 0.5;
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current;
    if (st.pointerId !== e.pointerId) return;

    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;

    if (st.axisLock === "none") {
      if (Math.hypot(dx, dy) < 10) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        st.axisLock = "vertical";
        st.pointerId = null;
        return;
      }
      st.axisLock = "horizontal";
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}
    }

    if (st.axisLock !== "horizontal") return;

    const now = performance.now();
    st.samples.push({ x: e.clientX, t: now });
    if (st.samples.length > 5) st.samples.shift();

    let nextX = st.originX + dx;
    if (nextX > 0) {
      nextX = rubberband(nextX, 140, 0.55);
    } else if (nextX < -revealWidth) {
      nextX = -revealWidth - rubberband(-nextX - revealWidth, 140, 0.55);
    }

    const pastHalf = nextX <= -revealWidth * 0.55;
    if (pastHalf !== st.crossedThreshold) {
      st.crossedThreshold = pastHalf;
      triggerHaptic(8);
    }

    st.x = nextX;
    applyVisual(nextX);
  };

  const finishGesture = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current;
    if (st.pointerId !== e.pointerId) return;
    st.pointerId = null;

    if (st.axisLock !== "horizontal") return;

    let velocity = 0;
    if (st.samples.length >= 2) {
      const first = st.samples[0];
      const last = st.samples[st.samples.length - 1];
      const dt = (last.t - first.t) / 1000;
      if (dt > 0.004) velocity = (last.x - first.x) / dt;
    }

    const shouldOpen =
      velocity < -320 || (velocity <= 220 && st.x < -revealWidth * 0.45);

    if (!shouldOpen) setArmedActionId(null);
    animateTo(shouldOpen ? -revealWidth : 0, velocity);
  };

  const handleActionClick = (action: SwipeAction) => {
    if (action.disabled) return;
    if (action.confirmLabel && armedActionId !== action.id) {
      setArmedActionId(action.id);
      triggerHaptic(12);
      if (armTimerRef.current) window.clearTimeout(armTimerRef.current);
      armTimerRef.current = window.setTimeout(() => setArmedActionId(null), 3500);
      return;
    }
    triggerHaptic(action.tone === "danger" ? [8, 18, 10] : 6);
    setArmedActionId(null);
    closeRow();
    action.onClick();
  };

  if (actions.length === 0) {
    return <div className={cn("min-w-0", className)}>{children}</div>;
  }

  return (
    <div className={cn("app-swipe-row", className)}>
      {/* Trailing reveal action tray */}
      <div
        ref={actionsRef}
        aria-label="Aksi cepat"
        className="app-swipe-actions"
        style={{ opacity: 0, pointerEvents: "none" }}
      >
        {actions.map((action) => {
          const isArmed = armedActionId === action.id;
          return (
            <button
              key={action.id}
              type="button"
              disabled={action.disabled}
              onClick={() => handleActionClick(action)}
              className={cn(
                "flex w-[68px] flex-col items-center justify-center gap-1 rounded-2xl px-1.5 text-[11px] font-extrabold transition-all active:scale-95 disabled:opacity-40",
                action.tone === "danger"
                  ? isArmed
                    ? "app-swipe-action-danger bg-rose-600 text-white shadow-sm"
                    : "app-swipe-action-danger bg-rose-500/90 text-white"
                  : action.tone === "accent"
                  ? "bg-gradient-to-b from-[#FFDA91] to-[#FFAD18] text-[#382317]"
                  : "bg-[#FFF0CE] text-[#382317] dark:bg-[#35231C] dark:text-[#FFF3E5]"
              )}
            >
              {action.icon}
              <span className="truncate max-w-full leading-tight">
                {isArmed && action.confirmLabel ? action.confirmLabel : action.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Foreground swipeable card content */}
      <div
        ref={contentRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishGesture}
        onPointerCancel={finishGesture}
        className={cn("app-swipe-content", contentClassName)}
      >
        {children}
      </div>
    </div>
  );
}
