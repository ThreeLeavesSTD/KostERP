"use client";

import React, { useState, useEffect, useId } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Lead, Room } from "@/types";
import { KostApiClient } from "@/lib/api-client";
import { notify } from "@/lib/notify";
import { formatRupiah } from "@/lib/utils";
import {
  DoorClosed,
  Calendar,
  DollarSign,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
} from "lucide-react";

interface ConvertToTenantModalProps {
  isOpen: boolean;
  onClose: () => void;
  lead: Lead | null;
  onSuccess: () => void;
}

export function ConvertToTenantModal({
  isOpen,
  onClose,
  lead,
  onSuccess,
}: ConvertToTenantModalProps) {
  const formId = useId();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [durationMonths, setDurationMonths] = useState(1);
  const [rentAmount, setRentAmount] = useState<string>("1800000");
  const [depositAmount, setDepositAmount] = useState<string>("500000");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      KostApiClient.getRooms()
        .then((allRooms) => {
          setRooms(allRooms);
          const availableRooms = allRooms.filter((r) => r.status === "available");
          const preferredMatch = lead?.preferred_room_type
            ? availableRooms.find(
                (r) =>
                  r.room_type.toLowerCase() ===
                  lead.preferred_room_type?.toLowerCase()
              )
            : null;

          const chosen = preferredMatch || availableRooms[0];
          if (chosen) {
            setSelectedRoomId(chosen.id);
            setRentAmount(String(chosen.base_price));
          } else {
            setSelectedRoomId("");
            setRentAmount(
              lead?.budget_min ? String(lead.budget_min) : "1800000"
            );
          }
        })
        .catch((err) => console.error("Gagal memuat kamar:", err));

      const today = new Date().toISOString().slice(0, 10);
      setStartDate(lead?.preferred_move_in_date || today);
      setDurationMonths(1);
      setDepositAmount("500000");
    }
  }, [isOpen, lead]);

  const handleRoomChange = (roomId: string) => {
    setSelectedRoomId(roomId);
    const room = rooms.find((r) => r.id === roomId);
    if (room) {
      setRentAmount(String(room.base_price));
    }
  };

  const handleNumericInput = (
    val: string,
    setter: (formatted: string) => void
  ) => {
    const raw = val.replace(/\D/g, "");
    if (!raw) {
      setter("");
      return;
    }
    const num = parseInt(raw, 10);
    setter(String(num));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;

    if (!selectedRoomId) {
      notify.warning("Pilih Kamar", "Silakan pilih kamar yang akan ditempati penghuni.");
      return;
    }

    const room = rooms.find((r) => r.id === selectedRoomId);
    if (!room) {
      notify.warning("Kamar Tidak Ditemukan", "Kamar yang dipilih tidak valid.");
      return;
    }

    const parsedRent = parseInt(rentAmount || "0", 10);
    const parsedDeposit = parseInt(depositAmount || "0", 10);

    if (parsedRent <= 0) {
      notify.warning("Harga Sewa", "Harga sewa kamar harus lebih dari 0.");
      return;
    }

    const start = new Date(startDate);
    const end = new Date(start);
    end.setMonth(end.getMonth() + durationMonths);
    const endDateStr = end.toISOString().slice(0, 10);

    setIsSubmitting(true);
    try {
      // 1. Buat penghuni langsung di Cloud Database
      const newTenant = await KostApiClient.createTenant({
        property_id: room.property_id || lead.property_id,
        full_name: lead.name,
        phone_number: lead.phone,
      });

      // 2. Buat kontrak sewa aktif (trigger database menandai kamar occupied)
      await KostApiClient.createLease({
        property_id: room.property_id || lead.property_id,
        room_id: room.id,
        tenant_id: newTenant.id,
        start_date: startDate,
        end_date: endDateStr,
        rent_amount: parsedRent,
        deposit_amount: parsedDeposit,
        billing_cycle_day: new Date(startDate).getDate() || 1,
        status: "active",
      });

      // 3. Update status lead ke "won" dengan catatan konversi
      await KostApiClient.updateLead(lead.id, {
        status: "won",
        notes: `${lead.notes ? lead.notes + " • " : ""}Resmi konversi jadi penghuni Kamar ${room.room_number}`,
      });

      notify.success(
        "Konversi Sukses! 🎉",
        `${lead.name} telah resmi terdaftar sebagai penghuni Kamar ${room.room_number}.`
      );

      onSuccess();
      onClose();
    } catch (err: any) {
      notify.alert({
        title: "Gagal Mengonversi",
        message: err.message || "Terjadi kesalahan sistem saat membuat data sewa.",
        variant: "danger",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!lead) return null;

  const availableRooms = rooms.filter((r) => r.status === "available");
  const selectedRoom = rooms.find((r) => r.id === selectedRoomId);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Konversi Menjadi Penghuni"
      maxWidth="lg"
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            disabled={isSubmitting}
            className="shrink-0 font-bold"
          >
            Batal
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="honey"
            disabled={isSubmitting || !selectedRoomId}
            className="flex-1 sm:flex-initial gap-1.5 font-black shadow-honey-glow"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{isSubmitting ? "Menyimpan..." : "Konfirmasi Jadi Penghuni"}</span>
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {/* Banner Info Calon Penghuni */}
        <div className="flex items-center gap-3 rounded-[16px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-[#3A2419] text-[#FFAD18] font-black text-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h4 className="truncate text-xs font-black text-[var(--app-ink-strong)]">
              {lead.name}
            </h4>
            <p className="mt-0.5 truncate text-[11px] font-medium text-[var(--app-ink-muted)] tabular-nums">
              WhatsApp: {lead.phone} · Minat: {lead.preferred_room_type || "Bebas"}
            </p>
          </div>
        </div>

        {/* Pilih Kamar */}
        <div className="app-field">
          <label htmlFor={`${formId}-room`} className="flex items-center gap-1.5">
            <DoorClosed className="h-3 w-3" />
            <span>Pilih Kamar Tersedia *</span>
          </label>
          <select
            id={`${formId}-room`}
            value={selectedRoomId}
            onChange={(e) => handleRoomChange(e.target.value)}
            className="app-select"
            required
          >
            <option value="" disabled>
              -- Pilih Kamar --
            </option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id} disabled={r.status !== "available"}>
                Kamar {r.room_number} ({r.room_type} Lt.{r.floor}) ·{" "}
                {formatRupiah(r.base_price)}{" "}
                {r.status === "available" ? "· Tersedia" : "· Terisi"}
              </option>
            ))}
          </select>
          {availableRooms.length === 0 && (
            <p className="text-[11px] font-semibold text-rose-500">
              Seluruh kamar saat ini berstatus terisi.
            </p>
          )}
        </div>

        {/* Tanggal Mulai & Durasi */}
        <div className="app-field">
          <label htmlFor={`${formId}-start`} className="flex items-center gap-1.5">
            <Calendar className="h-3 w-3" />
            <span>Tanggal Masuk</span>
          </label>
          <input
            id={`${formId}-start`}
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="app-input tabular-nums"
            required
          />
        </div>

        <div className="app-field">
          <span className="app-label">Durasi Sewa Awal</span>
          <SegmentedControl<string>
            ariaLabel="Durasi Sewa Awal"
            shape="rounded"
            fullWidth
            value={String(durationMonths)}
            onChange={(val) => setDurationMonths(Number(val))}
            options={[
              { value: "1", label: "1 Bln" },
              { value: "3", label: "3 Bln" },
              { value: "6", label: "6 Bln" },
              { value: "12", label: "12 Bln" },
            ]}
          />
        </div>

        {/* Harga Sewa & Deposit */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-rent`} className="flex items-center gap-1.5">
              <DollarSign className="h-3 w-3" />
              <span>Tarif Sewa / Bulan *</span>
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[var(--app-ink-muted)]">
                Rp
              </span>
              <input
                id={`${formId}-rent`}
                type="text"
                inputMode="numeric"
                value={rentAmount ? parseInt(rentAmount, 10).toLocaleString("id-ID") : ""}
                onChange={(e) => handleNumericInput(e.target.value, setRentAmount)}
                placeholder="1.800.000"
                className="app-input pl-10 tabular-nums"
                required
              />
            </div>
          </div>

          <div className="app-field">
            <label htmlFor={`${formId}-deposit`} className="flex items-center gap-1.5">
              <ShieldCheck className="h-3 w-3" />
              <span>Uang Jaminan (Deposit)</span>
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[var(--app-ink-muted)]">
                Rp
              </span>
              <input
                id={`${formId}-deposit`}
                type="text"
                inputMode="numeric"
                value={depositAmount ? parseInt(depositAmount, 10).toLocaleString("id-ID") : ""}
                onChange={(e) => handleNumericInput(e.target.value, setDepositAmount)}
                placeholder="500.000"
                className="app-input pl-10 tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Ringkasan Akun */}
        <div className="space-y-1.5 rounded-[18px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-3.5 text-xs">
          <div className="flex justify-between">
            <span className="font-medium text-[var(--app-ink-muted)]">Calon Penghuni</span>
            <span className="font-bold text-[var(--app-ink-strong)]">{lead.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="font-medium text-[var(--app-ink-muted)]">Kamar Dituju</span>
            <span className="font-bold text-[var(--app-ink-strong)]">
              {selectedRoom ? `Kamar ${selectedRoom.room_number}` : "-"}
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-[var(--app-border-soft)] pt-2">
            <span className="font-extrabold text-[var(--app-ink-strong)]">
              Total Pembayaran Pertama
            </span>
            <span className="text-base font-black tabular-nums text-[#397A54] dark:text-[#FFAD18]">
              {formatRupiah(
                (parseInt(rentAmount, 10) || 0) + (parseInt(depositAmount, 10) || 0)
              )}
            </span>
          </div>
        </div>
      </form>
    </Modal>
  );
}
