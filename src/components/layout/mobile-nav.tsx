"use client";

import React, { useEffect, useState } from "react";
import {
  LayoutDashboard,
  DoorClosed,
  Users,
  Zap,
  Receipt,
  UserPlus,
  User,
  Wallet,
  Target,
  Building2,
  Layers,
  LayoutGrid,
  ShieldCheck,
  ChevronRight,
  CircleDollarSign,
  TrendingUp,
  FileSpreadsheet,
  PieChart,
  Sun,
  Moon,
  LogOut,
} from "lucide-react";
import { UserRole } from "@/types";
import { hasPermission, financeLanding } from "@/lib/permissions";
import { FINANCE_ROUTES } from "@/types/finance";
import { useAuth } from "@/lib/auth-context";
import { KostStorage } from "@/lib/storage";
import { Modal } from "@/components/ui/modal";
import { AiIcon } from "@/components/ui/ai-icon";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { triggerHaptic } from "@/lib/fluid-motion";

interface MobileNavProps {
  currentRole: UserRole;
  activeTab: string;
  onTabChange: (tab: string) => void;
  isHidden?: boolean;
  theme?: "dark" | "light";
  onToggleTheme?: () => void;
  onLogout?: () => void;
}

interface NavTile {
  id: string;
  label: string;
  icon: React.ElementType;
  group: "ops" | "finance" | "settings";
}

