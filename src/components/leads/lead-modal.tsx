"use client";

import React, { useState, useEffect, useId } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Lead, LeadChannel, LeadStatus, UserProfile } from "@/types";
import { KostApiClient } from "@/lib/api-client";
import { formatRupiahInput, parseRupiahInput, normalizePhoneNumber } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { Flame, User, Phone, Tag, Calendar } from "lucide-react";

interface LeadModalProps {
  isOpen: boolean;
  onClose: () => void;
  leadToEdit?: Lead | null;
  onSuccess: () => void;
  existingRoomTypes?: string[];
}

const CHANNELS: { value: LeadChannel; label: string }[] = [
  { value: "whatsapp", label: "WhatsApp" },
  { value: "landing_page", label: "Landing Page" },
  { value: "instagram", label: "Instagram" },
  { value: "tiktok", label: "TikTok" },
  { value: "facebook", label: "Facebook" },
  { value: "referral", label: "Rekomendasi / Teman" },
  { value: "marketplace", label: "Marketplace / Mamikos / OLX" },
  { value: "walk_in", label: "Datang Langsung (Walk-in)" },
  { value: "other", label: "Lainnya" },
];

const STATUSES: { value: LeadStatus; label: string }[] = [
  { value: "new", label: "Baru (New)" },
  { value: "contacted", label: "Dihubungi (Contacted)" },
  { value: "follow_up", label: "Perlu Follow-up" },
  { value: "survey_scheduled", label: "Survey Terjadwal" },
  { value: "survey_done", label: "Survey Selesai" },
  { value: "negotiation", label: "Negosiasi" },
  { value: "won", label: "Deal / Won" },
  { value: "lost", label: "Gagal / Lost" },
];

