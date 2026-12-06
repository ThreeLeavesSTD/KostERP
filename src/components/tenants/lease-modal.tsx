"use client";

import React, { useState, useEffect, useId } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Room, Tenant } from "@/types";
import { KostApiClient } from "@/lib/api-client";
import { formatRupiah, formatRupiahInput, parseRupiahInput } from "@/lib/utils";
import { notify } from "@/lib/notify";

interface LeaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedRoomId?: string;
  preselectedTenantId?: string;
  onSuccess: () => void;
}

export function LeaseModal({
  isOpen,
  onClose,
  preselectedRoomId,
  preselectedTenantId,
  onSuccess,
}: LeaseModalProps) {
  const formId = useId();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);

  const [selectedRoomId, setSelectedRoomId] = useState("");
  const [selectedTenantId, setSelectedTenantId] = useState("");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [durationMonths, setDurationMonths] = useState(12);
  const [billingCycleDay, setBillingCycleDay] = useState(1);
  const [rentAmount, setRentAmount] = useState(1500000);
  const [depositAmount, setDepositAmount] = useState(500000);

  useEffect(() => {
    if (isOpen) {
      let isMounted = true;
      Promise.all([KostApiClient.getRooms(), KostApiClient.getTenants()])
        .then(([allRooms, allTenants]) => {
          if (!isMounted) return;
          setRooms(allRooms);
          setTenants(allTenants);

          const availableRooms = allRooms.filter((r) => r.status === "available");
          const defaultRoom = preselectedRoomId
            ? allRooms.find((r) => r.id === preselectedRoomId)
            : availableRooms[0];

          if (defaultRoom) {
            setSelectedRoomId(defaultRoom.id);
            setRentAmount(defaultRoom.base_price);
          }

          if (preselectedTenantId) {
            setSelectedTenantId(preselectedTenantId);
          } else if (allTenants.length > 0) {
            setSelectedTenantId(allTenants[0].id);
          }
        })
        .catch((err) => console.error("Gagal memuat room/tenant:", err));

      return () => {
        isMounted = false;
      };
    }
  }, [isOpen, preselectedRoomId, preselectedTenantId]);

  const handleRoomChange = (roomId: string) => {
    setSelectedRoomId(roomId);
    const found = rooms.find((r) => r.id === roomId);
    if (found) {
      setRentAmount(found.base_price);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoomId) {
      notify.warning("Pilih Kamar", "Silakan pilih unit kamar yang akan disewa.");
      return;
    }
    if (!selectedTenantId) {
      notify.warning("Pilih Penghuni", "Silakan pilih data penghuni penyewa.");
      return;
    }

    // Calculate End Date
    const start = new Date(startDate);
    const end = new Date(start);
    end.setMonth(end.getMonth() + durationMonths);
    const endDateStr = end.toISOString().slice(0, 10);

    try {
      await KostApiClient.createLease({
        room_id: selectedRoomId,
        tenant_id: selectedTenantId,
        start_date: startDate,
        end_date: endDateStr,
        billing_cycle_day: Number(billingCycleDay),
        rent_amount: Number(rentAmount),
        deposit_amount: Number(depositAmount),
        status: "active",
      });

      // Update status kamar menjadi occupied
      await KostApiClient.updateRoom(selectedRoomId, { status: "occupied" });

      notify.success("Kontrak Sewa Aktif", "Kontrak sewa berhasil dibuat.");
      onSuccess();
      onClose();
    } catch (err: any) {
      notify.alert({
        title: "Gagal Membuat Kontrak",
        message: err.message || "Terjadi kesalahan saat menghubungi server.",
        variant: "danger",
      });
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Check-in & Kontrak Sewa"
      description="Mapping penghuni ke kamar, atur siklus tagihan, dan terbitkan invoice awal."
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} className="shrink-0 font-bold">
            Batal
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="honey"
            className="flex-1 sm:flex-initial font-black shadow-honey-glow"
          >
            Simpan & Terbitkan Kontrak
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {/* Room Selection */}
        <div className="app-field">
          <label htmlFor={`${formId}-room`}>Pilih Unit Kamar *</label>
          <select
            id={`${formId}-room`}
            required
            value={selectedRoomId}
            onChange={(e) => handleRoomChange(e.target.value)}
            className="app-select"
          >
            {rooms
              .filter((r) => r.status === "available" || r.id === preselectedRoomId)
              .map((r) => (
                <option key={r.id} value={r.id}>
                  Kamar {r.room_number} · Lt {r.floor} ({r.room_type}) · {formatRupiah(r.base_price)}/bln
                </option>
              ))}
          </select>
        </div>

        {/* Tenant Selection */}
        <div className="app-field">
          <label htmlFor={`${formId}-tenant`}>Pilih Penghuni (Tenant) *</label>
          <select
            id={`${formId}-tenant`}
            required
            value={selectedTenantId}
            onChange={(e) => setSelectedTenantId(e.target.value)}
            className="app-select"
          >
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.full_name} ({t.phone_number})
              </option>
            ))}
          </select>
        </div>

        {/* Lease Dates & Duration */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-start`}>Tanggal Mulai Sewa</label>
            <input
              id={`${formId}-start`}
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="app-input tabular-nums"
            />
          </div>

          <div className="app-field">
            <label htmlFor={`${formId}-cycle`}>Tanggal Penagihan Bulanan</label>
            <input
              id={`${formId}-cycle`}
              type="number"
              inputMode="numeric"
              min={1}
              max={31}
              value={billingCycleDay}
              onChange={(e) => setBillingCycleDay(Math.min(31, Math.max(1, Number(e.target.value) || 1)))}
              className="app-input tabular-nums"
            />
            <p className="text-[11px] font-medium text-[var(--app-ink-muted)]">
              Ditagih otomatis setiap tanggal {billingCycleDay}
            </p>
          </div>
        </div>

        <div className="app-field">
          <span className="app-label">Durasi Sewa</span>
          <SegmentedControl<string>
            ariaLabel="Durasi Sewa"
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

        {/* Pricing */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-rent`}>Tarif Sewa Bulanan (Rp)</label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[var(--app-ink-muted)]">
                Rp
              </span>
              <input
                id={`${formId}-rent`}
                type="text"
                inputMode="numeric"
                value={formatRupiahInput(rentAmount)}
                onChange={(e) => setRentAmount(parseRupiahInput(e.target.value))}
                className="app-input pl-10 tabular-nums"
              />
            </div>
          </div>

          <div className="app-field">
            <label htmlFor={`${formId}-deposit`}>Deposit Jaminan (Rp)</label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[var(--app-ink-muted)]">
                Rp
              </span>
              <input
                id={`${formId}-deposit`}
                type="text"
                inputMode="numeric"
                value={formatRupiahInput(depositAmount)}
                onChange={(e) => setDepositAmount(parseRupiahInput(e.target.value))}
                className="app-input pl-10 tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Summary Info Box */}
        <div className="rounded-[18px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-4 text-xs">
          <p className="font-extrabold uppercase tracking-wider text-[11px] text-[var(--app-ink-muted)]">
            Rincian Invoice Pertama
          </p>
          <p className="mt-1.5 text-lg font-black tabular-nums text-[var(--app-ink-strong)]">
            {formatRupiah(Number(rentAmount) + Number(depositAmount))}
          </p>
          <p className="mt-0.5 text-[11px] font-medium tabular-nums text-[var(--app-ink-muted)]">
            Sewa {formatRupiah(Number(rentAmount))} + Deposit {formatRupiah(Number(depositAmount))}
          </p>
        </div>
      </form>
    </Modal>
  );
}
