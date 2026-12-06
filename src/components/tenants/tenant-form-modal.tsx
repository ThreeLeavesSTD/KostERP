"use client";

import React, { useState, useEffect, useId } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tenant } from "@/types";
import { KostApiClient } from "@/lib/api-client";
import { normalizePhoneNumber } from "@/lib/utils";
import { UploadCloud, CheckCircle2 } from "lucide-react";
import { notify } from "@/lib/notify";

interface TenantFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenantToEdit?: Tenant | null;
  onSuccess: () => void;
}

export function TenantFormModal({
  isOpen,
  onClose,
  tenantToEdit,
  onSuccess,
}: TenantFormModalProps) {
  const formId = useId();
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [idCardNumber, setIdCardNumber] = useState("");
  const [idCardUrl, setIdCardUrl] = useState("");
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [emergencyRelation, setEmergencyRelation] = useState("Orang Tua");

  useEffect(() => {
    if (tenantToEdit) {
      setFullName(tenantToEdit.full_name);
      setPhoneNumber(tenantToEdit.phone_number);
      setIdCardNumber(tenantToEdit.id_card_number || "");
      setIdCardUrl(tenantToEdit.id_card_url || "");
      setEmergencyName(tenantToEdit.emergency_contact_name || "");
      setEmergencyPhone(tenantToEdit.emergency_contact_phone || "");
      setEmergencyRelation(tenantToEdit.emergency_contact_relation || "Orang Tua");
    } else {
      setFullName("");
      setPhoneNumber("");
      setIdCardNumber("");
      setIdCardUrl("");
      setEmergencyName("");
      setEmergencyPhone("");
      setEmergencyRelation("Orang Tua");
    }
  }, [tenantToEdit, isOpen]);

  const handleSimulateUploadKTP = () => {
    // Simulated upload for demo
    const sampleKtpUrl =
      "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=400&auto=format&fit=crop&q=80";
    setIdCardUrl(sampleKtpUrl);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      notify.warning("Nama Lengkap Wajib Diisi", "Silakan masukkan nama lengkap penghuni.");
      return;
    }
    if (!phoneNumber.trim()) {
      notify.warning("Nomor WhatsApp Wajib Diisi", "Silakan masukkan nomor telepon / WhatsApp penghuni.");
      return;
    }

    const normalizedPhone = normalizePhoneNumber(phoneNumber);

    try {
      if (tenantToEdit) {
        await KostApiClient.updateTenant(tenantToEdit.id, {
          full_name: fullName.trim(),
          phone_number: normalizedPhone,
          id_card_number: idCardNumber.trim(),
          id_card_url: idCardUrl,
          emergency_contact_name: emergencyName.trim(),
          emergency_contact_phone: emergencyPhone ? normalizePhoneNumber(emergencyPhone) : undefined,
          emergency_contact_relation: emergencyRelation,
        });
        notify.success("Profil Penghuni Diperbarui", `Data ${fullName.trim()} berhasil disimpan.`);
      } else {
        await KostApiClient.createTenant({
          full_name: fullName.trim(),
          phone_number: normalizedPhone,
          id_card_number: idCardNumber.trim(),
          id_card_url: idCardUrl,
          emergency_contact_name: emergencyName.trim(),
          emergency_contact_phone: emergencyPhone ? normalizePhoneNumber(emergencyPhone) : undefined,
          emergency_contact_relation: emergencyRelation,
        });
        notify.success("Penghuni Didaftarkan", `Profil ${fullName.trim()} berhasil ditambahkan ke database.`);
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      notify.alert({
        title: "Gagal Menyimpan Data",
        message: err.message || "Terjadi kesalahan saat menghubungi server.",
        variant: "danger",
      });
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={tenantToEdit ? `Edit Penghuni: ${tenantToEdit.full_name}` : "Daftarkan Penghuni Baru"}
      description="Identitas KTP, nomor WhatsApp format E.164, dan kontak darurat."
      maxWidth="xl"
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
            {tenantToEdit ? "Simpan Perubahan" : "Daftarkan Penghuni"}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {/* Basic Info */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-name`}>Nama Lengkap *</label>
            <input
              id={`${formId}-name`}
              type="text"
              required
              placeholder="Contoh: Siti Nurhaliza"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="app-input"
            />
          </div>

          <div className="app-field">
            <label htmlFor={`${formId}-phone`}>Nomor WhatsApp Aktif *</label>
            <input
              id={`${formId}-phone`}
              type="tel"
              inputMode="tel"
              required
              placeholder="Contoh: 081234567890"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              className="app-input tabular-nums"
            />
            <p className="text-[11px] font-medium text-[var(--app-ink-muted)]">
              Otomatis dinormalisasi ke format E.164 (+62...) untuk notifikasi WA
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-nik`}>Nomor KTP / NIK (Opsional)</label>
            <input
              id={`${formId}-nik`}
              type="text"
              inputMode="numeric"
              maxLength={16}
              placeholder="16 Digit NIK"
              value={idCardNumber}
              onChange={(e) => setIdCardNumber(e.target.value)}
              className="app-input tabular-nums"
            />
          </div>

          {/* Upload Foto KTP */}
          <div className="app-field">
            <span className="app-label">Dokumen Foto KTP</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSimulateUploadKTP}
                className="flex min-h-[44px] sm:min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[13px] border border-dashed border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3.5 py-2.5 text-xs font-bold text-[var(--app-ink-strong)] transition-colors active:scale-[0.98] hover:bg-[var(--app-surface)]"
              >
                <UploadCloud className="h-4 w-4 text-[var(--app-ink)]" />
                <span>{idCardUrl ? "Ganti Foto KTP" : "Upload File Foto KTP"}</span>
              </button>
              {idCardUrl && (
                <Badge variant="success" className="gap-1 text-[10px]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Terunggah
                </Badge>
              )}
            </div>
          </div>
        </div>

        {/* Emergency Contact */}
        <div className="space-y-3 rounded-[18px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-3.5">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-[var(--app-ink-strong)]">
            Kontak Darurat (Keluarga / Wali)
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="app-field">
              <label htmlFor={`${formId}-em-name`}>Nama Kontak</label>
              <input
                id={`${formId}-em-name`}
                type="text"
                placeholder="Contoh: Ahmad Fauzi"
                value={emergencyName}
                onChange={(e) => setEmergencyName(e.target.value)}
                className="app-input bg-[var(--app-surface)]"
              />
            </div>
            <div className="app-field">
              <label htmlFor={`${formId}-em-rel`}>Hubungan / Relasi</label>
              <select
                id={`${formId}-em-rel`}
                value={emergencyRelation}
                onChange={(e) => setEmergencyRelation(e.target.value)}
                className="app-select bg-[var(--app-surface)]"
              >
                <option value="Orang Tua">Orang Tua</option>
                <option value="Suami / Istri">Suami / Istri</option>
                <option value="Kakak / Adik">Kakak / Adik</option>
                <option value="Wali / Teman">Wali / Teman</option>
              </select>
            </div>
            <div className="app-field">
              <label htmlFor={`${formId}-em-phone`}>Nomor HP Darurat</label>
              <input
                id={`${formId}-em-phone`}
                type="tel"
                inputMode="tel"
                placeholder="0812..."
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
                className="app-input bg-[var(--app-surface)] tabular-nums"
              />
            </div>
          </div>
        </div>
      </form>
    </Modal>
  );
}
