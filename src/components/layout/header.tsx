"use client";

import React, { useEffect, useState } from "react";
import {
  MapPin,
  LogOut,
  Moon,
  Sun,
  LayoutDashboard,
  CircleDollarSign,
} from "lucide-react";
import { UserRole } from "@/types";
import { KostStorage } from "@/lib/storage";
import { useAuth } from "@/lib/auth-context";
import { useFinanceWorkspace } from "@/lib/finance-workspace-context";
import { FINANCE_ROUTES } from "@/types/finance";
import { financeLanding, hasPermission } from "@/lib/permissions";
import { triggerHaptic } from "@/lib/fluid-motion";
import { NotificationPopover } from "./notification-popover";

interface HeaderProps {
  currentRole: UserRole;
  activeTab: string;
  onTabChange: (tab: string) => void;
  onLogout: () => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
}

const TAB_LABELS: Record<string, string> = {
  "owner-dashboard": "Dashboard",
  rooms: "Manajemen Kamar",
  "room-types": "Tipe & Showcase",
  tenants: "Penghuni & Sewa",
  leads: "Leads & Survey",
  electricity: "Token Listrik PLN",
  billing: "Penagihan & Invoice",
  finance: "Keuangan",
  cashflow: "Transaksi Kas",
  expenses: "Pengeluaran",
  pnl: "Laporan Laba-Rugi",
  "unit-ekonomi": "Ekonomi per Kamar",
  budget: "Proyeksi & Budget",
  reports: "Finance Reports",
  "owner-audit": "Audit Keuangan",
  "staff-management": "Karyawan & Role",
  "property-settings": "Pengaturan Properti",
  profile: "Profil & Keamanan",
};

