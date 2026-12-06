"use client";

import React, { useState, useEffect, useId } from "react";
import { Plus, Trash2, Receipt, DoorClosed, User } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Invoice, Room, Tenant, InvoiceItem } from "@/types";
import { KostApiClient } from "@/lib/api-client";
import { formatRupiah, formatRupiahInput, parseRupiahInput } from "@/lib/utils";
import { notify } from "@/lib/notify";

interface InvoiceFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoiceToEdit?: Invoice | null;
  propertyId: string;
  onSuccess: () => void;
}

export function InvoiceFormModal({
  isOpen,
  onClose,
  invoiceToEdit,
  propertyId,
  onSuccess,
}: InvoiceFormModalProps) {
  const formId = useId();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);

  const [selectedRoomId, setSelectedRoomId] = useState("");
  const [selectedTenantId, setSelectedTenantId] = useState("");
  const [billingPeriod, setBillingPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");
  
  // Dynamic Itemized Line Items
  const [items, setItems] = useState<InvoiceItem[]>([
    { id: "item-1", description: "Biaya Sewa Pokok Kamar", amount: 1800000 },
  ]);

  useEffect(() => {
    let isMounted = true;
    Promise.all([KostApiClient.getRooms(), KostApiClient.getTenants()])
      .then(([loadedRooms, loadedTenants]) => {
        if (!isMounted) return;
        const scopedRooms = loadedRooms.filter(room => room.property_id === propertyId);
        const scopedTenants = loadedTenants.filter(tenant => tenant.property_id === propertyId);
        setRooms(scopedRooms);
        setTenants(scopedTenants);

        if (invoiceToEdit) {
          setBillingPeriod(invoiceToEdit.billing_period || new Date().toISOString().slice(0, 7));
          setDueDate(invoiceToEdit.due_date || "");
          setNotes(invoiceToEdit.notes || "");
          
          const foundRoom = scopedRooms.find((r) => r.room_number === invoiceToEdit.room_number);
          if (foundRoom) {
            setSelectedRoomId(foundRoom.id);
            setSelectedTenantId(foundRoom.tenant_id || foundRoom.current_tenant?.id || "");
          }

          if (invoiceToEdit.items && invoiceToEdit.items.length > 0) {
            setItems(invoiceToEdit.items);
          } else {
            const defaultItems: InvoiceItem[] = [
              { id: "item-rent", description: "Biaya Sewa Pokok Kamar", amount: invoiceToEdit.subtotal_rent || 0 },
            ];
            if (invoiceToEdit.additional_fees > 0) {
              defaultItems.push({
                id: "item-fees",
                description: "Biaya Tambahan / Token PLN",
                amount: invoiceToEdit.additional_fees,
              });
            }
            setItems(defaultItems);
          }
        } else {
          const defaultDue = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
          setDueDate(defaultDue);
          setBillingPeriod(new Date().toISOString().slice(0, 7));
          setSelectedRoomId("");
          setSelectedTenantId("");
          setNotes("");
          setItems([{ id: "item-1", description: "Biaya Sewa Pokok Kamar", amount: 1800000 }]);
        }
      })
      .catch((err) => console.error("Gagal memuat room/tenant:", err));

    return () => {
      isMounted = false;
    };
  }, [invoiceToEdit, isOpen, propertyId]);

  const handleRoomChange = (roomId: string) => {
    setSelectedRoomId(roomId);
    const room = rooms.find((r) => r.id === roomId);
    if (room) {
      if (room.tenant_id || room.current_tenant?.id) {
        setSelectedTenantId(room.tenant_id || room.current_tenant?.id || "");
      }
      setItems([
        { id: "item-1", description: `Sewa Pokok Kamar ${room.room_number}`, amount: room.base_price || 1800000 },
      ]);
      setNotes(`Tagihan sewa kamar ${room.room_number} periode ${billingPeriod}`);
    }
  };

  const handleAddItem = () => {
    setItems([
      ...items,
      { id: `item-${Date.now().toString().slice(-4)}`, description: "", amount: 0 },
    ]);
  };

  const handleRemoveItem = (id: string) => {
    if (items.length <= 1) return;
    setItems(items.filter((item) => item.id !== id));
  };

  const handleItemChange = (id: string, field: "description" | "amount", value: any) => {
    setItems(
      items.map((item) => {
        if (item.id === id) {
          return {
            ...item,
            [field]: field === "amount" ? Number(value) || 0 : value,
          };
        }
        return item;
      })
    );
  };

  const totalAmount = items.reduce((sum, item) => sum + (item.amount || 0), 0);
  const subtotalRent = items[0]?.amount || 0;
  const additionalFees = items.slice(1).reduce((sum, item) => sum + (item.amount || 0), 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const selectedRoom = rooms.find((r) => r.id === selectedRoomId);
    const selectedTenant = tenants.find((t) => t.id === selectedTenantId);

    if (!selectedRoom && !invoiceToEdit) {
      notify.warning("Pilih Kamar", "Silakan pilih unit kamar yang akan ditagihkan!");
      return;
    }

    const roomNumber = selectedRoom ? selectedRoom.room_number : invoiceToEdit?.room_number || "-";
    const tenantName = selectedTenant
      ? selectedTenant.full_name
      : selectedRoom?.current_tenant?.full_name || invoiceToEdit?.tenant_name || "Penghuni";
    const tenantPhone = selectedTenant
      ? selectedTenant.phone_number
      : selectedRoom?.current_tenant?.phone_number || invoiceToEdit?.tenant_phone || "";

    try {
      if (invoiceToEdit) {
        await KostApiClient.updateInvoice(invoiceToEdit.id, {
          billing_period: billingPeriod,
          due_date: dueDate,
          subtotal_rent: subtotalRent,
          additional_fees: additionalFees,
          total_amount: totalAmount,
          notes: notes.trim() || `Tagihan Sewa Kamar ${roomNumber} Periode ${billingPeriod}`,
        });
        notify.success("Faktur Diperbarui", `Faktur tagihan Kamar ${roomNumber} berhasil diperbarui.`);
      } else {
        const invNumber = `INV/${billingPeriod.replace("-", "")}/${Math.floor(100 + Math.random() * 900)}`;
        await KostApiClient.createInvoice({
          property_id: selectedRoom?.property_id || propertyId,
          lease_id: selectedRoom?.current_tenant?.lease_id || undefined,
          room_id: selectedRoom?.id,
          invoice_number: invNumber,
          billing_period: billingPeriod,
          subtotal_rent: subtotalRent,
          additional_fees: additionalFees,
          notes: notes.trim() || `Tagihan Sewa Kamar ${roomNumber} Periode ${billingPeriod}`,
          total_amount: totalAmount,
          due_date: dueDate,
          status: "unpaid",
        });
        notify.success("Faktur Diterbitkan", `Faktur tagihan ${invNumber} untuk Kamar ${roomNumber} berhasil dibuat.`);
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      notify.alert({
        title: "Gagal Menyimpan Faktur",
        message: err.message || "Terjadi kesalahan pada database.",
        variant: "danger",
      });
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={invoiceToEdit ? `Edit Faktur: ${invoiceToEdit.invoice_number}` : "Buat Faktur / Invoice"}
      description="Tagihan sewa dengan rincian biaya pokok, token listrik, deposit, atau biaya kustom."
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
            className="flex-1 sm:flex-initial font-black shadow-honey-glow"
          >
            {invoiceToEdit ? "Simpan Perubahan Faktur" : "Terbitkan Invoice"}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {/* Room & Tenant Selection */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-room`}>Pilih Kamar *</label>
            <div className="relative">
              <DoorClosed className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--app-ink-muted)]" />
              <select
                id={`${formId}-room`}
                required
                value={selectedRoomId}
                onChange={(e) => handleRoomChange(e.target.value)}
                className="app-select pl-10"
              >
                <option value="">-- Pilih Kamar --</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    Kamar {r.room_number} ({r.room_type}){" "}
                    {r.current_tenant ? `· ${r.current_tenant.full_name}` : "· Siap Huni"}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="app-field">
            <label htmlFor={`${formId}-tenant`}>Penghuni Tertagih</label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--app-ink-muted)]" />
              <select
                id={`${formId}-tenant`}
                value={selectedTenantId}
                onChange={(e) => setSelectedTenantId(e.target.value)}
                className="app-select pl-10"
              >
                <option value="">-- Otomatis / Pilih Penghuni --</option>
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name} · {t.phone_number}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Period & Due Date */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-period`}>Periode Tagihan (Bulan) *</label>
            <input
              id={`${formId}-period`}
              type="month"
              required
              value={billingPeriod}
              onChange={(e) => setBillingPeriod(e.target.value)}
              className="app-input tabular-nums"
            />
          </div>

          <div className="app-field">
            <label htmlFor={`${formId}-due`}>Tanggal Jatuh Tempo *</label>
            <input
              id={`${formId}-due`}
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="app-input tabular-nums"
            />
          </div>
        </div>

        {/* Itemized Line Items Breakdown */}
        <div className="space-y-3 rounded-[18px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.06em] text-[var(--app-ink-strong)]">
              <Receipt className="h-3.5 w-3.5 text-[var(--app-ink-muted)]" />
              <span>Rincian Pos Tagihan</span>
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-compact-target="true"
              onClick={handleAddItem}
              className="h-8 gap-1 rounded-full px-3 text-[11px] font-bold"
            >
              <Plus className="h-3 w-3" />
              <span>Tambah Item</span>
            </Button>
          </div>

          <div className="space-y-2.5">
            {items.map((item, index) => (
              <div
                key={item.id}
                className="flex flex-col gap-2 rounded-[14px] border border-[var(--app-border-soft)] bg-[var(--app-surface)] p-2.5 sm:flex-row sm:items-center sm:p-2"
              >
                <input
                  type="text"
                  required
                  aria-label={`Deskripsi item ${index + 1}`}
                  placeholder="Deskripsi item (contoh: Sewa Pokok, Token PLN)"
                  value={item.description}
                  onChange={(e) => handleItemChange(item.id, "description", e.target.value)}
                  className="app-input flex-1"
                />
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 sm:w-40 sm:flex-initial">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[var(--app-ink-muted)]">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      aria-label={`Nominal item ${index + 1}`}
                      value={formatRupiahInput(item.amount || 0)}
                      onChange={(e) =>
                        handleItemChange(item.id, "amount", parseRupiahInput(e.target.value))
                      }
                      className="app-input pl-9 text-right font-black tabular-nums"
                    />
                  </div>
                  {items.length > 1 && (
                    <button
                      type="button"
                      data-compact-target="true"
                      onClick={() => handleRemoveItem(item.id)}
                      aria-label={`Hapus item ${index + 1}`}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--app-border)] text-[var(--app-ink-muted)] transition-colors active:scale-90 hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between border-t border-[var(--app-border-soft)] pt-3">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--app-ink-muted)]">
                Total Tagihan
              </span>
              <Badge variant="outline" className="text-[10px] tabular-nums">
                {items.length} Pos
              </Badge>
            </div>
            <span className="text-lg font-black tabular-nums text-[#B45D0E] dark:text-[#FFAD18]">
              {formatRupiah(totalAmount)}
            </span>
          </div>
        </div>

        {/* Notes */}
        <div className="app-field">
          <label htmlFor={`${formId}-notes`}>Catatan Faktur (Opsional)</label>
          <textarea
            id={`${formId}-notes`}
            rows={2}
            placeholder="Contoh: Sudah termasuk iuran kebersihan RT dan WiFi"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="app-textarea"
          />
        </div>
      </form>
    </Modal>
  );
}
