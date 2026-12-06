"use client";

import React, { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import {
  DoorClosed,
  Plus,
  Search,
  Filter,
  Layers,
  Edit2,
  Trash2,
  UserCheck,
  UserPlus,
  Zap,
  MessageSquare,
  Sparkles,
  AlertTriangle,
  Bot,
  FileText,
} from "lucide-react";
import { Room, RoomStatus, RoomComplaint, RoomType } from "@/types";
import { KostApiClient } from "@/lib/api-client";
import { formatRupiah, getRoomStatusInfo } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { CommandPopover } from "@/components/ui/command-popover";
import { triggerHaptic } from "@/lib/fluid-motion";

const RoomModal = dynamic(
  () => import("./room-modal").then((m) => m.RoomModal),
  { ssr: false }
);
const RoomComplaintsModal = dynamic(
  () => import("./room-complaints-modal").then((m) => m.RoomComplaintsModal),
  { ssr: false }
);

interface RoomsViewProps {
  onCreateLeaseForRoom?: (roomId: string) => void;
  onOpenElectricityForRoom?: (roomId: string) => void;
  onNavigateTab?: (tab: string) => void;
}

export function RoomsView({
  onCreateLeaseForRoom,
  onOpenElectricityForRoom,
  onNavigateTab,
}: RoomsViewProps) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [complaints, setComplaints] = useState<RoomComplaint[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFloor, setSelectedFloor] = useState<number | "all">("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<RoomStatus | "with_complaints" | "all">("all");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [roomToEdit, setRoomToEdit] = useState<Room | null>(null);

  // Complaints Modal State
  const [isComplaintsModalOpen, setIsComplaintsModalOpen] = useState(false);
  const [selectedRoomForComplaints, setSelectedRoomForComplaints] = useState<string | undefined>(undefined);

  const [isLoading, setIsLoading] = useState(true);

  const loadData = async () => {
    try {
      const [r, c, rt] = await Promise.all([
        KostApiClient.getRooms(),
        KostApiClient.getComplaints(),
        KostApiClient.getRoomTypes(),
      ]);
      setRooms(r);
      setComplaints(c);
      setRoomTypes(rt);
    } catch (err) {
      console.error("Gagal memuat kamar:", err);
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

  const floors = Array.from(new Set(rooms.map((r) => r.floor))).sort((a, b) => a - b);

  const activeComplaints = complaints.filter(
    (c) => c.status === "pending" || c.status === "in_progress"
  );

  const getRoomCategory = (room: Room): RoomType | undefined => {
    return roomTypes.find(
      (rt) => rt.id === room.room_type_id || rt.name.toLowerCase() === (room.room_type || "").toLowerCase()
    );
  };

  const filteredRooms = rooms.filter((r) => {
    const matchedCategory = getRoomCategory(r);
    const categoryName = matchedCategory?.name || r.room_type || "";

    const matchesSearch =
      r.room_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
      categoryName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.current_tenant?.full_name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFloor = selectedFloor === "all" || r.floor === selectedFloor;
    const matchesCategory =
      selectedCategory === "all" ||
      (r.room_type_id && r.room_type_id === selectedCategory) ||
      categoryName.toLowerCase() === selectedCategory.toLowerCase();

    let matchesStatus = true;
    if (selectedStatus === "with_complaints") {
      matchesStatus = complaints.some(
        (c) =>
          (c.room_id === r.id || c.room_number === r.room_number) &&
          (c.status === "pending" || c.status === "in_progress")
      );
    } else if (selectedStatus !== "all") {
      matchesStatus = r.status === selectedStatus;
    }

    return matchesSearch && matchesFloor && matchesCategory && matchesStatus;
  });

  const availableCount = rooms.filter((r) => r.status === "available").length;
  const occupiedCount = rooms.filter((r) => r.status === "occupied").length;
  const maintenanceCount = rooms.filter((r) => r.status === "maintenance").length;
  const roomsWithComplaintsCount = rooms.filter((r) =>
    complaints.some(
      (c) =>
        (c.room_id === r.id || c.room_number === r.room_number) &&
        (c.status === "pending" || c.status === "in_progress")
    )
  ).length;

  const handleDeleteRoom = async (room: Room) => {
    if (room.status === "occupied") {
      notify.alert({
        title: "Kamar Sedang Terisi",
        message: `Kamar ${room.room_number} sedang dihuni oleh ${room.current_tenant?.full_name || "penghuni"}. Selesaikan atau putus kontrak sewa terlebih dahulu sebelum menghapus unit kamar.`,
        variant: "warning",
        buttonText: "Saya Mengerti",
      });
      return;
    }

    const ok = await notify.confirmDelete({
      title: `Hapus Kamar ${room.room_number}?`,
      itemName: `Kamar ${room.room_number}`,
      itemType: "Unit Kamar",
      itemDetails: `${room.room_type} • Lantai ${room.floor} • ${formatRupiah(room.base_price)}/bln`,
      message: `Apakah Anda yakin ingin menghapus Unit Kamar ${room.room_number}? Tindakan ini akan menghapus data kamar dari server database Supabase.`,
      warningNote: `Seluruh riwayat inventaris dan fasilitas terkait kamar ${room.room_number} akan dihapus secara permanen.`,
      confirmText: "Hapus Kamar Permanen",
      cancelText: "Batalkan",
    });

    if (ok) {
      try {
        await KostApiClient.deleteRoom(room.id);
        await loadData();
        notify.deleted(`Kamar ${room.room_number}`, "Kamar");
      } catch (err: any) {
        notify.alert({ title: "Gagal Menghapus Kamar", message: err.message || "Terjadi kesalahan pada database.", variant: "danger" });
      }
    }
  };

  const handleQuickStatusChange = async (room: Room, newStatus: RoomStatus) => {
    try {
      await KostApiClient.updateRoom(room.id, { status: newStatus });
      await loadData();
      notify.info(
        "Status Kamar Diperbarui",
        `Kamar ${room.room_number} kini berstatus ${newStatus === "available" ? "Siap Huni" : newStatus === "occupied" ? "Terisi" : "Maintenance"}.`
      );
    } catch (err: any) {
      notify.alert({ title: "Gagal Memperbarui Status", message: err.message || "Terjadi kesalahan pada database.", variant: "danger" });
    }
  };

  const handleOpenRoomComplaints = (roomNum?: string) => {
    setSelectedRoomForComplaints(roomNum);
    setIsComplaintsModalOpen(true);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Top Header & Action */}
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="app-page-title">
              Inventaris Kamar
            </h2>
            <span className="app-count-pill">
              {rooms.length} Unit
            </span>
          </div>
          <p className="app-page-subtitle mt-1">
            Pantau ketersediaan kamar, check-in sewa, dan keluhan penghuni via WhatsApp CS AI.
          </p>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto shrink-0">
          <Button
            onClick={() => {
              triggerHaptic(5);
              handleOpenRoomComplaints(undefined);
            }}
            variant="outline"
            className="hidden sm:inline-flex gap-2 shadow-spatial font-bold text-xs border-[#397A54]/30 text-[#397A54] dark:text-[#7DD3A2] bg-[var(--app-surface)]"
          >
            <Bot className="h-4 w-4 text-[#397A54] dark:text-[#FFAD18]" />
            <span>Tiket WA AI ({activeComplaints.length})</span>
          </Button>

          <Button
            onClick={() => {
              triggerHaptic(6);
              setRoomToEdit(null);
              setIsModalOpen(true);
            }}
            variant="honey"
            className="flex-1 sm:flex-none gap-2 font-black text-xs shadow-honey-glow"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Kamar</span>
          </Button>

          {/* Mobile Overflow Command Menu (prevents 3-button crowding on 375px screens) */}
          <div className="sm:hidden shrink-0">
            <CommandPopover
              triggerLabel="Aksi kamar lainnya"
              items={[
                {
                  id: "complaints",
                  title: `Tiket Keluhan WA AI (${activeComplaints.length})`,
                  subtitle: "Lihat aduan penghuni dari WhatsApp",
                  icon: <Bot className="h-4 w-4" />,
                  tone: activeComplaints.length > 0 ? "accent" : "default",
                  onSelect: () => handleOpenRoomComplaints(undefined),
                },
                ...(onNavigateTab
                  ? [
                      {
                        id: "room-types",
                        title: "Kategori & Showcase Web",
                        subtitle: "Atur tarif acuan & foto landing page",
                        icon: <Layers className="h-4 w-4" />,
                        dividerBefore: true,
                        onSelect: () => onNavigateTab("room-types"),
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        </div>
      </div>

      {/* Gliding Sub-Navigation Switcher between Units and Showcase Categories */}
      {onNavigateTab && (
        <SegmentedControl
          ariaLabel="Mode tampilan kamar"
          shape="rounded"
          tone="surface"
          value="rooms"
          onChange={(val) => {
            if (val === "room-types") onNavigateTab("room-types");
          }}
          className="sm:max-w-md"
          options={[
            {
              value: "rooms",
              label: "Unit Kamar",
              badge: rooms.length,
              icon: <DoorClosed className="h-3.5 w-3.5 text-emerald-500" />,
            },
            {
              value: "room-types",
              label: "Showcase Web",
              badge: "Sync",
              icon: <Layers className="h-3.5 w-3.5" />,
            },
          ]}
        />
      )}

      {/* Summary Capsule Filter Bar (2x2 on mobile, 4-col on desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          onClick={() => setSelectedStatus(selectedStatus === "available" ? "all" : "available")}
          className={`flex items-center justify-between rounded-[22px] p-4 text-left transition-all duration-200 border active:scale-[0.97] ${
            selectedStatus === "available"
              ? "bg-[#FFF0CE] dark:bg-[#FFAD18]/20 border-[#FFAD18] shadow-spatial"
              : "bg-[var(--app-surface)] border-[var(--app-border)]"
          }`}
        >
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--app-ink-muted)] truncate">Siap Huni</p>
            <p className="text-xl sm:text-2xl font-black tabular-nums text-[var(--app-ink-strong)] mt-0.5">{availableCount}</p>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-gradient-to-b from-[#FFDA91] to-[#FFAD18] text-[#382317] font-black tabular-nums shadow-xs">
            {availableCount}
          </span>
        </button>

        <button
          onClick={() => setSelectedStatus(selectedStatus === "occupied" ? "all" : "occupied")}
          className={`flex items-center justify-between rounded-[22px] p-4 text-left transition-all duration-200 border active:scale-[0.97] ${
            selectedStatus === "occupied"
              ? "bg-[#3A2419] text-[#FFF3E5] border-[#3A2419] shadow-spatial dark:bg-[#FFF0CE] dark:text-[#382317] dark:border-[#FFAD18]"
              : "bg-[var(--app-surface)] border-[var(--app-border)]"
          }`}
        >
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--app-muted)] truncate">Terisi</p>
            <p className="text-xl sm:text-2xl font-black tabular-nums mt-0.5">{occupiedCount}</p>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-[#3A2419] text-[#FFAD18] font-black tabular-nums shadow-xs dark:bg-[#35231C] dark:text-[#FFAD18]">
            {occupiedCount}
          </span>
        </button>

        <button
          onClick={() => setSelectedStatus(selectedStatus === "maintenance" ? "all" : "maintenance")}
          className={`flex items-center justify-between rounded-[22px] p-4 text-left transition-all duration-200 border active:scale-[0.97] ${
            selectedStatus === "maintenance"
              ? "bg-amber-500/20 border-amber-500 shadow-spatial"
              : "bg-[var(--app-surface)] border-[var(--app-border)]"
          }`}
        >
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--app-ink-muted)] truncate">Perbaikan</p>
            <p className="text-xl sm:text-2xl font-black tabular-nums text-amber-700 dark:text-amber-300 mt-0.5">{maintenanceCount}</p>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-amber-500 text-white font-black tabular-nums shadow-xs">
            {maintenanceCount}
          </span>
        </button>

        <button
          onClick={() => setSelectedStatus(selectedStatus === "with_complaints" ? "all" : "with_complaints")}
          className={`flex items-center justify-between rounded-[22px] p-4 text-left transition-all duration-200 border active:scale-[0.97] ${
            selectedStatus === "with_complaints"
              ? "bg-rose-500/20 border-rose-500 shadow-spatial"
              : "bg-[var(--app-surface)] border-[var(--app-border)]"
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.06em] text-rose-600 dark:text-rose-400 truncate">
                Keluhan AI
              </p>
              {activeComplaints.length > 0 && (
                <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500 ring-2 ring-rose-500/25" />
              )}
            </div>
            <p className="text-xl sm:text-2xl font-black tabular-nums text-rose-700 dark:text-rose-400 mt-0.5">
              {activeComplaints.length}
            </p>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-rose-600 text-white font-bold shadow-xs">
            <MessageSquare className="h-5 w-5" />
          </span>
        </button>
      </div>

      {/* Search, Floor & Category Filter Bar */}
      <div className="app-surface-card flex flex-col gap-3 p-3.5">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          {/* Search */}
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--app-ink-subtle)]" />
            <input
              type="text"
              aria-label="Cari unit kamar"
              placeholder="Cari nomor kamar, kategori, atau penghuni..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="app-input !rounded-full !pl-10 !text-sm"
            />
          </div>

          {/* Floor Filter Capsule */}
          <div className="flex w-full max-w-full items-center gap-1.5 overflow-x-auto rounded-full bg-[var(--app-surface-subtle)] p-1 border border-[var(--app-border)] hide-scrollbar sm:w-auto">
            <button
              type="button"
              data-compact-target="true"
              onClick={() => {
                triggerHaptic(5);
                setSelectedFloor("all");
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-all active:scale-95 ${
                selectedFloor === "all"
                  ? "bg-gradient-to-b from-[#FFDA91] to-[#FFAD18] text-[#382317] shadow-xs"
                  : "text-[var(--app-ink-muted)] hover:text-[var(--app-ink-strong)]"
              }`}
            >
              Semua Lt
            </button>
            {floors.map((fl) => (
              <button
                key={fl}
                type="button"
                data-compact-target="true"
                onClick={() => {
                  triggerHaptic(5);
                  setSelectedFloor(fl);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-all active:scale-95 tabular-nums ${
                  selectedFloor === fl
                    ? "bg-gradient-to-b from-[#FFDA91] to-[#FFAD18] text-[#382317] shadow-xs"
                    : "text-[var(--app-ink-muted)] hover:text-[var(--app-ink-strong)]"
                }`}
              >
                Lt {fl}
              </button>
            ))}
          </div>
        </div>

        {/* Category Filter Pills (Menyesuaikan dengan menu Kategori) */}
        {roomTypes.length > 0 && (
          <div className="flex items-center gap-1.5 pt-2.5 border-t border-[var(--app-border-soft)] overflow-x-auto hide-scrollbar">
            <span className="text-[10px] font-black uppercase tracking-[0.06em] text-[var(--app-ink-subtle)] pl-1 shrink-0 flex items-center gap-1">
              <Layers className="h-3 w-3" /> Kategori:
            </span>
            <button
              type="button"
              data-compact-target="true"
              onClick={() => {
                triggerHaptic(5);
                setSelectedCategory("all");
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-all shrink-0 active:scale-95 ${
                selectedCategory === "all"
                  ? "bg-[#3A2419] text-[#FFAD18] shadow-xs dark:bg-[#FFAD18] dark:text-[#382317]"
                  : "bg-[var(--app-surface-subtle)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink-strong)]"
              }`}
            >
              Semua ({rooms.length})
            </button>
            {roomTypes.map((rt) => {
              const countInType = rooms.filter(
                (r) => (r.room_type_id && r.room_type_id === rt.id) || (r.room_type || "").toLowerCase() === rt.name.toLowerCase()
              ).length;
              return (
                <button
                  key={rt.id}
                  type="button"
                  data-compact-target="true"
                  onClick={() => {
                    triggerHaptic(5);
                    setSelectedCategory(selectedCategory === rt.id ? "all" : rt.id);
                  }}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-all shrink-0 flex items-center gap-1.5 active:scale-95 ${
                    selectedCategory === rt.id
                      ? "bg-[#3A2419] text-[#FFAD18] shadow-xs dark:bg-[#FFAD18] dark:text-[#382317]"
                      : "bg-[var(--app-surface-subtle)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink-strong)]"
                  }`}
                >
                  <span>{rt.name}</span>
                  <span
                    className={`text-[10px] rounded-full px-1.5 py-0.5 tabular-nums leading-none ${
                      selectedCategory === rt.id
                        ? "bg-white/15 text-[#FFAD18] dark:bg-[#382317]/15 dark:text-[#382317]"
                        : "bg-black/5 text-[var(--app-ink-muted)] dark:bg-white/10"
                    }`}
                  >
                    {countInType}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Rooms Bento Grid */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filteredRooms.length === 0 ? (
          <div className="col-span-full rounded-[22px] border border-dashed border-[var(--app-border)] p-12 text-center bg-[var(--app-surface)]">
            <DoorClosed className="mx-auto h-12 w-12 text-[var(--app-ink-subtle)]" />
            <h3 className="mt-2 text-sm font-bold text-[var(--app-ink-strong)]">
              Tidak ada kamar ditemukan
            </h3>
            <p className="mt-1 text-xs text-[var(--app-ink-muted)]">
              Sesuaikan kata kunci pencarian atau filter status kamar.
            </p>
          </div>
        ) : (
          filteredRooms.map((room) => {
            const isOccupied = room.status === "occupied";
            const isAvailable = room.status === "available";
            const matchedCategory = getRoomCategory(room);
            const displayCategoryName = matchedCategory?.name || room.room_type;
            const displayPrice = matchedCategory ? matchedCategory.base_price : room.base_price;
            const displayFacilities = (matchedCategory?.facilities && matchedCategory.facilities.length > 0)
              ? matchedCategory.facilities
              : (room.facilities || []);
            const displayDescription = matchedCategory?.description || room.description;

            return (
              <div
                key={room.id}
                className="app-surface-card app-deferred-card group relative flex flex-col justify-between overflow-hidden p-4 sm:p-5 hover:border-[color-mix(in_srgb,var(--app-accent)_55%,var(--app-border))]"
              >
                {/* Card Top: Room Number, Category Badge & Status Capsule */}
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xl font-black tracking-tight tabular-nums text-[var(--app-ink-strong)]">
                          Kamar {room.room_number}
                        </span>
                        <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--app-surface-subtle)] px-2 py-0.5 text-[10px] font-bold tabular-nums text-[var(--app-ink-muted)]">
                          Lt {room.floor}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                        <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFF0CE] text-[#B45D0E] dark:bg-[#FFAD18]/15 dark:text-[#FFAD18] border border-[#FFAD18]/35">
                          <Layers className="h-3 w-3 shrink-0" />
                          {displayCategoryName}
                        </span>
                        {matchedCategory?.room_size && (
                          <span className="text-[10px] font-semibold text-[var(--app-ink-muted)] whitespace-nowrap">
                            · {matchedCategory.room_size}
                          </span>
                        )}
                      </div>
                    </div>

                    <span
                      className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        isAvailable
                          ? "bg-[#FFAD18] text-[#382317]"
                          : isOccupied
                          ? "bg-[#3A2419] text-[#FFF3E5] dark:bg-[#FFF0CE] dark:text-[#382317]"
                          : "bg-amber-500/20 text-amber-800 dark:text-amber-300"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isAvailable ? "bg-[#382317]" : isOccupied ? "bg-[#FFAD18] dark:bg-[#382317]" : "bg-amber-500"
                        }`}
                      />
                      {isAvailable ? "Siap Huni" : isOccupied ? "Terisi" : "Perbaikan"}
                    </span>
                  </div>

                  {/* Price */}
                  <div className="mt-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--app-ink-muted)]">Tarif Sewa</p>
                    <p className="text-lg font-black tabular-nums tracking-tight text-[var(--app-ink-strong)]">
                      {formatRupiah(displayPrice)}
                      <span className="text-xs font-medium text-[var(--app-ink-muted)]"> / bulan</span>
                    </p>
                  </div>

                  {/* Public Description Snippet (Landing Page / Category) */}
                  {displayDescription && (
                    <p className="mt-2 text-xs font-medium text-neutral-600 dark:text-neutral-400 line-clamp-2 leading-relaxed">
                      {displayDescription}
                    </p>
                  )}

                  {/* Occupant Recessed Apple Surface Pod */}
                  {isOccupied && room.current_tenant && (
                    <div className="mt-3.5 rounded-[14px] border border-[var(--app-border-soft)] bg-[var(--app-surface-subtle)] p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5 font-black text-neutral-900 dark:text-white truncate">
                          <UserCheck className="h-3.5 w-3.5 text-neutral-700 dark:text-neutral-300 shrink-0" />
                          <span className="truncate">{room.current_tenant.full_name}</span>
                        </div>
                        <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300 shrink-0">
                          Penghuni
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
                        <span>WA: {room.current_tenant.phone_number}</span>
                        {room.current_tenant.id_card_number && (
                          <span className="text-[10px] text-neutral-400">NIK: {room.current_tenant.id_card_number.slice(-4)}****</span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Active WhatsApp CS AI Complaint Box */}
                  {(() => {
                    const roomComplaints = complaints.filter(
                      (c) => c.room_id === room.id || c.room_number === room.room_number
                    );
                    const activeRoomComplaints = roomComplaints.filter(
                      (c) => c.status === "pending" || c.status === "in_progress"
                    );
                    const hasUrgent = activeRoomComplaints.some(
                      (c) => c.priority === "urgent" || c.priority === "high"
                    );

                    if (activeRoomComplaints.length === 0) return null;

                    return (
                      <button
                        type="button"
                        onClick={() => handleOpenRoomComplaints(room.room_number)}
                        className={`mt-3 w-full text-left rounded-2xl p-2.5 border transition-all ${
                          hasUrgent
                            ? "bg-rose-500/10 border-rose-500/30 text-rose-900 dark:text-rose-200 hover:bg-rose-500/20"
                            : "bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-500/20"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-0.5">
                          <span className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                            <MessageSquare className="h-3 w-3 shrink-0" />
                            <span>{activeRoomComplaints.length} Tiket WA AI</span>
                          </span>
                          <span className="text-[10px] font-bold text-neutral-500 underline dark:text-neutral-400">
                            Rincian ↗
                          </span>
                        </div>
                        <p className="text-[11px] font-bold line-clamp-1 leading-snug">
                          "{activeRoomComplaints[0].ai_extracted_summary}"
                        </p>
                      </button>
                    );
                  })()}

                  {/* Catatan Internal (Room Notes) */}
                  {room.notes && (
                    <div className="mt-3 rounded-2xl bg-neutral-50 p-2.5 text-xs text-neutral-700 dark:bg-neutral-800/60 dark:text-neutral-300 border border-neutral-100 dark:border-white/5 flex items-start gap-2">
                      <FileText className="h-3.5 w-3.5 text-neutral-400 mt-0.5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 block">
                          Catatan Internal
                        </span>
                        <p className="text-[11px] font-medium leading-snug break-words mt-0.5">
                          {room.notes}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Facilities Pills */}
                  <div className="mt-3.5 flex flex-wrap gap-1.5">
                    {displayFacilities.slice(0, 3).map((f) => (
                      <span
                        key={f}
                        className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-[10px] font-semibold text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
                      >
                        {f}
                      </span>
                    ))}
                    {displayFacilities.length > 3 && (
                      <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold text-neutral-500 dark:bg-neutral-800">
                        +{displayFacilities.length - 3}
                      </span>
                    )}
                  </div>
                </div>

                {/* Bottom Actions */}
                <div className="mt-5 flex items-center justify-between gap-2 border-t border-[var(--app-border-soft)] pt-3.5">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(5);
                        setRoomToEdit(room);
                        setIsModalOpen(true);
                      }}
                      title="Edit Kamar"
                      aria-label={`Edit Kamar ${room.room_number}`}
                      className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-[var(--app-border)] bg-[var(--app-surface-subtle)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink-strong)] transition-all active:scale-90"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteRoom(room)}
                      title="Hapus Kamar"
                      aria-label={`Hapus Kamar ${room.room_number}`}
                      className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 transition-all active:scale-90"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Primary Context Action */}
                  {isAvailable ? (
                    <Button
                      size="sm"
                      variant="default"
                      onClick={() => {
                        triggerHaptic(6);
                        onCreateLeaseForRoom && onCreateLeaseForRoom(room.id);
                      }}
                      className="h-10 sm:h-8 gap-1.5 px-4 text-xs font-bold shrink-0"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>Check-in ↗</span>
                    </Button>
                  ) : isOccupied ? (
                    <Button
                      size="sm"
                      variant="honey"
                      onClick={() => {
                        triggerHaptic(6);
                        onOpenElectricityForRoom && onOpenElectricityForRoom(room.id);
                      }}
                      className="h-10 sm:h-8 gap-1.5 px-4 text-xs font-bold shrink-0"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      <span>Token PLN</span>
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        triggerHaptic(6);
                        handleQuickStatusChange(room, "available");
                      }}
                      className="h-10 sm:h-8 px-4 text-xs font-bold shrink-0"
                    >
                      Siap Huni
                    </Button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal Create / Edit Room */}
      <RoomModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        roomToEdit={roomToEdit}
        onSuccess={loadData}
      />

      {/* Modal WhatsApp CS AI Room Complaints & Supabase DB Tickets */}
      <RoomComplaintsModal
        isOpen={isComplaintsModalOpen}
        onClose={() => setIsComplaintsModalOpen(false)}
        roomNumber={selectedRoomForComplaints}
        complaints={
          selectedRoomForComplaints
            ? complaints.filter(
                (c) =>
                  c.room_number === selectedRoomForComplaints ||
                  c.room_id === selectedRoomForComplaints
              )
            : complaints
        }
        onRefresh={loadData}
      />
    </div>
  );
}
