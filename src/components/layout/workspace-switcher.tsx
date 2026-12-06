"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Building2,
  Check,
  ChevronDown,
  DoorClosed,
  Plus,
  Layers,
  MapPin,
  Ticket,
  Loader2,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { KostApiClient } from "@/lib/api-client";
import { Modal } from "@/components/ui/modal";
import { notify } from "@/lib/notify";
import { triggerHaptic } from "@/lib/fluid-motion";

interface WorkspaceSwitcherProps {
  onOpenAddBusiness: (tab: "owner" | "join") => void;
}

export function WorkspaceSwitcher({ onOpenAddBusiness }: WorkspaceSwitcherProps) {
  const {
    businesses = [],
    memberships = [],
    properties = [],
    activeBusiness = null,
    activeProperty = null,
    role,
    switchBusiness,
    switchProperty,
    refreshProfile,
  } = useAuth();

  const [isOpen, setIsOpen] = useState(false);
  const [isRoomModalOpen, setIsRoomModalOpen] = useState(false);
  const [roomName, setRoomName] = useState("");
  const [roomAddress, setRoomAddress] = useState("");
  const [roomCity, setRoomCity] = useState("Jakarta");
  const [starterCount, setStarterCount] = useState(4);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [isOpen]);

  const handleCreateKostRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomName.trim() || !roomAddress.trim()) {
      notify.error("Nama dan alamat Kost Room wajib diisi.");
      return;
    }
    setIsCreatingRoom(true);
    try {
      const created = await KostApiClient.createProperty({
        name: roomName.trim(),
        address: roomAddress.trim(),
        city: roomCity.trim() || "Jakarta",
        ...(starterCount > 0
          ? {
              initialRooms: {
                roomCount: starterCount,
                floors: 1,
                roomTypeName: "Standard AC",
                basePrice: 1500000,
              },
            }
          : {}),
      });
      setIsRoomModalOpen(false);
      setRoomName("");
      setRoomAddress("");
      await refreshProfile({
        businessId: activeBusiness?.id,
        propertyId: created.id,
      });
      notify.success(`Kost Room "${created.name}" berhasil ditambahkan!`);
    } catch (err: any) {
      notify.error(err?.message || "Gagal menambah Kost Room baru.");
    } finally {
      setIsCreatingRoom(false);
    }
  };

  const roleBadgeLabel =
    role === "owner" ? "Owner" : role === "admin" ? "Admin" : "Staff";

  return (
    <>
      <div ref={containerRef} className="relative min-w-0 max-w-full">
        <button
          type="button"
          onClick={() => {
            triggerHaptic(5);
            setIsOpen((prev) => !prev);
          }}
          aria-expanded={isOpen}
          aria-label="Pilih Bisnis atau Kost Room"
          className="flex min-w-0 max-w-full items-center gap-2 rounded-2xl px-2 py-1 text-left transition-colors hover:bg-[var(--app-surface-subtle)] active:scale-[0.985]"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <h1
                title={activeProperty?.name || "Kost Room"}
                className="app-display-title truncate text-[15px] font-black text-[var(--app-ink-strong)] sm:text-xl"
              >
                {activeProperty?.name || "Kost Room"}
              </h1>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[var(--app-ink-muted)] transition-transform duration-200 ${
                  isOpen ? "rotate-180" : ""
                }`}
              />
            </div>

            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--app-ink-muted)] truncate">
              <span className="truncate max-w-[140px] sm:max-w-[200px]">
                {activeBusiness?.name || "Workspace Bisnis"}
              </span>
              <span className="hidden sm:inline-flex items-center rounded-full bg-[#FFF0CE] border border-[#E6B85C] px-1.5 py-0.2 text-[10px] font-black text-[#382317] dark:bg-[#FFAD18]/20 dark:border-[#FFAD18]/40 dark:text-[#FFDA91]">
                {roleBadgeLabel}
              </span>
              {activeProperty?.city && (
                <span className="hidden lg:inline-flex items-center gap-0.5 text-[10px] opacity-80">
                  · <MapPin className="h-2.5 w-2.5" /> {activeProperty.city}
                </span>
              )}
            </div>
          </div>
        </button>

        {isOpen && (
          <div
            role="dialog"
            aria-label="Pengalih Bisnis dan Kost Room"
            className="app-command-popover fixed left-3 right-3 top-[4rem] z-50 origin-top rounded-[24px] p-3.5 sm:absolute sm:left-0 sm:right-auto sm:top-[calc(100%+8px)] sm:w-[21.25rem] sm:origin-top-left"
          >
            {/* Kost Rooms in active business */}
            <div className="mb-3">
              <div className="mb-1.5 flex items-center justify-between px-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-[var(--app-ink-muted)]">
                  Kost Room · {activeBusiness?.name || "Bisnis"}
                </span>
                <span className="text-[10px] font-bold text-[var(--app-ink-muted)] tabular-nums">
                  {properties.length} Room
                </span>
              </div>

              <div className="space-y-1 max-h-48 overflow-y-auto">
                {properties.map((prop) => {
                  const selected = prop.id === activeProperty?.id;
                  return (
                    <button
                      key={prop.id}
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        if (!selected) void switchProperty(prop.id);
                      }}
                      className={`flex w-full items-center justify-between gap-2.5 rounded-2xl px-3 py-2 text-left transition-colors ${
                        selected
                          ? "bg-gradient-to-r from-[#FFDA91] to-[#FFAD18] text-[#382317] shadow-xs"
                          : "hover:bg-[var(--app-surface-subtle)] text-[var(--app-ink-strong)]"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <DoorClosed className="h-4 w-4 shrink-0" />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-black">{prop.name}</p>
                          <p
                            className={`truncate text-[10px] ${
                              selected ? "opacity-80" : "text-[var(--app-ink-muted)]"
                            }`}
                          >
                            {prop.city || prop.address}
                          </p>
                        </div>
                      </div>
                      {selected && <Check className="h-4 w-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {role === "owner" && (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    setIsRoomModalOpen(true);
                  }}
                  className="mt-1.5 flex w-full items-center gap-2 rounded-2xl border border-dashed border-[var(--app-border)] px-3 py-2 text-xs font-bold text-[var(--app-ink-strong)] hover:bg-[var(--app-surface-subtle)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah Kost Room Cabang</span>
                </button>
              )}
            </div>

            {/* Businesses Switcher */}
            <div className="border-t border-[var(--app-border-soft)] pt-3">
              <p className="mb-1.5 px-2 text-[10px] font-black uppercase tracking-wider text-[var(--app-ink-muted)]">
                Organisasi Bisnis Saya ({businesses.length})
              </p>

              <div className="space-y-1 max-h-36 overflow-y-auto">
                {businesses.map((biz) => {
                  const isActiveBiz = biz.id === activeBusiness?.id;
                  const mem = memberships.find((m) => m.business_id === biz.id);
                  const memRole =
                    mem?.role === "owner" ? "Owner" : mem?.role === "admin" ? "Admin" : "Staff";
                  return (
                    <button
                      key={biz.id}
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        if (!isActiveBiz) void switchBusiness(biz.id);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left text-xs transition-colors ${
                        isActiveBiz
                          ? "bg-[var(--app-surface-subtle)] font-black text-[var(--app-ink-strong)]"
                          : "hover:bg-[var(--app-surface-subtle)] font-semibold text-[var(--app-ink-muted)]"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Layers className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{biz.name}</span>
                      </div>
                      <span className="shrink-0 rounded-full border border-[var(--app-border)] px-2 py-0.5 text-[10px] font-bold">
                        {memRole}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenAddBusiness("owner");
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--app-border)] px-2.5 py-2 text-[11px] font-bold text-[var(--app-ink-strong)] hover:bg-[var(--app-surface-subtle)]"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  <span>Bisnis Baru</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenAddBusiness("join");
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--app-border)] px-2.5 py-2 text-[11px] font-bold text-[var(--app-ink-strong)] hover:bg-[var(--app-surface-subtle)]"
                >
                  <Ticket className="h-3.5 w-3.5" />
                  <span>Gabung Kode</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <Modal
        isOpen={isRoomModalOpen}
        onClose={() => !isCreatingRoom && setIsRoomModalOpen(false)}
        title="Tambah Kost Room Baru"
        description={`Cabang baru di bawah ${activeBusiness?.name || "Bisnis Anda"}`}
      >
        <form onSubmit={handleCreateKostRoom} className="space-y-3.5">
          <div className="app-field">
            <label htmlFor="new-kost-room-name">Nama Kost Room *</label>
            <input
              id="new-kost-room-name"
              type="text"
              required
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              className="app-input"
              placeholder="Contoh: Kost Melati Kemang"
            />
          </div>

          <div className="app-field">
            <label htmlFor="new-kost-room-addr">Alamat Lengkap *</label>
            <input
              id="new-kost-room-addr"
              type="text"
              required
              value={roomAddress}
              onChange={(e) => setRoomAddress(e.target.value)}
              className="app-input"
              placeholder="Jl. Kemang Selatan No. 8"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="app-field">
              <label htmlFor="new-kost-room-city">Kota</label>
              <input
                id="new-kost-room-city"
                type="text"
                value={roomCity}
                onChange={(e) => setRoomCity(e.target.value)}
                className="app-input"
              />
            </div>
            <div className="app-field">
              <label htmlFor="new-kost-room-count">Kamar Awal (Opsional)</label>
              <input
                id="new-kost-room-count"
                type="number"
                min={0}
                max={40}
                value={starterCount}
                onChange={(e) => setStarterCount(Number(e.target.value))}
                className="app-input tabular-nums"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsRoomModalOpen(false)}
              className="rounded-full border border-[var(--app-border)] px-4 py-2 text-xs font-bold text-[var(--app-ink-muted)]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isCreatingRoom}
              className="flex items-center gap-1.5 rounded-full border border-[#EFA928] bg-gradient-to-r from-[#FFDA91] via-[#FFBD45] to-[#FFA51C] px-5 py-2 text-xs font-black text-[#382317] shadow-honey-glow disabled:opacity-60"
            >
              {isCreatingRoom ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              <span>Buat Kost Room</span>
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
