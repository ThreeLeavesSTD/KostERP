"use client";

import React, { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { rubberband, triggerHaptic } from "@/lib/fluid-motion";

interface PullToRefreshProps {
  onRefresh: () => Promise<void> | void;
  disabled?: boolean;
}

const THRESHOLD = 68;

/**
 * Mobile Pull-to-Refresh floating capsule (border-radius: 999px) tracking vertical pull at scroll top 1:1.
 * Respects dialogs/sheets (ignores touch when inside open <dialog> or scrolled containers).
 */
export function PullToRefresh({ onRefresh, disabled = false }: PullToRefreshProps) {
  const [pullY, setPullY] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const pullRef = useRef({
    active: false,
    startY: 0,
    startX: 0,
    crossed: false,
    currentY: 0,
  });

  useEffect(() => {
    if (disabled || typeof window === "undefined") return;

    const onTouchStart = (e: TouchEvent) => {
      if (window.innerWidth > 767 || refreshing) return;
      if (window.scrollY > 2) return;
      if (document.querySelector("dialog[open]")) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("dialog, [data-no-ptr], input, textarea, select")) return;

      const touch = e.touches[0];
      if (!touch) return;
      pullRef.current = {
        active: true,
        startY: touch.clientY,
        startX: touch.clientX,
        crossed: false,
        currentY: 0,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      const st = pullRef.current;
      if (!st.active || refreshing) return;
      const touch = e.touches[0];
      if (!touch) return;

      const dy = touch.clientY - st.startY;
      const dx = touch.clientX - st.startX;

      if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || window.scrollY > 2) {
        if (st.currentY > 0) {
          st.currentY = 0;
          setPullY(0);
        }
        return;
      }

      const damped = rubberband(dy, 180, 0.52);
      st.currentY = damped;
      setPullY(damped);

      const ready = damped >= THRESHOLD;
      if (ready && !st.crossed) {
        st.crossed = true;
        triggerHaptic(8);
      } else if (!ready && st.crossed) {
        st.crossed = false;
      }
    };

    const onTouchEnd = async () => {
      const st = pullRef.current;
      if (!st.active) return;
      st.active = false;

      if (st.currentY >= THRESHOLD && !refreshing) {
        setRefreshing(true);
        setPullY(54);
        triggerHaptic([8, 18, 10]);
        try {
          await Promise.resolve(onRefresh());
        } finally {
          window.setTimeout(() => {
            setRefreshing(false);
            setPullY(0);
          }, 350);
        }
      } else {
        setPullY(0);
      }
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [disabled, onRefresh, refreshing]);

  const visible = pullY > 6 || refreshing;
  const progress = Math.min(1, pullY / THRESHOLD);

  if (!visible) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(58px+env(safe-area-inset-top,0px))] z-40 flex justify-center md:hidden"
      style={{
        transform: `translate3d(0, ${Math.min(pullY * 0.65, 42)}px, 0)`,
        opacity: Math.min(1, progress * 1.4),
        transition: pullRef.current.active ? "none" : "transform 280ms var(--app-spring-sheet), opacity 200ms ease",
      }}
    >
      <div className="app-ptr-capsule">
        <img
          src="/mascots/beekost-assistant.png"
          alt=""
          aria-hidden="true"
          className="h-6 w-6 shrink-0 object-contain"
        />
        <RefreshCw
          className={`h-4 w-4 text-[#B45D0E] dark:text-[#FFAD18] ${refreshing ? "animate-spin" : ""}`}
          style={refreshing ? undefined : { transform: `rotate(${progress * 260}deg)` }}
        />
        <span>
          {refreshing
            ? "Menyinkronkan data..."
            : progress >= 1
            ? "Lepas untuk segarkan"
            : "Tarik untuk segarkan"}
        </span>
      </div>
    </div>
  );
}
