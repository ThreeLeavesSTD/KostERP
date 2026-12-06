"use client";

import React, { useState } from "react";
import {
  Building2,
  DoorClosed,
  Users,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Ticket,
  LogOut,
  Loader2,
  MapPin,
  Phone,
  ShieldCheck,
  X,
} from "lucide-react";
import { KostApiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { SegmentedControl } from "@/components/ui/segmented-control";

interface OnboardingGatewayProps {
  initialTab?: "owner" | "join";
  allowDismiss?: boolean;
  onDismiss?: () => void;
}

export function OnboardingGateway({
  initialTab = "owner",
  allowDismiss = false,
  onDismiss,
}: OnboardingGatewayProps) {
  const { user, profile, signOut, refreshProfile } = useAuth();
  const [tab, setTab] = useState<"owner" | "join">(initialTab);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Owner setup fields
  const [businessName, setBusinessName] = useState("");
  const [roomName, setRoomName] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Jakarta");
  const [phone, setPhone] = useState("");
  const [setupStarterRooms, setSetupStarterRooms] = useState(true);
  const [roomCount, setRoomCount] = useState(6);
  const [floors, setFloors] = useState(2);
  const [roomTypeName, setRoomTypeName] = useState("Standard AC");
  const [basePrice, setBasePrice] = useState(1500000);

  // Join by invitation code fields
  const [inviteCode, setInviteCode] = useState("");
  const [displayName, setDisplayName] = useState(
    profile?.full_name || (user?.user_metadata?.full_name as string) || ""
  );
  const [invitePreview, setInvitePreview] = useState<{
    business: { id: string; name: string };
    role: string;
    role_name: string;
    properties: Array<{ id: string; name: string; city: string }>;
  } | null>(null);
  const [isCheckingInvite, setIsCheckingInvite] = useState(false);

  const handleCreateOwnerWorkspace = async (useDemoData: boolean) => {
    setError("");
    if (!businessName.trim() || !roomName.trim() || !address.trim()) {
      setError("Nama bisnis, nama Kost Room pertama, dan alamat wajib diisi.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        businessName: businessName.trim(),
        roomName: roomName.trim(),
        address: address.trim(),
        city: city.trim() || "Jakarta",
        phone: phone.trim() || undefined,
        useDemoData,
        initialRooms:
          !useDemoData && setupStarterRooms && roomCount > 0
            ? {
                roomCount: Number(roomCount),
                floors: Number(floors) || 1,
                roomTypeName: roomTypeName.trim() || "Standard AC",
                basePrice: Number(basePrice) || 1500000,
              }
            : undefined,
      };

      const res = allowDismiss
        ? await KostApiClient.createBusiness(payload)
        : await KostApiClient.onboardOwner(payload);

      await refreshProfile({
        businessId: res.business.id,
        propertyId: res.property.id,
      });
      onDismiss?.();
    } catch (err: any) {
      setError(err?.message || "Gagal menyiapkan Bisnis & Kost Room.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePreviewInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInvitePreview(null);
    if (!inviteCode.trim()) {
      setError("Masukkan kode undangan dari Owner terlebih dahulu.");
      return;
    }

    setIsCheckingInvite(true);
    try {
      const preview = await KostApiClient.previewInvitation(inviteCode.trim());
      setInvitePreview(preview);
    } catch (err: any) {
      setError(err?.message || "Kode undangan tidak valid atau kedaluwarsa.");
    } finally {
      setIsCheckingInvite(false);
    }
  };

  const handleClaimInvite = async () => {
    setError("");
    setIsSubmitting(true);
    try {
      const res = await KostApiClient.joinByInvitation(
        inviteCode.trim(),
        displayName.trim() || undefined
      );
      await refreshProfile({ businessId: res.business_id });
      onDismiss?.();
    } catch (err: any) {
      setError(err?.message || "Gagal bergabung ke bisnis.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--app-canvas)] px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-2xl">
        {/* Top Identity Strip */}
        <div className="mb-5 flex items-center justify-between gap-3 rounded-[20px] border border-[var(--app-border)] bg-[var(--app-surface)] px-4 py-3 shadow-spatial">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/mascots/beekost-icon.png"
              alt="BeeKost"
              className="h-9 w-9 shrink-0 rounded-[11px] object-cover ring-1 ring-[var(--app-border)]"
            />
            <div className="min-w-0">
              <p className="text-xs font-black text-[var(--app-ink-strong)] truncate">
                {user?.email || profile?.full_name || "Akun Baru"}
              </p>
              <p className="text-[11px] font-medium text-[var(--app-ink-muted)]">
                BeeKost Cloud · Multi-Tenant Workspace Setup
              </p>
            </div>
          </div>

          {allowDismiss && onDismiss ? (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Tutup setup"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--app-border)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink-strong)]"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => signOut()}
              className="flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--app-border)] px-3 text-xs font-bold text-[var(--app-ink-muted)] hover:text-rose-500"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar</span>
            </button>
          )}
        </div>

        {/* Flagship Onboarding Card */}
        <div className="app-surface-card rounded-[28px] p-5 sm:p-8">
          <div className="mb-6 flex flex-col items-center gap-4 text-center sm:flex-row sm:items-center sm:justify-between sm:text-left">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6B85C] bg-[#FFF0CE] px-3 py-1 text-[11px] font-black text-[#382317] dark:border-[#FFAD18]/40 dark:bg-[#FFAD18]/20 dark:text-[#FFDA91]">
                <Sparkles className="h-3.5 w-3.5 text-[#F98419] dark:text-[#FFAD18]" />
                SETUP WORKSPACE BEEKOST
              </span>
              <h1 className="app-display-title mt-3 text-2xl sm:text-3xl font-black text-[var(--app-ink-strong)]">
                Pilih Peran Bisnis Kost Anda
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm font-medium text-[var(--app-ink-muted)]">
                Mulai bisnis & buat Kost Room sendiri sebagai Owner, atau gabung sebagai Admin / Staff.
              </p>
            </div>
            <img
              src={tab === "owner" ? "/mascots/beekost-wave.webp" : "/mascots/beekost-checklist.png"}
              alt=""
              aria-hidden="true"
              className="animate-bee-float h-24 w-24 shrink-0 object-contain drop-shadow-[0_10px_18px_rgba(145,86,16,0.18)]"
            />
          </div>

          <div className="mb-6">
            <SegmentedControl<"owner" | "join">
              ariaLabel="Pilih cara setup akun"
              shape="rounded"
              tone="surface"
              fullWidth
              value={tab}
              onChange={(next) => {
                setTab(next);
                setError("");
              }}
              options={[
                { value: "owner", label: "Buat Bisnis Kost (Owner)" },
                { value: "join", label: "Gabung Tim (Admin / Staff)" },
              ]}
            />
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-[16px] border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs font-semibold text-rose-700 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          {tab === "owner" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="app-field">
                  <label htmlFor="onb-biz-name">Nama Organisasi / Grup Kost *</label>
                  <input
                    id="onb-biz-name"
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    className="app-input"
                    placeholder="Contoh: Berkah Kost Group"
                  />
                </div>
                <div className="app-field">
                  <label htmlFor="onb-room-name">Nama Kost Room Pertama *</label>
                  <input
                    id="onb-room-name"
                    type="text"
                    required
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    className="app-input"
                    placeholder="Contoh: Kost Putri Depok"
                  />
                </div>
              </div>

              <div className="app-field">
                <label htmlFor="onb-address">Alamat Lengkap Kost Room *</label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                    <MapPin className="h-4 w-4 text-[var(--app-ink-muted)]" />
                  </div>
                  <input
                    id="onb-address"
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="app-input pl-10"
                    placeholder="Jl. Margonda Raya No. 12..."
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="app-field">
                  <label htmlFor="onb-city">Kota</label>
                  <input
                    id="onb-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="app-input"
                    placeholder="Jakarta / Depok / Bandung"
                  />
                </div>
                <div className="app-field">
                  <label htmlFor="onb-phone">No. WhatsApp Bisnis</label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                      <Phone className="h-4 w-4 text-[var(--app-ink-muted)]" />
                    </div>
                    <input
                      id="onb-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="app-input pl-10 tabular-nums"
                      placeholder="081234567890"
                    />
                  </div>
                </div>
              </div>

              {/* Starter Rooms Generator */}
              <div className="rounded-[20px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-4">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <DoorClosed className="h-4 w-4 text-[var(--app-ink-strong)]" />
                    <div>
                      <p className="text-xs font-black text-[var(--app-ink-strong)]">
                        Generate Unit Kamar Awal (Untuk Kost Kosong)
                      </p>
                      <p className="text-[11px] text-[var(--app-ink-muted)]">
                        Otomatis membuat tipe & nomor kamar (101, 102, dst.) di Kost Room pertama
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={setupStarterRooms}
                    onChange={(e) => setSetupStarterRooms(e.target.checked)}
                    className="h-4 w-4 accent-[#F98419] dark:accent-[#FFAD18]"
                  />
                </label>

                {setupStarterRooms && (
                  <div className="mt-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5 border-t border-[var(--app-border-soft)] pt-3.5">
                    <div className="app-field">
                      <label htmlFor="onb-rcount">Jumlah Kamar</label>
                      <input
                        id="onb-rcount"
                        type="number"
                        min={1}
                        max={40}
                        value={roomCount}
                        onChange={(e) => setRoomCount(Number(e.target.value))}
                        className="app-input tabular-nums"
                      />
                    </div>
                    <div className="app-field">
                      <label htmlFor="onb-floors">Lantai</label>
                      <input
                        id="onb-floors"
                        type="number"
                        min={1}
                        max={10}
                        value={floors}
                        onChange={(e) => setFloors(Number(e.target.value))}
                        className="app-input tabular-nums"
                      />
                    </div>
                    <div className="app-field">
                      <label htmlFor="onb-rtype">Tipe Default</label>
                      <input
                        id="onb-rtype"
                        type="text"
                        value={roomTypeName}
                        onChange={(e) => setRoomTypeName(e.target.value)}
                        className="app-input"
                      />
                    </div>
                    <div className="app-field">
                      <label htmlFor="onb-price">Tarif / Bln (Rp)</label>
                      <input
                        id="onb-price"
                        type="number"
                        min={0}
                        step={50000}
                        value={basePrice}
                        onChange={(e) => setBasePrice(Number(e.target.value))}
                        className="app-input tabular-nums"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Dual Setup Actions ala RAPZEUZ OS */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleCreateOwnerWorkspace(false)}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#EFA928] bg-gradient-to-r from-[#FFDA91] via-[#FFBD45] to-[#FFA51C] px-5 py-3 text-sm font-black text-[#382317] shadow-honey-glow transition-transform active:scale-[0.98] disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowRight className="h-4 w-4" />
                  )}
                  <span>Mulai Kost Room Kosong</span>
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleCreateOwnerWorkspace(true)}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[var(--app-border)] bg-[var(--app-surface)] px-5 py-3 text-sm font-bold text-[var(--app-ink-strong)] transition-transform hover:bg-[var(--app-surface-subtle)] active:scale-[0.98] disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4 text-[#B45D0E] dark:text-[#FFAD18]" />
                  <span>Isi Data Contoh (Mode Demo)</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <form onSubmit={handlePreviewInvite} className="space-y-3.5">
                <div className="app-field">
                  <label htmlFor="join-code">Kode Undangan Bisnis dari Owner</label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                        <Ticket className="h-4 w-4 text-[var(--app-ink-muted)]" />
                      </div>
                      <input
                        id="join-code"
                        type="text"
                        required
                        value={inviteCode}
                        onChange={(e) => {
                          setInviteCode(e.target.value.toUpperCase());
                          setInvitePreview(null);
                        }}
                        className="app-input pl-10 font-mono uppercase tracking-wider"
                        placeholder="KOST-XXXX-XXXX"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isCheckingInvite || !inviteCode.trim()}
                      className="min-h-[46px] shrink-0 rounded-[16px] bg-[#3A2419] px-4 text-xs font-black text-[#FFF8ED] dark:bg-[#FFAD18] dark:text-[#382317] disabled:opacity-50"
                    >
                      {isCheckingInvite ? "Cek..." : "Cek Kode"}
                    </button>
                  </div>
                </div>

                <div className="app-field">
                  <label htmlFor="join-name">Nama Tampilan di Tim</label>
                  <input
                    id="join-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="app-input"
                    placeholder="Nama lengkap Anda"
                  />
                </div>
              </form>

              {invitePreview && (
                <div className="rounded-[20px] border border-[#397A54]/30 bg-[#397A54]/10 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-[#2D6A38] dark:text-[#7CE0A3]">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Undangan Valid
                      </span>
                      <h3 className="text-base font-black text-[var(--app-ink-strong)] mt-0.5">
                        {invitePreview.business.name}
                      </h3>
                    </div>
                    <span className="rounded-full bg-[#3A2419] px-3 py-1 text-xs font-black text-[#FFDA91] dark:bg-[#FFAD18] dark:text-[#382317]">
                      Role: {invitePreview.role_name}
                    </span>
                  </div>

                  <div className="text-xs text-[var(--app-ink-muted)]">
                    <span className="font-bold text-[var(--app-ink-strong)]">Akses Kost Room: </span>
                    {invitePreview.properties.length > 0
                      ? invitePreview.properties.map((p) => p.name).join(", ")
                      : "Semua Kost Room bisnis"}
                  </div>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleClaimInvite}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#EFA928] bg-gradient-to-r from-[#FFDA91] via-[#FFBD45] to-[#FFA51C] px-5 py-3 text-sm font-black text-[#382317] shadow-honey-glow transition-transform active:scale-[0.98]"
                  >
                    {isSubmitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    <span>Gabung Sekarang</span>
                  </button>
                </div>
              )}

              <div className="rounded-[16px] border border-[var(--app-border-soft)] bg-[var(--app-surface-subtle)] p-3.5 text-xs text-[var(--app-ink-muted)] leading-relaxed">
                <p className="flex items-center gap-1.5 font-bold text-[var(--app-ink-strong)] mb-1">
                  <Users className="h-3.5 w-3.5" />
                  Cara Mendapatkan Kode Undangan:
                </p>
                <p>
                  Minta Owner bisnis membuka menu <strong>Karyawan & Role → Kode Undangan</strong>, pilih peran (Admin / Staff) serta Kost Room yang boleh Anda akses, lalu masukkan kodenya di sini.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