export function LeadModal({
  isOpen,
  onClose,
  leadToEdit,
  onSuccess,
  existingRoomTypes = ["Standard", "Deluxe", "VIP", "Executive"],
}: LeadModalProps) {
  const formId = useId();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [channel, setChannel] = useState<LeadChannel>("whatsapp");
  const [landingPageCampaign, setLandingPageCampaign] = useState("");
  const [preferredRoomType, setPreferredRoomType] = useState("");
  const [budgetMin, setBudgetMin] = useState<string>("");
  const [budgetMax, setBudgetMax] = useState<string>("");
  const [preferredMoveInDate, setPreferredMoveInDate] = useState("");
  const [isWarm, setIsWarm] = useState(false);
  const [status, setStatus] = useState<LeadStatus>("new");
  const [assignedStaffId, setAssignedStaffId] = useState("");
  const [followUpAt, setFollowUpAt] = useState("");
  const [notes, setNotes] = useState("");

  const [staffList, setStaffList] = useState<UserProfile[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      KostApiClient.getStaff()
        .then((staff) => setStaffList(staff))
        .catch((err) => console.error("Gagal memuat staff:", err));
    }
  }, [isOpen]);

  useEffect(() => {
    if (leadToEdit) {
      setName(leadToEdit.name || "");
      setPhone(leadToEdit.phone || "");
      setChannel(leadToEdit.channel || "whatsapp");
      setLandingPageCampaign(leadToEdit.landing_page_campaign || "");
      setPreferredRoomType(leadToEdit.preferred_room_type || "");
      setBudgetMin(leadToEdit.budget_min !== undefined && leadToEdit.budget_min !== null ? String(leadToEdit.budget_min) : "");
      setBudgetMax(leadToEdit.budget_max !== undefined && leadToEdit.budget_max !== null ? String(leadToEdit.budget_max) : "");
      setPreferredMoveInDate(leadToEdit.preferred_move_in_date || "");
      setIsWarm(Boolean(leadToEdit.is_warm));
      setStatus(leadToEdit.status || "new");
      setAssignedStaffId(leadToEdit.assigned_staff_id || "");
      if (leadToEdit.follow_up_at) {
        try {
          const d = new Date(leadToEdit.follow_up_at);
          // format YYYY-MM-DDTHH:mm
          const localIso = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
          setFollowUpAt(localIso);
        } catch {
          setFollowUpAt("");
        }
      } else {
        setFollowUpAt("");
      }
      setNotes(leadToEdit.notes || "");
    } else {
      setName("");
      setPhone("");
      setChannel("whatsapp");
      setLandingPageCampaign("");
      setPreferredRoomType("");
      setBudgetMin("");
      setBudgetMax("");
      setPreferredMoveInDate("");
      setIsWarm(false);
      setStatus("new");
      setAssignedStaffId("");
      setFollowUpAt("");
      setNotes("");
    }
  }, [leadToEdit, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      notify.warning("Nama Wajib Diisi", "Silakan masukkan nama calon penghuni.");
      return;
    }

    if (!phone.trim()) {
      notify.warning("Nomor WhatsApp Wajib Diisi", "Silakan masukkan nomor telepon / WhatsApp lead.");
      return;
    }

    const normalizedPhone = normalizePhoneNumber(phone.trim());

    setIsSubmitting(true);
    try {
      const payload: Partial<Lead> = {
        name: name.trim(),
        phone: normalizedPhone,
        channel,
        landing_page_campaign: landingPageCampaign.trim() || undefined,
        preferred_room_type: preferredRoomType.trim() || undefined,
        budget_min: budgetMin !== "" ? Number(budgetMin) : undefined,
        budget_max: budgetMax !== "" ? Number(budgetMax) : undefined,
        preferred_move_in_date: preferredMoveInDate || undefined,
        is_warm: isWarm,
        status,
        assigned_staff_id: assignedStaffId || undefined,
        follow_up_at: followUpAt ? new Date(followUpAt).toISOString() : undefined,
        notes: notes.trim() || undefined,
      };

      if (leadToEdit) {
        await KostApiClient.updateLead(leadToEdit.id, payload);
        notify.success("Lead Diperbarui", `Data ${name.trim()} berhasil diperbarui.`);
      } else {
        await KostApiClient.createLead(payload);
        notify.success("Lead Berhasil Disimpan", `Data calon penghuni ${name.trim()} berhasil disimpan (dedup aktif).`);
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      console.error("Gagal simpan lead:", err);
      notify.alert({
        title: "Gagal Menyimpan Lead",
        message: err.message || "Terjadi kesalahan saat menyimpan data lead.",
        variant: "danger",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={leadToEdit ? "Edit Data Lead" : "Tambah Calon Penghuni"}
      description="Informasi prospek penyewa, preferensi kamar, serta status pipeline follow-up."
      maxWidth="xl"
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
            disabled={isSubmitting}
            className="flex-1 sm:flex-initial font-black shadow-honey-glow"
          >
            {isSubmitting ? "Menyimpan..." : leadToEdit ? "Simpan Perubahan" : "Tambah Lead"}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {/* Nama & Telepon (Wajib) */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-name`}>Nama Lengkap *</label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--app-ink-muted)]" />
              <input
                id={`${formId}-name`}
                type="text"
                required
                placeholder="cth: Sarah Amanda"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="app-input pl-10"
              />
            </div>
          </div>

          <div className="app-field">
            <label htmlFor={`${formId}-phone`}>Nomor WhatsApp / HP *</label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--app-ink-muted)]" />
              <input
                id={`${formId}-phone`}
                type="tel"
                inputMode="tel"
                required
                placeholder="cth: 08123456789"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="app-input pl-10 tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Channel & Campaign */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-channel`}>Channel Sumber Lead</label>
            <select
              id={`${formId}-channel`}
              value={channel}
              onChange={(e) => setChannel(e.target.value as LeadChannel)}
              className="app-select"
            >
              {CHANNELS.map((ch) => (
                <option key={ch.value} value={ch.value}>
                  {ch.label}
                </option>
              ))}
            </select>
          </div>

          <div className="app-field">
            <label htmlFor={`${formId}-campaign`}>Campaign / Tag Promosi</label>
            <div className="relative">
              <Tag className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--app-ink-muted)]" />
              <input
                id={`${formId}-campaign`}
                type="text"
                placeholder="cth: promo-agustus / ig-ads"
                value={landingPageCampaign}
                onChange={(e) => setLandingPageCampaign(e.target.value)}
                className="app-input pl-10"
              />
            </div>
          </div>
        </div>

        {/* Preferensi Kamar & Tanggal Masuk */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-roomtype`}>Tipe Kamar Diminati</label>
            <input
              id={`${formId}-roomtype`}
              type="text"
              list="room-types-list"
              placeholder="cth: Deluxe / Standard AC"
              value={preferredRoomType}
              onChange={(e) => setPreferredRoomType(e.target.value)}
              className="app-input"
            />
            <datalist id="room-types-list">
              {existingRoomTypes.map((rt) => (
                <option key={rt} value={rt} />
              ))}
            </datalist>
          </div>

          <div className="app-field">
            <label htmlFor={`${formId}-movein`}>Rencana Tanggal Masuk</label>
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--app-ink-muted)]" />
              <input
                id={`${formId}-movein`}
                type="date"
                value={preferredMoveInDate}
                onChange={(e) => setPreferredMoveInDate(e.target.value)}
                className="app-input pl-10 tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Budget Min & Max */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-bmin`}>Budget Minimal (Rp)</label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[var(--app-ink-muted)]">
                Rp
              </span>
              <input
                id={`${formId}-bmin`}
                type="text"
                inputMode="numeric"
                placeholder="1.500.000"
                value={budgetMin ? formatRupiahInput(Number(budgetMin)) : ""}
                onChange={(e) => {
                  const val = parseRupiahInput(e.target.value);
                  setBudgetMin(val > 0 ? String(val) : "");
                }}
                className="app-input pl-10 tabular-nums"
              />
            </div>
          </div>

          <div className="app-field">
            <label htmlFor={`${formId}-bmax`}>Budget Maksimal (Rp)</label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[var(--app-ink-muted)]">
                Rp
              </span>
              <input
                id={`${formId}-bmax`}
                type="text"
                inputMode="numeric"
                placeholder="2.500.000"
                value={budgetMax ? formatRupiahInput(Number(budgetMax)) : ""}
                onChange={(e) => {
                  const val = parseRupiahInput(e.target.value);
                  setBudgetMax(val > 0 ? String(val) : "");
                }}
                className="app-input pl-10 tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Status Pipeline & Warm Lead Toggle */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-status`}>Status Pipeline</label>
            <select
              id={`${formId}-status`}
              value={status}
              onChange={(e) => setStatus(e.target.value as LeadStatus)}
              className="app-select"
            >
              {STATUSES.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>

          <div className="app-field">
            <span className="app-label">Prioritas Prospek</span>
            <button
              type="button"
              aria-pressed={isWarm}
              onClick={() => setIsWarm(!isWarm)}
              className={`flex min-h-[44px] sm:min-h-[48px] w-full items-center justify-between rounded-[13px] border px-3.5 py-2 text-xs font-bold transition-all active:scale-[0.98] ${
                isWarm
                  ? "border-amber-400/70 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                  : "border-[var(--app-border)] bg-[var(--app-surface-subtle)] text-[var(--app-ink-muted)]"
              }`}
            >
              <span className="flex items-center gap-2">
                <Flame
                  className={`h-4 w-4 ${
                    isWarm ? "fill-amber-500 text-amber-500" : "text-[var(--app-ink-muted)]"
                  }`}
                />
                <span>{isWarm ? "Warm Lead (Prioritas)" : "Lead Reguler"}</span>
              </span>
              <span
                className={`h-3 w-3 rounded-full ${
                  isWarm ? "bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.7)]" : "bg-neutral-400/50"
                }`}
              />
            </button>
          </div>
        </div>

        {/* Staff Assignment & Follow-Up Date */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-staff`}>Tugaskan ke Staff</label>
            <select
              id={`${formId}-staff`}
              value={assignedStaffId}
              onChange={(e) => setAssignedStaffId(e.target.value)}
              className="app-select"
            >
              <option value="">-- Belum Ditugaskan --</option>
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} ({s.role_name || s.role})
                </option>
              ))}
            </select>
          </div>

          <div className="app-field">
            <label htmlFor={`${formId}-followup`}>Jadwal Follow-Up</label>
            <input
              id={`${formId}-followup`}
              type="datetime-local"
              value={followUpAt}
              onChange={(e) => setFollowUpAt(e.target.value)}
              className="app-input tabular-nums"
            />
          </div>
        </div>

        {/* Catatan Prospek */}
        <div className="app-field">
          <label htmlFor={`${formId}-notes`}>Catatan & Kebutuhan Khusus</label>
          <textarea
            id={`${formId}-notes`}
            rows={3}
            placeholder="cth: Butuh kamar ber-AC yang ada parkir mobil, mau masuk awal bulan depan..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="app-textarea"
          />
        </div>
      </form>
    </Modal>
  );
}

export default LeadModal;
