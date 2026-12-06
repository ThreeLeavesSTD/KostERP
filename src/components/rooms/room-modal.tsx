"use client";

import React, { useState, useEffect, useId } from "react";
import { User, Globe, Layers, Info } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Room, RoomStatus, RoomType, Tenant } from "@/types";
import { KostApiClient } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { notify } from "@/lib/notify";
import { createClient } from "@/lib/supabase/client";
import { formatRupiah, formatRupiahInput, parseRupiahInput } from "@/lib/utils";

interface RoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomToEdit?: Room | null;
  onSuccess: () => void;
}

const COMMON_FACILITIES = [
  "AC",
  "Kamar Mandi Dalam",
  "Kamar Mandi Luar",
  "Kasur Springbed",
  "Lemari",
  "Meja Belajar",
  "Water Heater",
  "Smart TV",
  "WiFi",
  "Balkon",
];

export function RoomModal({ isOpen, onClose, roomToEdit, onSuccess }: RoomModalProps) {
  const formId = useId();
  const [roomNumber, setRoomNumber] = useState("");
  const [floor, setFloor] = useState(1);
  const [roomType, setRoomType] = useState("Standard AC");
  const [basePrice, setBasePrice] = useState(1500000);
  const [status, setStatus] = useState<RoomStatus>("available");
  const [facilities, setFacilities] = useState<string[]>([
    "AC",
    "Kamar Mandi Dalam",
    "Kasur Springbed",
  ]);
  const [notes, setNotes] = useState("");
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);

  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [selectedRoomTypeId, setSelectedRoomTypeId] = useState<string>("");
  const [isCustomType, setIsCustomType] = useState(false);

  // Relational Tenant Connection (Primary Key: Tenant.id)
  const [tenantsList, setTenantsList] = useState<Tenant[]>([]);
  const [selectedTenantId, setSelectedTenantId] = useState<string>("");
  const [leaseEndDate, setLeaseEndDate] = useState<string>("");

  useEffect(() => {
    let isMounted = true;

    Promise.all([
      KostApiClient.getTenants(),
      KostApiClient.getRoomTypes(),
    ])
      .then(([tenantsData, typesData]) => {
        if (!isMounted) return;
        setTenantsList(tenantsData);
        setRoomTypes(typesData);

        if (roomToEdit) {
          setRoomNumber(roomToEdit.room_number);
          setFloor(roomToEdit.floor);
          setRoomType(roomToEdit.room_type || "Standard AC");
          setBasePrice(roomToEdit.base_price);
          setStatus(roomToEdit.status);
          setFacilities(roomToEdit.facilities || []);
          setNotes(roomToEdit.notes || "");
          setDescription(roomToEdit.description || "");
          setPhotos(roomToEdit.photos || []);
          setSelectedTenantId(roomToEdit.tenant_id || roomToEdit.current_tenant?.id || "");
          setLeaseEndDate(roomToEdit.current_tenant?.end_date || "");

          const matchedType = typesData.find(
            (t) => t.id === roomToEdit.room_type_id || t.name.toLowerCase() === (roomToEdit.room_type || "").toLowerCase()
          );
          if (matchedType) {
            setSelectedRoomTypeId(matchedType.id);
            setIsCustomType(false);
          } else if (roomToEdit.room_type) {
            setIsCustomType(true);
          }
        } else {
          setRoomNumber("");
          setFloor(1);
          setStatus("available");
          setNotes("");
          setDescription("");
          setPhotos([]);
          setSelectedTenantId("");
          setLeaseEndDate("");

          if (typesData.length > 0) {
            const first = typesData[0];
            setSelectedRoomTypeId(first.id);
            setRoomType(first.name);
            setBasePrice(first.base_price);
            setFacilities(first.facilities || ["AC", "Kamar Mandi Dalam", "Kasur Springbed"]);
            setIsCustomType(false);
          } else {
            setRoomType("Standard AC");
            setBasePrice(1500000);
            setFacilities(["AC", "Kamar Mandi Dalam", "Kasur Springbed"]);
          }
        }
      })
      .catch((err) => console.error("Gagal memuat data kamar modal:", err));

    return () => {
      isMounted = false;
    };
  }, [roomToEdit, isOpen]);

  const handleRoomTypeSelect = (typeId: string) => {
    setSelectedRoomTypeId(typeId);
    const matched = roomTypes.find((rt) => rt.id === typeId);
    if (matched) {
      setRoomType(matched.name);
      setBasePrice(matched.base_price);
      if (matched.facilities && matched.facilities.length > 0) {
        setFacilities(matched.facilities);
      }
      if (matched.description) {
        setDescription(matched.description);
      }
    }
  };

  const toggleFacility = (fac: string) => {
    if (facilities.includes(fac)) {
      setFacilities(facilities.filter((f) => f !== fac));
    } else {
      setFacilities([...facilities, fac]);
    }
  };

  const handleTenantSelect = (tId: string) => {
    setSelectedTenantId(tId);
    if (tId) {
      setStatus("occupied");
      if (!leaseEndDate) {
        const nextYear = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10);
        setLeaseEndDate(nextYear);
      }
    } else if (status === "occupied") {
      setStatus("available");
    }
  };

  const selectedTenantObj = tenantsList.find((t) => t.id === selectedTenantId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomNumber.trim()) {
      notify.warning("Nomor Kamar Wajib Diisi", "Silakan masukkan nomor unit kamar.");
      return;
    }

    try {
      if (roomToEdit) {
        await KostApiClient.updateRoom(roomToEdit.id, {
          room_number: roomNumber.trim(),
          floor: Number(floor),
          room_type: roomType,
          room_type_id: selectedRoomTypeId || undefined,
          base_price: Number(basePrice),
          status,
          facilities,
          notes,
          description,
          photos,
        });

        notify.success("Kamar Diperbarui", `Perubahan data Kamar ${roomNumber.trim()} berhasil disimpan.`);
      } else {
        await KostApiClient.createRoom({
          room_number: roomNumber.trim(),
          floor: Number(floor),
          room_type: roomType,
          room_type_id: selectedRoomTypeId || undefined,
          base_price: Number(basePrice),
          status,
          facilities,
          notes,
          description,
          photos,
        });

        notify.success("Kamar Ditambahkan", `Kamar ${roomNumber.trim()} berhasil didaftarkan ke sistem.`);
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      notify.alert({
        title: "Gagal Menyimpan Kamar",
        message: err.message || "Terjadi kesalahan saat menghubungi server.",
        variant: "danger",
      });
    }
  };

  const selectedCategory = roomTypes.find(
    (t) => t.id === selectedRoomTypeId || t.name.toLowerCase() === roomType.toLowerCase()
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={roomToEdit ? `Edit Kamar ${roomToEdit.room_number}` : "Tambah Kamar Baru"}
      maxWidth="lg"
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="shrink-0 font-bold"
          >
            Batal
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="honey"
            className="flex-1 sm:flex-initial font-black shadow-honey-glow"
          >
            {roomToEdit ? "Simpan Perubahan" : "Simpan Unit Kamar"}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {/* Basic Room Info */}
        <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-3">
          <div className="app-field">
            <label htmlFor={`${formId}-number`}>Nomor Kamar *</label>
            <input
              id={`${formId}-number`}
              type="text"
              required
              placeholder="Contoh: 101"
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              className="app-input"
            />
          </div>
          <div className="app-field">
            <label htmlFor={`${formId}-floor`}>Lantai</label>
            <input
              id={`${formId}-floor`}
              type="number"
              inputMode="numeric"
              min={1}
              max={10}
              value={floor}
              onChange={(e) => setFloor(Math.max(1, Number(e.target.value) || 1))}
              className="app-input text-center tabular-nums"
            />
          </div>
        </div>

        {/* Tipe / Kategori Kamar & Tarif */}
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="app-field">
              <label htmlFor={`${formId}-category`}>Kategori / Tipe Kamar *</label>
              <select
                id={`${formId}-category`}
                value={isCustomType ? "__custom__" : selectedRoomTypeId || ""}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "__custom__") {
                    setIsCustomType(true);
                    setSelectedRoomTypeId("");
                  } else {
                    setIsCustomType(false);
                    handleRoomTypeSelect(val);
                  }
                }}
                className="app-select"
              >
                <option value="">-- Pilih Kategori Kamar --</option>
                {roomTypes.map((rt) => (
                  <option key={rt.id} value={rt.id}>
                    {rt.name}
                    {rt.room_size ? ` (${rt.room_size})` : ""} · {formatRupiah(rt.base_price)}/bln
                  </option>
                ))}
                <option value="__custom__">+ Input Nama Tipe Kustom...</option>
              </select>
            </div>

            <div className="app-field">
              <label htmlFor={`${formId}-price`}>Tarif Sewa Bulanan (Rp) *</label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[var(--app-ink-muted)]">
                  Rp
                </span>
                <input
                  id={`${formId}-price`}
                  type="text"
                  inputMode="numeric"
                  required
                  placeholder="1.500.000"
                  value={formatRupiahInput(basePrice)}
                  onChange={(e) => setBasePrice(parseRupiahInput(e.target.value))}
                  className="app-input pl-10 tabular-nums"
                />
              </div>
            </div>
          </div>

          {isCustomType && (
            <div className="app-field">
              <label htmlFor={`${formId}-custom-type`}>Nama Tipe Kamar Kustom *</label>
              <input
                id={`${formId}-custom-type`}
                type="text"
                required
                placeholder="Contoh: Studio Executive"
                value={roomType}
                onChange={(e) => setRoomType(e.target.value)}
                className="app-input"
              />
            </div>
          )}

          {/* Connected Room Type Showcase Card */}
          {selectedCategory && (
            <div className="flex items-center justify-between gap-3 rounded-[16px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-3">
              <div className="flex min-w-0 items-center gap-3">
                {selectedCategory.photos?.[0] ? (
                  <img
                    src={selectedCategory.photos[0]}
                    alt={selectedCategory.name}
                    loading="lazy"
                    decoding="async"
                    className="h-11 w-11 shrink-0 rounded-[11px] border border-[var(--app-border-soft)] object-cover"
                  />
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] border border-[var(--app-border)] bg-[var(--app-surface)]">
                    <Layers className="h-5 w-5 text-[#F98419] dark:text-[#FFAD18]" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-xs font-extrabold text-[var(--app-ink-strong)]">
                      {selectedCategory.name}
                    </span>
                    {selectedCategory.room_size && (
                      <Badge variant="outline" className="text-[10px]">
                        {selectedCategory.room_size}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] font-medium text-[var(--app-ink-muted)]">
                    {selectedCategory.description ||
                      `Foto & galeri unit ${roomNumber || "ini"} mengikuti kategori showcase ini.`}
                  </p>
                </div>
              </div>
              <Badge variant="success" className="shrink-0 gap-1 text-[10px]">
                <Globe className="h-3 w-3" /> Sync Web
              </Badge>
            </div>
          )}
        </div>

        {/* Status Kamar (Gliding Segmented Pill) */}
        <div className="app-field">
          <span className="app-label">Status Unit Kamar</span>
          <SegmentedControl<RoomStatus>
            ariaLabel="Status Unit Kamar"
            shape="rounded"
            fullWidth
            value={status}
            onChange={(next) => {
              setStatus(next);
              if (next === "available") {
                setSelectedTenantId("");
              }
            }}
            options={[
              { value: "available", label: "Siap Huni" },
              { value: "occupied", label: "Terisi" },
              { value: "maintenance", label: "Perbaikan" },
            ]}
          />
        </div>

        {/* PENGHUNI KAMAR */}
        <div className="space-y-2.5 rounded-[18px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={`${formId}-tenant`}
              className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.06em] text-[var(--app-ink-muted)]"
            >
              <User className="h-3.5 w-3.5" />
              <span>Penghuni Kamar</span>
            </label>
            {selectedTenantObj ? (
              <Badge variant="success" className="text-[10px]">
                Penyewa Aktif
              </Badge>
            ) : (
              <Badge variant="outline" className="text-[10px]">
                Kamar Kosong
              </Badge>
            )}
          </div>

          <select
            id={`${formId}-tenant`}
            value={selectedTenantId}
            onChange={(e) => handleTenantSelect(e.target.value)}
            className="app-select bg-[var(--app-surface)]"
          >
            <option value="">-- Pilih Penghuni (atau Kosongkan) --</option>
            {tenantsList.map((t) => (
              <option key={t.id} value={t.id}>
                {t.full_name} · {t.phone_number}
                {t.id_card_number ? ` (NIK: ${t.id_card_number})` : ""}
              </option>
            ))}
          </select>

          <p className="text-[11px] font-medium leading-snug text-[var(--app-ink-muted)]">
            Pilih penghuni terdaftar agar kontak dan penagihan langsung terhubung ke kamar ini.
          </p>

          {/* Connected Tenant Live Preview */}
          {selectedTenantObj && (
            <div className="space-y-2 rounded-[13px] border border-[var(--app-border)] bg-[var(--app-surface)] p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#3A2419] text-xs font-black text-[#FFAD18]">
                    {selectedTenantObj.full_name[0]}
                  </div>
                  <div className="min-w-0">
                    <h4 className="truncate text-xs font-extrabold text-[var(--app-ink-strong)]">
                      {selectedTenantObj.full_name}
                    </h4>
                    <p className="text-[11px] font-medium text-[var(--app-ink-muted)]">
                      Penghuni Terdaftar
                    </p>
                  </div>
                </div>
                <Badge variant="success" className="text-[10px]">
                  Data Terhubung
                </Badge>
              </div>

              <div className="grid grid-cols-1 gap-1.5 border-t border-[var(--app-border-soft)] pt-2 text-[11px] sm:grid-cols-2">
                <div className="tabular-nums">
                  <span className="text-[var(--app-ink-muted)]">WhatsApp: </span>
                  <span className="font-bold text-[var(--app-ink-strong)]">
                    {selectedTenantObj.phone_number}
                  </span>
                </div>
                <div className="tabular-nums">
                  <span className="text-[var(--app-ink-muted)]">NIK KTP: </span>
                  <span className="font-bold text-[var(--app-ink-strong)]">
                    {selectedTenantObj.id_card_number || "-"}
                  </span>
                </div>
                {selectedTenantObj.emergency_contact_name && (
                  <div className="sm:col-span-2">
                    <span className="text-[var(--app-ink-muted)]">Kontak Darurat: </span>
                    <span className="font-semibold text-[var(--app-ink-strong)]">
                      {selectedTenantObj.emergency_contact_name} (
                      {selectedTenantObj.emergency_contact_phone})
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Fasilitas Kamar */}
        <div className="app-field">
          <span className="app-label">Fasilitas Kamar Bawaan</span>
          <div className="flex flex-wrap gap-2">
            {COMMON_FACILITIES.map((fac) => {
              const isSelected = facilities.includes(fac);
              return (
                <button
                  type="button"
                  key={fac}
                  data-compact-target="true"
                  data-selected={isSelected ? "true" : undefined}
                  aria-pressed={isSelected}
                  onClick={() => toggleFacility(fac)}
                  className="app-chip"
                >
                  {fac}
                </button>
              );
            })}
          </div>
        </div>

        {/* Keterangan Tambahan Unit (Opsional) */}
        <div className="app-field">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`${formId}-desc`} className="flex items-center gap-1.5">
              <Info className="h-3 w-3" />
              <span>Keterangan Unit {roomNumber || ""} (Opsional)</span>
            </label>
            <span className="text-[10px] font-semibold text-[var(--app-ink-muted)]">
              Unit Spesifik
            </span>
          </div>
          <textarea
            id={`${formId}-desc`}
            rows={2}
            placeholder="Contoh: Unit sudut dengan sirkulasi angin sepoi-sepoi, dekat tangga utama."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="app-textarea"
          />
        </div>

        {/* Catatan Kamar (Internal Pengelola) */}
        <div className="app-field">
          <label htmlFor={`${formId}-notes`}>Catatan Internal Pengelola</label>
          <textarea
            id={`${formId}-notes`}
            rows={2}
            placeholder="Contoh: Dekat pintu gerbang depan, meteran listrik nomor 4"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="app-textarea"
          />
        </div>
      </form>
    </Modal>
  );
}
