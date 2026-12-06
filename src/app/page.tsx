"use client";

import React, { useState, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import { UserRole } from "@/types";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { FINANCE_PAGES, type FinanceWorkspacePage } from "@/types/finance";
import { FinanceWorkspaceProvider } from "@/lib/finance-workspace-context";
import { useAuth } from "@/lib/auth-context";
import { hasPermission, getPermissionsForRole, ALL_PERMISSIONS } from "@/lib/permissions";
import { PullToRefresh } from "@/components/ui/pull-to-refresh";
import { KostApiClient } from "@/lib/api-client";
import { notify } from "@/lib/notify";
import { AlertCircle, LogOut, RefreshCw, Sparkles, Trash2 } from "lucide-react";

const ForcePasswordView = dynamic(
  () => import("@/components/auth/force-password-view").then((m) => m.ForcePasswordView),
  { ssr: false, loading: ViewLoadingFallback }
);
const OnboardingGateway = dynamic(
  () => import("@/components/onboarding/onboarding-gateway").then((m) => m.OnboardingGateway),
  { loading: ViewLoadingFallback }
);

function ViewLoadingFallback() {
  return (
    <div className="space-y-4 py-2" aria-busy="true" aria-label="Memuat tampilan">
      <div className="h-8 w-56 rounded-2xl bg-[var(--app-surface-subtle)] opacity-80" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="h-28 rounded-[22px] border border-[var(--app-border)] bg-[var(--app-surface)]" />
        <div className="h-28 rounded-[22px] border border-[var(--app-border)] bg-[var(--app-surface)]" />
        <div className="hidden h-28 rounded-[22px] border border-[var(--app-border)] bg-[var(--app-surface)] sm:block" />
        <div className="hidden h-28 rounded-[22px] border border-[var(--app-border)] bg-[var(--app-surface)] lg:block" />
      </div>
      <div className="h-64 rounded-[22px] border border-[var(--app-border)] bg-[var(--app-surface)]" />
    </div>
  );
}

const LoginForm = dynamic(
  () => import("@/components/auth/login-form").then((m) => m.LoginForm),
  { ssr: false }
);
const OwnerDashboardView = dynamic(
  () => import("@/components/owner/owner-dashboard-view").then((m) => m.OwnerDashboardView),
  { loading: ViewLoadingFallback }
);
const OwnerAuditView = dynamic(
  () => import("@/components/owner/owner-audit-view").then((m) => m.OwnerAuditView),
  { loading: ViewLoadingFallback }
);
const RoomsView = dynamic(
  () => import("@/components/rooms/rooms-view").then((m) => m.RoomsView),
  { loading: ViewLoadingFallback }
);
const RoomTypesView = dynamic(
  () => import("@/components/rooms/room-types-view").then((m) => m.RoomTypesView),
  { loading: ViewLoadingFallback }
);
const TenantsView = dynamic(
  () => import("@/components/tenants/tenants-view").then((m) => m.TenantsView),
  { loading: ViewLoadingFallback }
);
const ElectricityView = dynamic(
  () => import("@/components/electricity/electricity-view").then((m) => m.ElectricityView),
  { loading: ViewLoadingFallback }
);
const BillingView = dynamic(
  () => import("@/components/billing/billing-view").then((m) => m.BillingView),
  { loading: ViewLoadingFallback }
);
const AIAssistantView = dynamic(
  () => import("@/components/assistant/ai-assistant-view").then((m) => m.AIAssistantView),
  { loading: ViewLoadingFallback }
);
const FloatingAIChatbot = dynamic(
  () => import("@/components/assistant/floating-ai-chatbot").then((m) => m.FloatingAIChatbot),
  { ssr: false }
);
const ProfileView = dynamic(
  () => import("@/components/profile/profile-view").then((m) => m.ProfileView),
  { loading: ViewLoadingFallback }
);
const StaffManagementView = dynamic(
  () => import("@/components/staff/staff-management-view").then((m) => m.StaffManagementView),
  { loading: ViewLoadingFallback }
);
const FinanceWorkspace = dynamic(
  () => import("@/components/finance/finance-workspace").then((m) => m.FinanceWorkspace),
  { loading: ViewLoadingFallback }
);
const LeadsView = dynamic(
  () => import("@/components/leads/leads-view").then((m) => m.LeadsView),
  { loading: ViewLoadingFallback }
);
const PropertySettingsView = dynamic(
  () => import("@/components/property/property-settings-view").then((m) => m.PropertySettingsView),
  { loading: ViewLoadingFallback }
);

function syncColorSchemeDom(nextTheme: "dark" | "light") {
  document.documentElement.classList.toggle("dark", nextTheme === "dark");
  document.documentElement.style.colorScheme = nextTheme;
  const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
  if (colorSchemeMeta) {
    colorSchemeMeta.setAttribute("content", nextTheme);
  }
}

export default function HomePage() {
  const {
    user,
    profile,
    role,
    isLoading,
    authError,
    activeBusiness,
    activeProperty,
    needsOnboarding,
    mustChangePassword,
    isPasswordRecovery,
    refreshProfile,
    signOut,
  } = useAuth();
  const currentRole = (profile?.role || role || "admin") as UserRole;
  const isAuthenticated = !!user;

  const [activeTab, setActiveTab] = useState<string>("owner-dashboard");
  const [isAiChatOpen, setIsAiChatOpen] = useState<boolean>(false);
  const [assistantInitialPrompt, setAssistantInitialPrompt] = useState<string>("");
  const [isTabInitialized, setIsTabInitialized] = useState<boolean>(false);
  const [theme, setTheme] = useState<"dark" | "light">("light");
  const [extraOnboardingTab, setExtraOnboardingTab] = useState<"owner" | "join" | null>(null);
  const [isClearingDemo, setIsClearingDemo] = useState(false);
  const isFinancePage = FINANCE_PAGES.some(page => page.id === activeTab) || activeTab === "expenses";

  useEffect(() => {
    let savedTheme: string | null = null;
    try { savedTheme = localStorage.getItem("beekost_theme"); } catch { /* Keep the default theme if storage is unavailable. */ }
    const initialTheme = savedTheme === "dark" ? "dark" : "light";
    setTheme(initialTheme);
    syncColorSchemeDom(initialTheme);

    const handleStorageThemeSync = (e: StorageEvent) => {
      if (e.key === "beekost_theme" && (e.newValue === "light" || e.newValue === "dark")) {
        setTheme(e.newValue);
        syncColorSchemeDom(e.newValue);
      }
    };
    window.addEventListener("storage", handleStorageThemeSync);
    return () => window.removeEventListener("storage", handleStorageThemeSync);
  }, []);

  const toggleTheme = useCallback(() => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    syncColorSchemeDom(nextTheme);
    try { localStorage.setItem("beekost_theme", nextTheme); } catch { /* Apply the selected theme for this session if storage is unavailable. */ }
  }, [theme]);

  useEffect(() => {
    // Prevent non-Error Event objects from bubbling to Next.js dev overlay
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      if (
        event.reason instanceof Event ||
        (event.reason && typeof event.reason === "object" && !("stack" in event.reason) && !("message" in event.reason))
      ) {
        event.preventDefault();
      }
    };
    window.addEventListener("unhandledrejection", handleUnhandledRejection);

    return () => {
      window.removeEventListener("unhandledrejection", handleUnhandledRejection);
    };
  }, []);

  // Helper untuk menentukan tab default sesuai izin role
  const getDefaultTab = useCallback((userRole: UserRole, userPerms?: string[]) => {
    if (hasPermission(userRole, "owner-dashboard", userPerms)) return "owner-dashboard";
    if (hasPermission(userRole, "rooms", userPerms)) return "rooms";
    const allowed = getPermissionsForRole(userRole, userPerms);
    return allowed[0] || "profile";
  }, []);

  // Navigasi tab dengan persistensi ke URL hash & LocalStorage
  const handleNavigateTab = useCallback((tab: string, prompt?: string) => {
    // Menu AI Chatbot sekarang menjadi pop-up di pojok kanan bawah agar pengguna bisa membuka menu lain sambil chat
    if (tab === "ai-assistant") {
      setIsAiChatOpen((prev) => !prev);
      if (prompt) {
        setAssistantInitialPrompt(prompt);
      }
      return;
    }

    if (!tab || typeof tab !== "string" || !ALL_PERMISSIONS.includes(tab)) return;
    if (prompt) {
      setAssistantInitialPrompt(prompt);
    }
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("kost_active_tab", tab);
        if (window.location.hash !== `#${tab}`) {
          window.history.replaceState(null, "", `#${tab}`);
        }
      } catch {}
    }
  }, []);

  // 1. Inisialisasi tab saat pertama kali render di browser (baca URL pathname / hash / search / localStorage)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const rawPath = window.location.pathname.replace(/^\/+/, "").split("/")[0].trim();
    const hash = window.location.hash.replace("#", "").trim();
    const queryTab = new URLSearchParams(window.location.search).get("tab")?.trim();
    const localTab = localStorage.getItem("kost_active_tab")?.trim();

    const candidateTab = [rawPath, hash, queryTab, localTab].find(
      (t) => t && ALL_PERMISSIONS.includes(t)
    );

    if (candidateTab === "ai-assistant") {
      setActiveTab("owner-dashboard");
      setIsAiChatOpen(true);
    } else if (candidateTab) {
      setActiveTab(candidateTab);
    }
    setIsTabInitialized(true);
  }, []);

  // 2. Validasi izin akses tab saat autentikasi & profil termuat
  // CATATAN: Jangan mereset tab jika tab yang sedang aktif diizinkan untuk role ini!
  useEffect(() => {
    if (!isAuthenticated || !isTabInitialized) return;

    // Cek apakah tab saat ini diizinkan
    const isAllowed = hasPermission(currentRole, activeTab, profile?.permissions);

    if (isAllowed) {
      // Tab saat ini sah & diizinkan, sinkronkan ke URL & storage
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("kost_active_tab", activeTab);
          if (window.location.hash !== `#${activeTab}`) {
            window.history.replaceState(null, "", `#${activeTab}`);
          }
        } catch {}
      }
    } else {
      // Tab saat ini tidak diizinkan untuk role ini, alihkan ke default tab yang diizinkan
      const fallbackTab = getDefaultTab(currentRole, profile?.permissions);
      handleNavigateTab(fallbackTab);
    }
  }, [isAuthenticated, isTabInitialized, currentRole, profile?.permissions, activeTab, getDefaultTab, handleNavigateTab]);

  // 3. Listener perubahan URL hash / browser back & forward (popstate & hashchange)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleLocationChange = () => {
      const rawPath = window.location.pathname.replace(/^\/+/, "").split("/")[0].trim();
      const hash = window.location.hash.replace("#", "").trim();
      const candidate = (rawPath && ALL_PERMISSIONS.includes(rawPath)) ? rawPath : hash;

      if (candidate && ALL_PERMISSIONS.includes(candidate) && hasPermission(currentRole, candidate, profile?.permissions)) {
        setActiveTab(candidate);
        try {
          localStorage.setItem("kost_active_tab", candidate);
        } catch {}
      }
    };

    window.addEventListener("hashchange", handleLocationChange);
    window.addEventListener("popstate", handleLocationChange);
    return () => {
      window.removeEventListener("hashchange", handleLocationChange);
      window.removeEventListener("popstate", handleLocationChange);
    };
  }, [currentRole, profile?.permissions]);

  const handleLogout = async () => {
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem("kost_active_tab");
        window.history.replaceState(null, "", window.location.pathname);
      } catch {}
    }
    await signOut();
  };

  const handleCreateLeaseForRoom = (roomId: string) => {
    handleNavigateTab("tenants");
  };

  const handleOpenElectricityForRoom = (roomId: string) => {
    handleNavigateTab("electricity");
  };

  const handlePullRefresh = useCallback(async () => {
    try {
      await refreshProfile();
    } catch {}
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("kost_workspace_changed"));
    }
  }, [refreshProfile]);

  const handleClearDemo = async () => {
    if (!activeProperty) return;
    const confirmed = await notify.confirm({
      title: "Hapus Data Contoh (Demo)?",
      message: `Seluruh kamar, penghuni, tagihan, dan transaksi contoh di "${activeProperty.name}" akan dihapus sehingga Kost Room Anda siap diisi data asli.`,
      confirmText: "Bersihkan Sekarang",
      cancelText: "Batal",
      variant: "warning",
    });
    if (!confirmed) return;

    setIsClearingDemo(true);
    try {
      await KostApiClient.clearPropertyDemoData(activeProperty.id);
      await refreshProfile({ businessId: activeBusiness?.id, propertyId: activeProperty.id });
      notify.success("Data Demo Dihapus", "Kost Room Anda kini kosong dan siap diisi data asli.");
    } catch (err: any) {
      notify.error("Gagal Membersihkan Demo", err?.message || "Gagal membersihkan data contoh.");
    } finally {
      setIsClearingDemo(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-[100dvh] bg-[var(--app-canvas)] p-6">
        <div className="mx-auto max-w-5xl">
          <ViewLoadingFallback />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginForm theme={theme} onToggleTheme={toggleTheme} />;
  }

  if (isPasswordRecovery) {
    return <ForcePasswordView mode="recovery" theme={theme} onToggleTheme={toggleTheme} />;
  }

  if (mustChangePassword) {
    return <ForcePasswordView mode="force" theme={theme} onToggleTheme={toggleTheme} />;
  }

  if (needsOnboarding) {
    return <OnboardingGateway />;
  }

  if (extraOnboardingTab) {
    return (
      <OnboardingGateway
        initialTab={extraOnboardingTab}
        allowDismiss
        onDismiss={() => setExtraOnboardingTab(null)}
      />
    );
  }

  if (authError && !activeProperty) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[var(--app-canvas)] p-4">
        <div className="app-surface-card w-full max-w-md rounded-[28px] p-6 text-center space-y-4">
          <img
            src="/mascots/beekost-wave.webp"
            alt=""
            aria-hidden="true"
            className="animate-bee-float mx-auto h-20 w-20 object-contain"
          />
          <h2 className="text-lg font-black text-[var(--app-ink-strong)]">
            Workspace Cloud Belum Siap
          </h2>
          <p className="text-xs text-[var(--app-ink-muted)] leading-relaxed">{authError}</p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void refreshProfile()}
              className="flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#EFA928] bg-gradient-to-r from-[#FFDA91] via-[#FFBD45] to-[#FFA51C] px-5 py-2 text-xs font-black text-[#382317] shadow-honey-glow"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Coba Lagi</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex min-h-[44px] items-center gap-1.5 rounded-full border border-[var(--app-border)] bg-[var(--app-surface)] px-4 py-2 text-xs font-bold text-[var(--app-ink-muted)]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const workspaceScopeKey = `${activeBusiness?.id || "biz"}:${activeProperty?.id || "prop"}`;

  return (
    <FinanceWorkspaceProvider>
    <div data-finance-theme={theme} className={`app-shell flex min-h-[100dvh] min-w-0 flex-col bg-[var(--app-canvas)] text-[var(--app-ink)] transition-colors ${theme === "dark" ? "dark" : ""} ${isFinancePage ? "finance-shell" : ""}`}>
      {/* Top Translucent Sticky Chrome */}
      <Header
        currentRole={currentRole}
        activeTab={activeTab}
        onTabChange={handleNavigateTab}
        onLogout={handleLogout}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenAddBusiness={(mode) => setExtraOnboardingTab(mode)}
      />

      {/* Mobile Pull-to-Refresh Capsule */}
      <PullToRefresh onRefresh={handlePullRefresh} disabled={isAiChatOpen} />

      {/* Main Container */}
      <div className="min-w-0 flex-1 px-2.5 pb-6 sm:px-6">
        {/* Desktop Floating Slim Dock (Fixed in view) */}
        <Sidebar
          currentRole={currentRole}
          activeTab={activeTab}
          onTabChange={handleNavigateTab}
        />

        {/* Content Area with balanced offset for fixed desktop dock */}
        <main className="app-main min-w-0 rounded-3xl px-1.5 pt-4 pb-28 sm:px-6 sm:pt-5 sm:pb-28 md:pb-10 md:pl-[5.75rem] lg:px-8 lg:pl-[6.25rem]">
          <div key={workspaceScopeKey} className="mx-auto min-w-0 max-w-[82rem]">
            {activeProperty?.demo_mode && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[#E6B85C] bg-[#FFF0CE] px-4 py-3 text-xs sm:text-[0.8125rem] dark:border-[#FFAD18]/35 dark:bg-[#FFAD18]/15">
                <div className="flex items-center gap-2 text-[var(--app-ink-strong)]">
                  <Sparkles className="h-4 w-4 shrink-0 text-[#B45D0E] dark:text-[#FFAD18]" />
                  <span>
                    <strong>Mode Data Contoh:</strong> Kost Room <strong>{activeProperty.name}</strong> berisi data simulasi yang bisa Anda edit atau bersihkan kapan saja.
                  </span>
                </div>
                {currentRole === "owner" && (
                  <button
                    type="button"
                    disabled={isClearingDemo}
                    onClick={handleClearDemo}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#3A2419] px-3 py-1.5 text-[11px] font-black text-[#FFDA91] disabled:opacity-60 dark:bg-[#FFAD18] dark:text-[#382317]"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>{isClearingDemo ? "Membersihkan..." : "Hapus Data Contoh"}</span>
                  </button>
                )}
              </div>
            )}

            {isFinancePage && <FinanceWorkspace page={activeTab as FinanceWorkspacePage} onNavigate={handleNavigateTab} />}
            {activeTab === "owner-dashboard" && (
              <OwnerDashboardView onNavigateTab={handleNavigateTab} />
            )}
            {activeTab === "ai-assistant" && (
              <AIAssistantView
                initialPrompt={assistantInitialPrompt}
                onNavigateTab={handleNavigateTab}
                onClearInitialPrompt={() => setAssistantInitialPrompt("")}
              />
            )}
            {activeTab === "staff-management" && (
              <StaffManagementView
                currentRole={currentRole}
                onNavigateTab={handleNavigateTab}
              />
            )}
            {activeTab === "profile" && (
              <ProfileView
                currentRole={currentRole}
                onNavigateTab={handleNavigateTab}
                onLogout={handleLogout}
              />
            )}
            {activeTab === "owner-audit" && <OwnerAuditView />}
            {activeTab === "rooms" && (
              <RoomsView
                onCreateLeaseForRoom={handleCreateLeaseForRoom}
                onOpenElectricityForRoom={handleOpenElectricityForRoom}
                onNavigateTab={handleNavigateTab}
              />
            )}
            {activeTab === "room-types" && (
              <RoomTypesView
                currentRole={currentRole}
                onNavigateTab={handleNavigateTab}
              />
            )}
            {activeTab === "tenants" && <TenantsView />}
            {activeTab === "leads" && <LeadsView currentRole={currentRole} />}
            {activeTab === "electricity" && <ElectricityView />}
            {activeTab === "billing" && <BillingView />}
            {activeTab === "property-settings" && (
              <PropertySettingsView currentRole={currentRole} />
            )}
          </div>
        </main>
      </div>

      {/* Mobile Floating 5-Slot Liquid-Glass Dock & Control Center */}
      <MobileNav
        currentRole={currentRole}
        activeTab={activeTab}
        onTabChange={handleNavigateTab}
        isHidden={isAiChatOpen}
        theme={theme}
        onToggleTheme={toggleTheme}
        onLogout={handleLogout}
      />

      {/* Floating AI Chatbot Pop-up di Pojok Kanan Bawah */}
      <FloatingAIChatbot
        isOpen={isAiChatOpen}
        onToggle={() => setIsAiChatOpen((prev) => !prev)}
        onClose={() => setIsAiChatOpen(false)}
        initialPrompt={assistantInitialPrompt}
        onClearInitialPrompt={() => setAssistantInitialPrompt("")}
        onNavigateTab={handleNavigateTab}
      />
    </div>
    </FinanceWorkspaceProvider>
  );
}
