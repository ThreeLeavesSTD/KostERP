"use client";

import React, { useState, useEffect, useId } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Room, TokenPaymentStatus } from "@/types";
import { KostApiClient } from "@/lib/api-client";
import {
  formatRupiah,
  formatRupiahInput,
  parseRupiahInput,
  formatTokenPLN,
  cleanTokenPLN,
} from "@/lib/utils";
import { Zap, Calculator } from "lucide-react";
import { notify } from "@/lib/notify";

interface TokenPurchaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedRoomId?: string;
  onSuccess: (createdTxId?: string) => void;
}

export function TokenPurchaseModal({
  isOpen,
  onClose,
  preselectedRoomId,
  onSuccess,
}: TokenPurchaseModalProps) {
  const formId = useId();
  const [occupiedRooms, setOccupiedRooms] = useState<Room[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState("");
  const [tokenCodeRaw, setTokenCodeRaw] = useState("");
  const [nominalAmount, setNominalAmount] = useState(50000);
  const [kwhUnits, setKwhUnits] = useState(33.5);
  const [costPrice, setCostPrice] = useState(50500); // Harga beli/kulakan
  const [sellingPrice, setSellingPrice] = useState(55000); // Harga jual ke penghuni
  const [paymentStatus, setPaymentStatus] = useState<TokenPaymentStatus>("paid_cash");

  useEffect(() => {
    if (isOpen) {
      let isMounted = true;
      KostApiClient.getRooms()
        .then((allRooms) => {
          if (!isMounted) return;
          const rooms = allRooms.filter((r) => r.status === "occupied");
          setOccupiedRooms(rooms);
          if (preselectedRoomId) {
            setSelectedRoomId(preselectedRoomId);
          } else if (rooms.length > 0) {
            setSelectedRoomId(rooms[0].id);
          }
        })
        .catch(() => {});
      setTokenCodeRaw("");

      return () => {
        isMounted = false;
      };
    }
  }, [isOpen, preselectedRoomId]);

  const handleNominalChange = (nom: number) => {
    setNominalAmount(nom);
    // Auto-calculate suggested cost & selling
    if (nom === 20000) {
      setCostPrice(20500);
      setSellingPrice(23000);
      setKwhUnits(13.4);
    } else if (nom === 50000) {
      setCostPrice(50500);
      setSellingPrice(55000);
      setKwhUnits(33.5);
    } else if (nom === 100000) {
      setCostPrice(100500);
      setSellingPrice(105000);
      setKwhUnits(68.2);
    } else if (nom === 200000) {
      setCostPrice(200500);
      setSellingPrice(207000);
      setKwhUnits(136.4);
    }
  };

  const handleTokenCodeInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = cleanTokenPLN(e.target.value);
    setTokenCodeRaw(raw);
  };

  const margin = Number(sellingPrice) - Number(costPrice);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoomId) {
      notify.warning("Pilih Kamar", "Silakan pilih kamar penghuni terlebih dahulu.");
      return;
    }
    if (tokenCodeRaw.length < 20) {
      notify.warning(
        "Format Token Tidak Lengkap",
        `Kode token PLN harus berjumlah 20 digit! (Saat ini: ${tokenCodeRaw.length} digit)`
      );
      return;
    }

    const room = occupiedRooms.find((r) => r.id === selectedRoomId);
    if (!room || !room.current_tenant) {
      notify.warning("Kamar Tidak Dihuni", "Kamar yang dipilih tidak memiliki penghuni aktif.");
      return;
    }

    try {
      const createdTx = await KostApiClient.createElectricityTransaction({
        room_id: room.id,
        tenant_id: room.current_tenant.id,
        token_code: tokenCodeRaw,
        nominal_amount: Number(nominalAmount),
        kwh_units: Number(kwhUnits),
        cost_price: Number(costPrice),
        selling_price: Number(sellingPrice),
        payment_status: paymentStatus,
      });

      notify.success(
        "Token PLN Disimpan",
        `Token listrik untuk Kamar ${room.room_number} (${room.current_tenant.full_name}) berhasil dicatat.`
      );
      onSuccess(createdTx.id);
      onClose();
    } catch (err: any) {
      notify.alert({
        title: "Gagal Menyimpan Token",
        message: err.message || "Terjadi kesalahan pada database.",
        variant: "danger",
      });
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Input Token Listrik PLN"
      description="Catat 20 digit kode token, margin harga jual, dan opsi kirim ke WhatsApp penghuni."
      maxWidth="lg"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} className="shrink-0 font-bold">
            Batal
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="honey"
            className="flex-1 sm:flex-initial gap-1.5 font-black shadow-honey-glow"
          >
            <Zap className="h-4 w-4" />
            <span>Simpan Transaksi Token</span>
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {/* Select Room / Tenant */}
        <div className="app-field">
          <label htmlFor={`${formId}-room`}>Kamar & Penghuni Penerima *</label>
          <select
            id={`${formId}-room`}
            required
            value={selectedRoomId}
            onChange={(e) => setSelectedRoomId(e.target.value)}
            className="app-select"
          >
            {occupiedRooms.map((r) => (
              <option key={r.id} value={r.id}>
                Kamar {r.room_number} · {r.current_tenant?.full_name} ({r.current_tenant?.phone_number})
              </option>
            ))}
          </select>
        </div>

        {/* Nominal Quick Segmented Selector */}
        <div className="app-field">
          <span className="app-label">Pilihan Nominal Token</span>
          <SegmentedControl<string>
            ariaLabel="Pilihan Nominal Token"
            shape="rounded"
            fullWidth
            value={String(nominalAmount)}
            onChange={(val) => handleNominalChange(Number(val))}
            options={[
              { value: "20000", label: "20k" },
              { value: "50000", label: "50k" },
              { value: "100000", label: "100k" },
              { value: "200000", label: "200k" },
            ]}
          />
        </div>

        {/* 20 Digit Token Code */}
        <div className="app-field">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`${formId}-code`}>20 Digit Kode Token PLN *</label>
            <Badge
              variant={tokenCodeRaw.length === 20 ? "success" : "outline"}
              className="font-mono text-[10px] tabular-nums"
            >
              {tokenCodeRaw.length} / 20 Digit
            </Badge>
          </div>
          <input
            id={`${formId}-code`}
            type="text"
            inputMode="numeric"
            required
            maxLength={24}
            placeholder="Contoh: 3482-9104-7281-9402-8371"
            value={formatTokenPLN(tokenCodeRaw)}
            onChange={handleTokenCodeInput}
            className="app-input font-mono font-extrabold tracking-widest placeholder:font-sans placeholder:tracking-normal tabular-nums"
          />
        </div>

        {/* Pricing Calculation & Margin */}
        <div className="space-y-3 rounded-[18px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.06em] text-[var(--app-ink-strong)]">
            <Calculator className="h-3.5 w-3.5 text-[var(--app-ink-muted)]" />
            <span>Kalkulasi Harga & Margin Laba</span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="app-field">
              <label htmlFor={`${formId}-cost`}>Harga Beli / Kulakan (Rp)</label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[var(--app-ink-muted)]">
                  Rp
                </span>
                <input
                  id={`${formId}-cost`}
                  type="text"
                  inputMode="numeric"
                  value={formatRupiahInput(costPrice)}
                  onChange={(e) => setCostPrice(parseRupiahInput(e.target.value))}
                  className="app-input bg-[var(--app-surface)] pl-10 tabular-nums"
                />
              </div>
            </div>

            <div className="app-field">
              <label htmlFor={`${formId}-sell`}>Harga Jual ke Penghuni (Rp)</label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[var(--app-ink-muted)]">
                  Rp
                </span>
                <input
                  id={`${formId}-sell`}
                  type="text"
                  inputMode="numeric"
                  value={formatRupiahInput(sellingPrice)}
                  onChange={(e) => setSellingPrice(parseRupiahInput(e.target.value))}
                  className="app-input bg-[var(--app-surface)] pl-10 tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--app-border-soft)] pt-2.5 text-xs">
            <span className="font-semibold text-[var(--app-ink-muted)]">Laba Bersih Kost:</span>
            <span className="text-sm font-black tabular-nums text-[#397A54] dark:text-[#FFAD18]">
              {margin >= 0 ? `+${formatRupiah(margin)}` : formatRupiah(margin)}
            </span>
          </div>
        </div>

        {/* Payment Method */}
        <div className="app-field">
          <span className="app-label">Metode Pembayaran Token</span>
          <SegmentedControl<TokenPaymentStatus>
            ariaLabel="Metode Pembayaran Token"
            shape="rounded"
            fullWidth
            value={paymentStatus}
            onChange={setPaymentStatus}
            options={[
              { value: "paid_cash", label: "Tunai" },
              { value: "paid_transfer", label: "Transfer" },
              { value: "invoiced", label: "Invoice" },
            ]}
          />
        </div>
      </form>
    </Modal>
  );
}
