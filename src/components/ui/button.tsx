import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link" | "success" | "lime" | "honey" | "obsidian" | "glass";
  size?: "default" | "sm" | "lg" | "icon";
}

const honeyGradient =
  "border border-[#EFA928] bg-gradient-to-r from-[#FFDA91] via-[#FFBD45] to-[#FFA51C] text-[#382317] font-extrabold shadow-[0_8px_18px_rgba(194,126,28,0.18)] hover:brightness-[1.03] hover:shadow-[0_10px_22px_rgba(194,126,28,0.24)]";

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", ...props }, ref) => {
    const baseClasses =
      "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.96] [touch-action:manipulation] [-webkit-tap-highlight-color:transparent]";

    const variantClasses = {
      default: "bg-[#3A2419] text-[#FFF8ED] hover:bg-[#4D3022] shadow-sm dark:bg-[#FFAD18] dark:text-[#382317] dark:hover:bg-[#FFBE3D]",
      obsidian: "bg-[#3A2419] text-[#FFF8ED] hover:bg-[#4D3022] shadow-sm dark:bg-[#FFAD18] dark:text-[#382317] dark:hover:bg-[#FFBE3D]",
      lime: honeyGradient,
      honey: honeyGradient,
      destructive: "bg-[#B85B48] text-white hover:bg-[#A14C3B] shadow-sm",
      outline: "border border-[var(--app-border)] bg-[var(--app-surface)] hover:bg-[var(--app-surface-subtle)] text-[var(--app-ink-strong)] shadow-xs",
      glass: "bg-[var(--app-surface-translucent)] hover:bg-[var(--app-surface)] text-[var(--app-ink-strong)] backdrop-blur-md border border-[var(--app-border)] shadow-xs",
      secondary: "bg-[var(--app-surface-subtle)] text-[var(--app-ink-strong)] hover:brightness-95",
      ghost: "hover:bg-[var(--app-surface-subtle)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink-strong)]",
      link: "text-[#B45D0E] underline-offset-4 hover:underline dark:text-[#FFDA91]",
      success: "bg-[#397A54] text-white hover:bg-[#2F6646] shadow-sm",
    };

    const sizeClasses = {
      default: "h-11 px-5 py-2 sm:h-10",
      sm: "h-11 px-3.5 text-xs sm:h-8",
      lg: "h-12 px-7 text-base font-bold",
      icon: "h-11 w-11 p-0 rounded-full sm:h-9 sm:w-9",
    };

    return (
      <button
        className={cn(baseClasses, variantClasses[variant], sizeClasses[size], className)}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
