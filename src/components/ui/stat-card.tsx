import React from "react";
import { cn } from "@/lib/utils";
import { LucideIcon } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: {
    value: string;
    isPositive?: boolean;
    label?: string;
  };
  variant?: "blue" | "emerald" | "amber" | "rose" | "purple";
  className?: string;
}

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  variant = "blue",
  className,
}: StatCardProps) {
  const variantStyles = {
    blue: {
      bg: "bg-[#FFF0CE] text-[#382317] dark:bg-[#35231C] dark:text-[#FFDA91]",
      border: "border-[#EADBC8] dark:border-[#513C30]",
      cardBg: "bg-[#FFFDF8] dark:bg-[#251915]",
    },
    emerald: {
      bg: "bg-[#397A54]/15 text-[#2D6A38] dark:bg-[#397A54]/25 dark:text-[#7CE0A3]",
      border: "border-[#EADBC8] dark:border-[#513C30]",
      cardBg: "bg-[#FFFDF8] dark:bg-[#251915]",
    },
    amber: {
      bg: "bg-[#FFAD18]/20 text-[#9A5A0A] dark:bg-[#FFAD18]/20 dark:text-[#FFDA91]",
      border: "border-[#EADBC8] dark:border-[#513C30]",
      cardBg: "bg-[#FFFDF8] dark:bg-[#251915]",
    },
    rose: {
      bg: "bg-[#B85B48]/25 text-[#FFB4A3] border border-[#B85B48]/35",
      border: "border-[#513C30]",
      cardBg: "bg-[#3A2419] text-[#FFF3E5]",
      isDarkCard: true,
    },
    purple: {
      bg: "bg-[#FFDA91]/35 text-[#754A17] dark:bg-[#35231C] dark:text-[#FFDA91]",
      border: "border-[#EADBC8] dark:border-[#513C30]",
      cardBg: "bg-[#FFFDF8] dark:bg-[#251915]",
    },
  };

  const style = variantStyles[variant];
  const isDark = (style as any).isDarkCard;

  return (
    <div
      className={cn(
        "relative flex flex-col justify-between overflow-hidden rounded-[22px] border p-4 sm:p-5 transition-[transform,border-color,box-shadow] duration-200 ease-out active:scale-[0.985]",
        !isDark && "app-surface-card",
        isDark && "shadow-[0_14px_34px_rgba(26,17,14,0.22),inset_0_1px_0_rgba(255,243,229,0.14)]",
        style.cardBg,
        style.border,
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className={cn("text-[0.6875rem] font-bold uppercase tracking-[0.06em]", isDark ? "text-[#C8B5A5]" : "text-[#8F7968] dark:text-[#C8B5A5]")}>
          {title}
        </p>
        <div className={cn("rounded-[13px] p-2.5", style.bg)}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div className="mt-4">
        <h3 className={cn("font-display text-2xl font-extrabold tracking-[-0.022em] leading-tight tabular-nums", isDark ? "text-[#FFF8F0]" : "text-[#382317] dark:text-[#FFF8F0]")}>
          {value}
        </h3>
        {subtitle && (
          <p className={cn("mt-1.5 text-xs font-medium leading-relaxed", isDark ? "text-[#C8B5A5]" : "text-[#8F7968] dark:text-[#C8B5A5]")}>
            {subtitle}
          </p>
        )}
      </div>
      {trend && (
        <div className={cn("mt-4 flex items-center gap-2 text-xs font-medium border-t pt-3", isDark ? "border-[#513C30]" : "border-[#EADBC8]/70 dark:border-[#513C30]")}>
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-[10px] font-bold",
              trend.isPositive
                ? isDark
                  ? "bg-[#FFAD18] text-[#382317]"
                  : "bg-[#FFF0CE] text-[#382317] border border-[#E6B85C] dark:bg-[#FFAD18]/20 dark:text-[#FFDA91] dark:border-[#FFAD18]/40"
                : isDark
                  ? "bg-[#B85B48]/25 text-[#FFB4A3] border border-[#B85B48]/40"
                  : "bg-[#B85B48]/15 text-[#9C493B] dark:bg-[#B85B48]/25 dark:text-[#FFB4A3]"
            )}
          >
            {trend.value}
          </span>
          {trend.label && (
            <span className={cn("text-[11px]", isDark ? "text-[#C8B5A5]" : "text-[#8F7968] dark:text-[#C8B5A5]")}>
              {trend.label}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