export function Header({
  currentRole,
  activeTab,
  onTabChange,
  onLogout,
  theme,
  onToggleTheme,
}: HeaderProps) {
  const { profile, user } = useAuth();
  const { properties, activeProperty } = useFinanceWorkspace();
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 8);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isFinanceActive = FINANCE_ROUTES.includes(activeTab);
  const usesFinanceWorkspace =
    activeTab === "owner-dashboard" || activeTab === "billing" || isFinanceActive;
  const headerProperty = usesFinanceWorkspace ? activeProperty : properties[0];

  const financeTarget = financeLanding(currentRole, profile?.permissions);
  const opsTarget = hasPermission(currentRole, "owner-dashboard", profile?.permissions)
    ? "owner-dashboard"
    : hasPermission(currentRole, "rooms", profile?.permissions)
    ? "rooms"
    : hasPermission(currentRole, "billing", profile?.permissions)
    ? "billing"
    : null;
  const showModeSwitch = Boolean(financeTarget && opsTarget);

  // Nama pengguna riil / nama orang yang sedang login
  const defaultOwner = KostStorage.getUserProfile();
  const displayName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    (currentRole === "owner" ? defaultOwner.full_name : null) ||
    (profile?.login_id ? `Staf (${profile.login_id})` : null) ||
    (user?.email ? user.email.split("@")[0] : null) ||
    currentRole.replace("_", " ");

  const nameInitials =
    displayName
      .split(" ")
      .filter(Boolean)
      .map((n: string) => n[0] || "")
      .slice(0, 2)
      .join("")
      .toUpperCase() || currentRole[0].toUpperCase();

  const roleSubtitle = profile?.login_id
    ? `ID: ${profile.login_id}`
    : currentRole === "owner"
    ? "Owner"
    : currentRole === "admin"
    ? "Admin"
    : "Staff";

  const activeSectionLabel = TAB_LABELS[activeTab] || "Operasional";

  return (
    <header className={`app-header app-topbar ${isScrolled ? "is-scrolled" : ""}`}>
      {/* Left: Property Name & Active Context Pill */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 min-w-0">
          <h1
            title={headerProperty?.name || "Properti Kost"}
            className="app-display-title truncate text-[15px] font-black text-[var(--app-ink-strong)] sm:text-xl"
          >
            {headerProperty?.name || "Properti Kost"}
          </h1>
          <span className="hidden lg:inline-flex items-center gap-1 rounded-full border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--app-ink-muted)] shrink-0">
            <MapPin className="h-3 w-3 shrink-0" />
            <span className="max-w-[130px] truncate">
              {headerProperty?.address?.split(",")[0] || headerProperty?.city || "Lokasi"}
            </span>
          </span>
        </div>
        <p className="truncate text-[11px] font-semibold text-[var(--app-ink-muted)] sm:hidden">
          {activeSectionLabel}
        </p>
      </div>

      {/* Center: Fluid 2-Way Gliding Mode Switch (Tablet & Desktop) */}
      {showModeSwitch && opsTarget && financeTarget && (
        <div className="hidden md:flex shrink-0">
          <div
            role="tablist"
            aria-label="Mode workspace"
            className="app-mode-switch w-[236px]"
            style={
              {
                "--switch-count": 2,
                "--switch-idx": isFinanceActive ? 1 : 0,
              } as React.CSSProperties
            }
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isFinanceActive}
              onClick={() => {
                if (!isFinanceActive) return;
                triggerHaptic(5);
                onTabChange(opsTarget);
              }}
              className="app-mode-switch-item"
            >
              <LayoutDashboard className="h-3.5 w-3.5 shrink-0" />
              <span>Operasional</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isFinanceActive}
              onClick={() => {
                if (isFinanceActive) return;
                triggerHaptic(5);
                onTabChange(financeTarget);
              }}
              className="app-mode-switch-item"
            >
              <CircleDollarSign className="h-3.5 w-3.5 shrink-0" />
              <span>Keuangan</span>
            </button>
          </div>
        </div>
      )}

      {/* Right: Compact Translucent Utilities */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            triggerHaptic(5);
            onToggleTheme();
          }}
          aria-label={theme === "dark" ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
          aria-pressed={theme === "light"}
          title={theme === "dark" ? "Mode terang" : "Mode gelap"}
          className="app-topbar-icon-btn"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        {/* Real Functional Notification Center */}
        <NotificationPopover onNavigateTab={onTabChange} />

        {/* User Profile Capsule */}
        <div
          className={`flex items-center rounded-full border transition-all sm:pr-1 ${
            activeTab === "profile"
              ? "bg-[#0A0A0A] text-white border-neutral-900 dark:bg-white dark:text-[#0A0A0A]"
              : "bg-[var(--app-surface)] border-[var(--app-border)]"
          }`}
          style={{ boxShadow: "0 2px 8px rgb(var(--app-shadow-rgb) / 0.06)" }}
          title={`Login sebagai: ${displayName} (${roleSubtitle}). Klik untuk buka Profil.`}
        >
          <button
            type="button"
            aria-label={`Buka profil ${displayName}`}
            onClick={() => {
              triggerHaptic(5);
              onTabChange("profile");
            }}
            className="flex h-10 min-w-10 items-center gap-2 rounded-full p-1 text-left active:scale-95 transition-transform sm:h-10 sm:pr-2"
          >
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-full font-black text-xs uppercase shrink-0 ${
                activeTab === "profile"
                  ? "bg-[#D9FF43] text-[#0A0A0A]"
                  : "bg-[#0A0A0A] text-[#D9FF43] dark:bg-[#D9FF43] dark:text-[#0A0A0A]"
              }`}
            >
              {nameInitials}
            </div>

            <div className="text-left hidden sm:flex flex-col">
              <p
                className={`text-xs font-black leading-tight max-w-[120px] truncate ${
                  activeTab === "profile"
                    ? "text-white dark:text-[#0A0A0A]"
                    : "text-[var(--app-ink-strong)]"
                }`}
              >
                {displayName}
              </p>
              <p className="text-[10px] font-bold text-[var(--app-ink-muted)] capitalize leading-none mt-0.5">
                {roleSubtitle}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic(8);
              onLogout();
            }}
            title="Keluar Akun (Logout)"
            aria-label="Keluar akun"
            className="ml-0.5 hidden h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--app-ink-muted)] transition-colors hover:bg-rose-500/15 hover:text-rose-500 sm:flex"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
