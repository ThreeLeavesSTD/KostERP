"use client";

import React from "react";
import {
  LayoutDashboard,
  DoorClosed,
  Users,
  Zap,
  Receipt,
  Building2,
  UserPlus,
  User,
  Target,
  Layers,
  CircleDollarSign,
} from "lucide-react";
import { UserRole } from "@/types";
import { hasPermission, financeLanding } from "@/lib/permissions";
import { FINANCE_ROUTES } from "@/types/finance";
import { useAuth } from "@/lib/auth-context";

interface SidebarProps {
  currentRole: UserRole;
  activeTab: string;
  onTabChange: (tab: string) => void;
}

export function Sidebar({ currentRole, activeTab, onTabChange }: SidebarProps) {
  const { profile } = useAuth();
  const [hoveredTooltip, setHoveredTooltip] = React.useState<{
    label: string;
    top: number;
  } | null>(null);

  React.useEffect(() => {
    const handleDismissTooltip = () => setHoveredTooltip(null);
    window.addEventListener("scroll", handleDismissTooltip, { passive: true });
    window.addEventListener("resize", handleDismissTooltip, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleDismissTooltip);
      window.removeEventListener("resize", handleDismissTooltip);
    };
  }, []);

  const allNavItems = [
    {
      id: "owner-dashboard",
      label: "Dashboard Owner",
      icon: LayoutDashboard,
    },
    { id: financeLanding(currentRole, profile?.permissions) || "finance", label: "Keuangan", icon: CircleDollarSign },
    {
      id: "staff-management",
      label: "Karyawan & Custom Role",
      icon: UserPlus,
    },
    {
      id: "rooms",
      label: "Manajemen Kamar",
      icon: DoorClosed,
    },
    {
      id: "room-types",
      label: "Tipe & Showcase",
      icon: Layers,
    },
    {
      id: "tenants",
      label: "Penghuni & Sewa",
      icon: Users,
    },
    {
      id: "leads",
      label: "Leads & Survey",
      icon: Target,
    },
    {
      id: "electricity",
      label: "Token Listrik PLN",
      icon: Zap,
      badge: "WA",
    },
    {
      id: "billing",
      label: "Penagihan & Invoice",
      icon: Receipt,
    },
    {
      id: "property-settings",
      label: "Pengaturan Properti",
      icon: Building2,
    },
    {
      id: "profile",
      label: "Profil & Keamanan",
      icon: User,
    },
  ];

  const visibleItems = allNavItems.filter((item) =>
    hasPermission(currentRole, item.id, profile?.permissions)
  );

  return (
    <aside className="hidden md:flex flex-col items-center fixed left-3.5 sm:left-5 top-20 md:top-[5.25rem] bottom-3 sm:bottom-4 z-30 pointer-events-none">
      {/* Floating Slim Dock Container */}
      <div className="app-sidebar-dock pointer-events-auto flex flex-col items-center gap-1.5 w-14 sm:w-[3.625rem] p-1.5 sm:p-2 rounded-3xl bg-[var(--app-surface-translucent)] backdrop-blur-xl border border-[var(--app-border)] shadow-spatial max-h-full overflow-hidden">
        {/* Navigation Icons List */}
        <nav
          aria-label="Navigasi desktop"
          onScroll={() => setHoveredTooltip(null)}
          className="flex flex-col items-center gap-1 sm:gap-1.5 w-full overflow-y-auto hide-scrollbar py-0.5"
        >
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id || (item.label === "Keuangan" && FINANCE_ROUTES.includes(activeTab));
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => {
                  setHoveredTooltip(null);
                  onTabChange(item.id);
                }}
                onMouseEnter={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setHoveredTooltip({
                    label: item.label,
                    top: rect.top + rect.height / 2,
                  });
                }}
                onMouseLeave={() => setHoveredTooltip(null)}
                title={item.label}
                className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition-[transform,background-color,color,box-shadow] duration-150 active:scale-[0.91] ${
                  isActive
                    ? "bg-gradient-to-br from-[#FFDA91] to-[#FFAD18] text-[#382317] shadow-spatial scale-[1.03] ring-1 ring-[#E6A83A]"
                    : "text-[var(--app-ink-muted)] hover:text-[var(--app-ink-strong)] hover:bg-[var(--app-surface-subtle)]"
                }`}
              >
                <Icon className="h-[1.15rem] w-[1.15rem]" />
                {item.badge && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#F98419] text-[0.55rem] font-black text-[#FFFDF8] ring-2 ring-[var(--app-surface)]">
                    ⚡
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Divider */}
        <div className="w-6 sm:w-7 shrink-0 h-px bg-[var(--app-border)] my-0.5" />

        {/* Bottom Status Indicator */}
        <div
          onMouseEnter={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            setHoveredTooltip({
              label: "n8n WhatsApp Webhook Aktif",
              top: rect.top + rect.height / 2,
            });
          }}
          onMouseLeave={() => setHoveredTooltip(null)}
          title="n8n WhatsApp Webhook Aktif"
          className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-xl bg-[#397A54]/15 text-[#397A54] dark:text-[#7CE0A3] transition-transform hover:scale-105 cursor-default"
        >
          <span className="h-2 w-2 rounded-full bg-[#397A54] dark:bg-[#5CC485] ring-2 ring-[#397A54]/30" />
        </div>
      </div>

      {/* Floating Tooltip outside overflow container to prevent clipping */}
      {hoveredTooltip && (
        <div
          style={{ top: `${hoveredTooltip.top}px` }}
          className="pointer-events-none fixed left-[4.5rem] sm:left-[5.25rem] -translate-y-1/2 origin-left z-50 whitespace-nowrap rounded-xl bg-[#3A2419] px-3 py-1.5 text-xs font-bold tracking-tight text-[#FFF8ED] shadow-xl dark:bg-[#FFAD18] dark:text-[#382317] animate-in fade-in zoom-in-95 duration-150"
        >
          {hoveredTooltip.label}
        </div>
      )}
    </aside>
  );
}
