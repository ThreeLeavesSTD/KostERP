import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "secondary" | "destructive" | "outline" | "success" | "warning" | "info" | "lime" | "honey" | "obsidian" | "glass";
}

export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  const honeyBadge =
    "bg-[#FFF0CE] text-[#382317] font-extrabold border border-[#E6B85C] dark:bg-[#FFAD18]/20 dark:text-[#FFDA91] dark:border-[#FFAD18]/40";

  const variantClasses = {
    default: "bg-[#3A2419] text-[#FFF8ED] dark:bg-[#FFAD18] dark:text-[#382317]",
    secondary: "bg-[var(--app-surface-subtle)] text-[var(--app-ink-strong)] border border-[var(--app-border)]",
    obsidian: "bg-[#3A2419] text-[#FFF8ED] dark:bg-[#FFAD18] dark:text-[#382317]",
    lime: honeyBadge,
    honey: honeyBadge,
    glass: "bg-[var(--app-surface-translucent)] backdrop-blur-md border border-[var(--app-border)] text-[var(--app-ink-strong)]",
    destructive: "bg-[#B85B48]/15 text-[#9C493B] dark:bg-[#B85B48]/25 dark:text-[#FFB4A3] border border-[#B85B48]/35",
    outline: "text-[var(--app-ink-strong)] border border-[var(--app-border)]",
    success: "bg-[#397A54]/15 text-[#2D6A38] dark:bg-[#397A54]/25 dark:text-[#8EE0AE] border border-[#397A54]/30",
    warning: "bg-[#FFAD18]/20 text-[#8C5116] dark:bg-[#FFAD18]/20 dark:text-[#FFDA91] border border-[#FFAD18]/40",
    info: "bg-[#FFF0CE] text-[#754A17] dark:bg-[#35231C] dark:text-[#FFDA91] border border-[var(--app-border)]",
  };

  return (
    <div
      className={cn(
        "inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tracking-tight tabular-nums transition-colors focus:outline-none",
        variantClasses[variant],
        className
      )}
      {...props}
    />
  );
}