export function MobileNav({
  currentRole,
  activeTab,
  onTabChange,
  isHidden = false,
  theme = "dark",
  onToggleTheme,
  onLogout,
}: MobileNavProps) {
  const { profile, user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const isFinanceActive = FINANCE_ROUTES.includes(activeTab);
  const [menuWorkspace, setMenuWorkspace] = useState<"ops" | "finance">(
    isFinanceActive ? "finance" : "ops"
  );

  useEffect(() => {
    setMenuOpen(false);
    setMenuWorkspace(FINANCE_ROUTES.includes(activeTab) ? "finance" : "ops");
  }, [activeTab]);

  const financeNavId = financeLanding(currentRole, profile?.permissions);

  const allTiles: NavTile[] = [
    // Operasional
    { id: "owner-dashboard", label: "Dashboard", icon: LayoutDashboard, group: "ops" },
    { id: "rooms", label: "Kamar", icon: DoorClosed, group: "ops" },
    { id: "room-types", label: "Tipe Kamar", icon: Layers, group: "ops" },
    { id: "tenants", label: "Penghuni", icon: Users, group: "ops" },
    { id: "billing", label: "Tagihan", icon: Receipt, group: "ops" },
    { id: "leads", label: "Leads CRM", icon: Target, group: "ops" },
    { id: "electricity", label: "Token PLN", icon: Zap, group: "ops" },
    // Keuangan & Audit
    { id: "finance", label: "Ringkasan", icon: CircleDollarSign, group: "finance" },
    { id: "cashflow", label: "Transaksi", icon: Wallet, group: "finance" },
    { id: "pnl", label: "Laba-Rugi", icon: TrendingUp, group: "finance" },
    { id: "unit-ekonomi", label: "Per Kamar", icon: DoorClosed, group: "finance" },
    { id: "budget", label: "Budget", icon: PieChart, group: "finance" },
    { id: "reports", label: "Laporan", icon: FileSpreadsheet, group: "finance" },
    { id: "owner-audit", label: "Audit", icon: ShieldCheck, group: "finance" },
    // Pengaturan
    { id: "staff-management", label: "Karyawan", icon: UserPlus, group: "settings" },
    { id: "property-settings", label: "Properti", icon: Building2, group: "settings" },
    { id: "profile", label: "Profil", icon: User, group: "settings" },
  ];

  const allowedTiles = allTiles.filter((item) =>
    hasPermission(currentRole, item.id, profile?.permissions)
  );
  const opsTiles = allowedTiles.filter((item) => item.group === "ops");
  const financeTiles = allowedTiles.filter((item) => item.group === "finance");
  const settingsTiles = allowedTiles.filter((item) => item.group === "settings");

  // Resolve 3 primary dock destination slots dynamically by role permissions
  const slot0 =
    opsTiles.find((t) => t.id === "owner-dashboard") ||
    opsTiles[0] ||
    allowedTiles[0] || { id: "owner-dashboard", label: "Dashboard", icon: LayoutDashboard, group: "ops" as const };
  const slot1 =
    opsTiles.find((t) => t.id === "rooms" && t.id !== slot0.id) ||
    opsTiles.find((t) => t.id !== slot0.id) ||
    allowedTiles.find((t) => t.id !== slot0.id) ||
    { id: "rooms", label: "Kamar", icon: DoorClosed, group: "ops" as const };
  const slot3 = financeNavId
    ? { id: financeNavId, label: "Keuangan", icon: Wallet, group: "finance" as const }
    : opsTiles.find((t) => t.id === "billing" && t.id !== slot0.id && t.id !== slot1.id) ||
      allowedTiles.find((t) => t.id !== slot0.id && t.id !== slot1.id) ||
      { id: "billing", label: "Tagihan", icon: Receipt, group: "ops" as const };

  const isSlotActive = (id: string) =>
    activeTab === id || (Boolean(financeNavId) && id === financeNavId && isFinanceActive);

  // Compute gliding active lens slot index (0, 1, 3, or 4)
  let dockIndex = 0;
  let hasActiveLens = false;
  if (menuOpen) {
    dockIndex = 4;
    hasActiveLens = true;
  } else if (isSlotActive(slot0.id)) {
    dockIndex = 0;
    hasActiveLens = true;
  } else if (isSlotActive(slot1.id)) {
    dockIndex = 1;
    hasActiveLens = true;
  } else if (isSlotActive(slot3.id)) {
    dockIndex = 3;
    hasActiveLens = true;
  } else {
    // Off-dock screen (e.g. Leads, Penghuni, Token PLN, Profil) -> glide lens cleanly fades out
    dockIndex = 4;
    hasActiveLens = false;
  }

  const Slot0Icon = slot0.icon;
  const Slot1Icon = slot1.icon;
  const Slot3Icon = slot3.icon;

  // Profile Identity metadata for Control Center Card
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

  const roleBadge =
    currentRole === "owner" ? "Owner" : currentRole === "admin" ? "Admin" : "Staff";

  const handleDockNav = (tabId: string) => {
    triggerHaptic(6);
    setMenuOpen(false);
    onTabChange(tabId);
  };

  const hasBothWorkspaces = opsTiles.length > 0 && financeTiles.length > 0;
  const primarySectionTiles =
    hasBothWorkspaces && menuWorkspace === "finance" ? financeTiles : opsTiles;
  const primarySectionTitle =
    hasBothWorkspaces && menuWorkspace === "finance"
      ? "Keuangan & Audit"
      : "Operasional Kost";

  return (
    <>
      {/* Floating 5-Slot Liquid-Glass Bottom Dock (mobile-apps-nobee signature) */}
      <nav
        aria-label="Navigasi utama mobile"
        className={`app-mobile-nav md:hidden ${isHidden ? "is-hidden" : ""}`}
      >
        <div
          className="app-mobile-nav-inner"
          style={{ "--dock-index": dockIndex } as React.CSSProperties}
          data-has-active={hasActiveLens ? "true" : "false"}
        >
          {/* Slot 0 */}
          <button
            type="button"
            onClick={() => handleDockNav(slot0.id)}
            aria-current={!menuOpen && isSlotActive(slot0.id) ? "page" : undefined}
            className="app-dock-item"
          >
            <span className="app-dock-icon" aria-hidden="true">
              <Slot0Icon className="h-[19px] w-[19px]" strokeWidth={isSlotActive(slot0.id) ? 2.4 : 2} />
            </span>
            <span className="app-dock-label">{slot0.label}</span>
          </button>

          {/* Slot 1 */}
          <button
            type="button"
            onClick={() => handleDockNav(slot1.id)}
            aria-current={!menuOpen && isSlotActive(slot1.id) ? "page" : undefined}
            className="app-dock-item"
          >
            <span className="app-dock-icon" aria-hidden="true">
              <Slot1Icon className="h-[19px] w-[19px]" strokeWidth={isSlotActive(slot1.id) ? 2.4 : 2} />
            </span>
            <span className="app-dock-label">{slot1.label}</span>
          </button>

          {/* Slot 2 (Center): Raised Circular AI Concierge Orb (52x52px + 3.5px cutout ring) */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              setMenuOpen(false);
              onTabChange("ai-assistant");
            }}
            aria-label="Buka Kost AI Concierge"
            className="app-dock-item app-dock-add"
          >
            <span className="app-dock-icon" aria-hidden="true">
              <span
                className="pointer-events-none absolute inset-[-5px] rounded-full bg-[#D9FF43]/20 blur-sm"
                style={{ animation: "fabAuraPulse 3.2s ease-in-out infinite" }}
              />
              <span className="app-dock-orb-glyph relative z-10">
                <AiIcon size={23} />
              </span>
            </span>
            <span className="app-dock-label font-extrabold text-[var(--app-ink-strong)]">
              AI
            </span>
          </button>

          {/* Slot 3 */}
          <button
            type="button"
            onClick={() => handleDockNav(slot3.id)}
            aria-current={!menuOpen && isSlotActive(slot3.id) ? "page" : undefined}
            className="app-dock-item"
          >
            <span className="app-dock-icon" aria-hidden="true">
              <Slot3Icon className="h-[19px] w-[19px]" strokeWidth={isSlotActive(slot3.id) ? 2.4 : 2} />
            </span>
            <span className="app-dock-label">{slot3.label}</span>
          </button>

          {/* Slot 4: Control Center All-Menu Trigger (rotates 45deg when open) */}
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            data-open={menuOpen ? "true" : "false"}
            data-active={menuOpen || !hasActiveLens ? "true" : "false"}
            onClick={() => {
              triggerHaptic(6);
              setMenuOpen((prev) => !prev);
            }}
            className="app-dock-item app-dock-menu-trigger"
          >
            <span className="app-dock-icon" aria-hidden="true">
              <LayoutGrid className="h-[19px] w-[19px]" strokeWidth={menuOpen ? 2.4 : 2} />
            </span>
            <span className="app-dock-label">Menu</span>
          </button>
        </div>
      </nav>

      {/* Control Center Bottom Sheet (Native <dialog> swipe-dismissible) */}
      <Modal
        isOpen={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Control Center"
        description="Navigasi cepat seluruh modul operasional & keuangan."
        maxWidth="md"
      >
        <div className="space-y-4">
          {/* 1. Optional 2-Way Gliding Workspace Switcher */}
          {hasBothWorkspaces && (
            <SegmentedControl
              ariaLabel="Pilih grup menu"
              shape="rounded"
              fullWidth
              value={menuWorkspace}
              onChange={(val) => setMenuWorkspace(val)}
              options={[
                {
                  value: "ops",
                  label: "Operasional",
                  icon: <LayoutDashboard className="h-3.5 w-3.5" />,
                },
                {
                  value: "finance",
                  label: "Keuangan",
                  icon: <CircleDollarSign className="h-3.5 w-3.5" />,
                },
              ]}
            />
          )}

          {/* 2. Profile Identity Card (68px height, 48px circular avatar, pill + 30px chevron) */}
          <button
            type="button"
            onClick={() => handleDockNav("profile")}
            className="app-profile-card"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#0B0C0E] text-sm font-black text-[#D9FF43] border border-white/10 shadow-xs">
              {nameInitials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-sm font-extrabold text-[var(--app-ink-strong)]">
                  {displayName}
                </p>
                <span className="shrink-0 rounded-full bg-[#D9FF43] px-2 py-0.5 text-[10px] font-black text-[#0A0A0A]">
                  {roleBadge}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs font-medium text-[var(--app-ink-muted)]">
                {profile?.login_id ? `ID: ${profile.login_id}` : user?.email || "Kelola profil & keamanan akun"}
              </p>
            </div>
            <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-[var(--app-surface-subtle)] text-[var(--app-ink-muted)]">
              <ChevronRight className="h-4 w-4" />
            </span>
          </button>

          {/* 3. Primary 3-Column Control Center Tile Grid */}
          {primarySectionTiles.length > 0 && (
            <div>
              <p className="app-menu-section-title">{primarySectionTitle}</p>
              <div className="app-menu-grid">
                {primarySectionTiles.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-active={active ? "true" : "false"}
                      onClick={() => handleDockNav(item.id)}
                      className="app-menu-tile"
                    >
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                          active
                            ? "bg-[#0B0C0E] text-[#D9FF43]"
                            : "bg-[var(--app-surface-subtle)] text-[var(--app-ink-strong)]"
                        }`}
                      >
                        <Icon className="h-[18px] w-[18px]" />
                      </span>
                      <span className="w-full truncate text-[11.5px] font-extrabold leading-tight">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Secondary section if user only had one workspace, show finance/ops if not tabbed */}
          {!hasBothWorkspaces && financeTiles.length > 0 && (
            <div>
              <p className="app-menu-section-title">Keuangan & Audit</p>
              <div className="app-menu-grid">
                {financeTiles.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-active={active ? "true" : "false"}
                      onClick={() => handleDockNav(item.id)}
                      className="app-menu-tile"
                    >
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                          active
                            ? "bg-[#0B0C0E] text-[#D9FF43]"
                            : "bg-[var(--app-surface-subtle)] text-[var(--app-ink-strong)]"
                        }`}
                      >
                        <Icon className="h-[18px] w-[18px]" />
                      </span>
                      <span className="w-full truncate text-[11.5px] font-extrabold leading-tight">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. Settings & System Section */}
          {settingsTiles.length > 0 && (
            <div>
              <p className="app-menu-section-title">Pengaturan & Sistem</p>
              <div className="app-menu-grid">
                {settingsTiles.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-active={active ? "true" : "false"}
                      onClick={() => handleDockNav(item.id)}
                      className="app-menu-tile"
                    >
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                          active
                            ? "bg-[#0B0C0E] text-[#D9FF43]"
                            : "bg-[var(--app-surface-subtle)] text-[var(--app-ink-strong)]"
                        }`}
                      >
                        <Icon className="h-[18px] w-[18px]" />
                      </span>
                      <span className="w-full truncate text-[11.5px] font-extrabold leading-tight">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 5. Quick System Actions (Theme & Logout) */}
          {(onToggleTheme || onLogout) && (
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              {onToggleTheme && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(5);
                    onToggleTheme();
                  }}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs font-extrabold text-[var(--app-ink-strong)] transition-transform active:scale-95"
                >
                  {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                  <span>{theme === "dark" ? "Mode Terang" : "Mode Gelap"}</span>
                </button>
              )}
              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setMenuOpen(false);
                    onLogout();
                  }}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-rose-500/25 bg-rose-500/10 px-3 text-xs font-extrabold text-rose-600 dark:text-rose-400 transition-transform active:scale-95"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Keluar Akun</span>
                </button>
              )}
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
