"use client";

import React, { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import {
  Layers,
  Plus,
  Edit2,
  Trash2,
  Globe,
  DoorClosed,
  Maximize2,
  CheckCircle2,
  Sparkles,
  Image as ImageIcon,
  ShieldAlert,
} from "lucide-react";
import { RoomType, UserRole } from "@/types";
import { KostApiClient } from "@/lib/api-client";
import { formatRupiah } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { CommandPopover } from "@/components/ui/command-popover";
import { triggerHaptic } from "@/lib/fluid-motion";

const RoomTypeModal = dynamic(
  () => import("./room-type-modal").then((m) => m.RoomTypeModal),
  { ssr: false }
);

interface RoomTypesViewProps {
  currentRole?: UserRole;
  onNavigateTab?: (tab: string) => void;
}

export function RoomTypesView({ currentRole, onNavigateTab }: RoomTypesViewProps) {
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTypeToEdit, setSelectedTypeToEdit] = useState<RoomType | null>(null);

  const loadData = async () => {
    try {
      const data = await KostApiClient.getRoomTypes();
      setRoomTypes(data);
    } catch (err) {
      console.error("Gagal memuat tipe kamar:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();

    const handleWorkspaceRefresh = () => {
      loadData();
    };
    window.addEventListener("kost_workspace_changed", handleWorkspaceRefresh);
    window.addEventListener("kost_storage_change", handleWorkspaceRefresh);
    return () => {
      window.removeEventListener("kost_workspace_changed", handleWorkspaceRefresh);
      window.removeEventListener("kost_storage_change", handleWorkspaceRefresh);
    };
  }, []);

  const handleOpenAdd = () => {
    setSelectedTypeToEdit(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (rt: RoomType) => {
    setSelectedTypeToEdit(rt);
    setIsModalOpen(true);
  };

  const handleDelete = async (rt: RoomType) => {
    if (rt.total_rooms && rt.total_rooms > 0) {
      notify.alert({
        title: "Kategori Memiliki Unit Terhubung",
        message: `Kategori "${rt.name}" saat ini masih terhubung ke ${rt.total_rooms} unit kamar. Ubah tipe kamar unit tersebut terlebih dahulu sebelum menghapus kategori ini.`,
        variant: "warning",
      });
      return;
    }

    const ok = await notify.confirmDelete({
      title: "Hapus Tipe Kamar",
      itemName: rt.name,
      itemType: "Kategori Kamar",
      itemDetails: `${formatRupiah(rt.base_price)}/bln ${rt.room_size ? `• ${rt.room_size}` : ""}`,
      message: `Apakah Anda yakin ingin menghapus kategori "${rt.name}"? Tipe ini tidak akan tampil lagi di landing page publik.`,
      warningNote: "Data showcase dan konfigurasi harga acuan kategori ini akan dihapus.",
      confirmText: "Hapus Kategori",
      cancelText: "Batal",
    });

    if (ok) {
      try {
        await KostApiClient.deleteRoomType(rt.id);
        notify.success("Tipe Kamar Dihapus", `Kategori "${rt.name}" berhasil dihapus.`);
        loadData();
      } catch (err: any) {
        notify.alert({
          title: "Gagal Menghapus",
          message: err.message || "Terjadi kesalahan saat menghapus tipe kamar.",
          variant: "danger",
        });
      }
    }
  };

  const totalTypes = roomTypes.length;
  const totalUnits = roomTypes.reduce((acc, curr) => acc + (curr.total_rooms || 0), 0);
  const totalAvailable = roomTypes.reduce((acc, curr) => acc + (curr.available_rooms || 0), 0);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header Utama */}
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="app-page-title">
              Kategori & Showcase
            </h2>
            <span className="app-count-pill">
              Landing Sync
            </span>
          </div>
          <p className="app-page-subtitle mt-1 max-w-2xl">
            Kelola jenis kamar, tarif acuan, fasilitas standar, deskripsi publik, dan galeri foto landing page.
          </p>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto shrink-0">
          <Button
            onClick={() => {
              triggerHaptic(6);
              handleOpenAdd();
            }}
            variant="honey"
            className="flex-1 sm:flex-none gap-2 text-xs font-black shadow-honey-glow"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Tipe Kamar</span>
          </Button>

          {onNavigateTab && (
            <div className="sm:hidden shrink-0">
              <CommandPopover
                triggerLabel="Navigasi kamar"
                items={[
                  {
                    id: "rooms",
                    title: `Lihat Unit Kamar (${totalUnits})`,
                    subtitle: "Kelola ketersediaan per nomor unit",
                    icon: <DoorClosed className="h-4 w-4" />,
                    onSelect: () => onNavigateTab("rooms"),
                  },
                ]}
              />
            </div>
          )}
        </div>
      </div>

      {/* Gliding Sub-Navigation Switcher between Units and Showcase Categories */}
      {onNavigateTab && (
        <SegmentedControl
          ariaLabel="Mode tampilan kamar"
          shape="rounded"
          tone="surface"
          value="room-types"
          onChange={(val) => {
            if (val === "rooms") onNavigateTab("rooms");
          }}
          className="sm:max-w-md"
          options={[
            {
              value: "rooms",
              label: "Unit Kamar",
              badge: totalUnits,
              icon: <DoorClosed className="h-3.5 w-3.5" />,
            },
            {
              value: "room-types",
              label: "Showcase Web",
              badge: "Sync",
              icon: <Layers className="h-3.5 w-3.5 text-emerald-500" />,
            },
          ]}
        />
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="app-surface-card p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--app-ink-muted)]">
            Total Kategori
          </p>
          <p className="text-xl sm:text-2xl font-black tabular-nums text-[var(--app-ink-strong)] mt-0.5">
            {totalTypes} <span className="text-xs font-semibold text-[var(--app-ink-muted)]">Jenis</span>
          </p>
        </div>

        <div className="app-surface-card p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--app-ink-muted)]">
            Unit Terhubung
          </p>
          <p className="text-xl sm:text-2xl font-black tabular-nums text-[var(--app-ink-strong)] mt-0.5">
            {totalUnits} <span className="text-xs font-semibold text-[var(--app-ink-muted)]">Unit</span>
          </p>
        </div>

        <div className="app-surface-card p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.06em] text-[#B45D0E] dark:text-[#FFAD18]">
            Siap Huni
          </p>
          <p className="text-xl sm:text-2xl font-black tabular-nums text-[#B45D0E] dark:text-[#FFAD18] mt-0.5">
            {totalAvailable} <span className="text-xs font-semibold opacity-75">Kamar</span>
          </p>
        </div>

        <div className="app-surface-card p-4 flex flex-col justify-between">
          <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold text-[#397A54] dark:text-[#7DD3A2]">
            <Globe className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Sinkronisasi Web</span>
          </div>
          <div className="flex items-center gap-1.5 mt-1">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#397A54] ring-2 ring-[#397A54]/25" />
            <span className="text-xs font-black text-[var(--app-ink-strong)] truncate">
              Publik Aktif
            </span>
          </div>
        </div>
      </div>

      {/* Bento Grid Kategori Kamar */}
      {isLoading ? (
        <div className="flex items-center justify-center min-h-[300px]">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[var(--app-ink-strong)] border-t-transparent" />
        </div>
      ) : roomTypes.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-[var(--app-border)] p-12 text-center bg-[var(--app-surface)]">
          <img src="/mascots/beekost-wave.webp" alt="" aria-hidden="true" className="mx-auto h-16 w-16 object-contain" />
          <h3 className="mt-2 text-sm font-bold text-[var(--app-ink-strong)]">
            Belum Ada Kategori Kamar
          </h3>
          <p className="mt-1 text-xs text-[var(--app-ink-muted)] max-w-sm mx-auto">
            Buat tipe kamar pertama Anda untuk mengatur showcase fasilitas, tarif, dan galeri foto di landing page.
          </p>
          <Button
            onClick={handleOpenAdd}
            variant="honey"
            size="sm"
            className="mt-4 font-black text-xs shadow-honey-glow"
          >
            + Tambah Tipe Kamar Pertama
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {roomTypes.map((rt) => {
            const hasPhotos = rt.photos && rt.photos.length > 0;
            const mainPhoto = hasPhotos ? rt.photos![0] : null;

            return (
              <div
                key={rt.id}
                className="app-surface-card app-deferred-card group relative flex flex-col justify-between overflow-hidden rounded-[24px] p-4 sm:p-5 hover:border-[color-mix(in_srgb,var(--app-accent)_55%,var(--app-border))]"
              >
                <div>
                  {/* Photo Showcase Banner */}
                  <div className="relative mb-4 h-44 overflow-hidden rounded-[18px] bg-[var(--app-surface-subtle)] border border-[var(--app-border-soft)]">
                    {mainPhoto ? (
                      <img
                        src={mainPhoto}
                        alt={rt.name}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[var(--app-ink-subtle)]">
                        <ImageIcon className="h-10 w-10 stroke-1" />
                      </div>
                    )}

                    {/* Photo Count Pill */}
                    {hasPhotos && (
                      <span className="absolute bottom-2.5 right-2.5 rounded-full bg-black/75 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-white shadow-xs whitespace-nowrap">
                        {rt.photos!.length} Foto
                      </span>
                    )}

                    {/* Status Pill */}
                    <span
                      className={`absolute top-2.5 left-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider whitespace-nowrap ${
                        rt.is_active !== false
                          ? "bg-[#FFAD18] text-[#382317] shadow-xs"
                          : "bg-[#3A2419]/90 text-[#FFF3E5]"
                      }`}
                    >
                      {rt.is_active !== false ? "Tampil di Web" : "Tersembunyi"}
                    </span>
                  </div>

                  {/* Title & Size */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-lg sm:text-xl font-black tracking-tight text-[var(--app-ink-strong)] truncate">
                        {rt.name}
                      </h3>
                      {rt.room_size && (
                        <p className="text-xs font-semibold text-[var(--app-ink-muted)] flex items-center gap-1 mt-0.5 tabular-nums">
                          <Maximize2 className="h-3 w-3 shrink-0" />
                          <span>{rt.room_size}</span>
                        </p>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--app-ink-muted)] block">
                        Tarif Acuan
                      </span>
                      <span className="text-base font-black tabular-nums text-[var(--app-ink-strong)]">
                        {formatRupiah(rt.base_price)}
                      </span>
                      <span className="text-[10px] text-[var(--app-ink-muted)]">/bln</span>
                    </div>
                  </div>

                  {/* Public Description (Landing Page) */}
                  {rt.description && (
                    <div className="mt-3 rounded-2xl bg-[var(--app-surface-subtle)] p-3 text-xs text-[var(--app-ink)] border border-[var(--app-border-soft)]">
                      <div className="flex items-center gap-1 text-[10px] font-black uppercase tracking-[0.06em] text-[var(--app-ink-muted)] mb-1">
                        <Globe className="h-3 w-3 text-emerald-500" />
                        <span>Keterangan Web</span>
                      </div>
                      <p className="text-[11px] font-medium leading-relaxed line-clamp-3">
                        {rt.description}
                      </p>
                    </div>
                  )}

                  {/* Facilities Badges */}
                  {rt.facilities && rt.facilities.length > 0 && (
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {rt.facilities.slice(0, 4).map((f) => (
                        <span
                          key={f}
                          className="rounded-full bg-[var(--app-surface-subtle)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--app-ink-muted)]"
                        >
                          {f}
                        </span>
                      ))}
                      {rt.facilities.length > 4 && (
                        <span className="rounded-full bg-[var(--app-surface-subtle)] px-2 py-0.5 text-[10px] font-bold text-[var(--app-ink-subtle)] tabular-nums">
                          +{rt.facilities.length - 4}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Footer: Units Availability & Actions */}
                <div className="mt-5 pt-3.5 border-t border-[var(--app-border-soft)] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 tabular-nums min-w-0">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        (rt.available_rooms || 0) > 0 ? "bg-emerald-500" : "bg-neutral-400"
                      }`}
                    />
                    <span className="text-xs font-bold text-[var(--app-ink-strong)] whitespace-nowrap">
                      {rt.total_rooms || 0} Unit
                    </span>
                    <span className="text-[var(--app-ink-subtle)]">·</span>
                    <span className="text-xs font-semibold text-[var(--app-ink-muted)] whitespace-nowrap">
                      {rt.available_rooms || 0} Siap
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(5);
                        handleOpenEdit(rt);
                      }}
                      title="Edit Tipe Kamar"
                      aria-label={`Edit tipe ${rt.name}`}
                      className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-[var(--app-border)] bg-[var(--app-surface-subtle)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink-strong)] transition-all active:scale-90"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(rt)}
                      title="Hapus Tipe Kamar"
                      aria-label={`Hapus tipe ${rt.name}`}
                      className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 transition-all active:scale-90"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal CRUD RoomType */}
      <RoomTypeModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        roomTypeToEdit={selectedTypeToEdit}
        onSuccess={loadData}
      />
    </div>
  );
}
