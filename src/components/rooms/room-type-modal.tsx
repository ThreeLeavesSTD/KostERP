"use client";

import React, { useState, useEffect, useId } from "react";
import {
  ImagePlus,
  UploadCloud,
  X,
  Loader2,
  Globe,
  Plus,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { RoomType } from "@/types";
import { KostApiClient } from "@/lib/api-client";
import { notify } from "@/lib/notify";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { formatRupiahInput, parseRupiahInput } from "@/lib/utils";

interface RoomTypeModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomTypeToEdit?: RoomType | null;
  onSuccess: () => void;
}

const COMMON_FACILITIES = [
  "AC",
  "Kamar Mandi Dalam",
  "Kamar Mandi Luar",
  "Kasur Springbed",
  "Lemari",
  "Lemari 2 Pintu",
  "Meja Belajar",
  "Water Heater",
  "Smart TV",
  "WiFi",
  "Balkon",
  "Dapur Pribadi",
  "Kulkas Mini",
];

export function RoomTypeModal({
  isOpen,
  onClose,
  roomTypeToEdit,
  onSuccess,
}: RoomTypeModalProps) {
  const formId = useId();
  const { activeBusiness, activeProperty } = useAuth();
  const [name, setName] = useState("");
  const [basePrice, setBasePrice] = useState<number>(1500000);
  const [roomSize, setRoomSize] = useState("");
  const [facilities, setFacilities] = useState<string[]>([
    "AC",
    "Kamar Mandi Dalam",
    "Kasur Springbed",
  ]);
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);

  const [isUploadingPhotos, setIsUploadingPhotos] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [customFacility, setCustomFacility] = useState("");

  useEffect(() => {
    if (roomTypeToEdit) {
      setName(roomTypeToEdit.name || "");
      setBasePrice(roomTypeToEdit.base_price || 0);
      setRoomSize(roomTypeToEdit.room_size || "");
      setFacilities(roomTypeToEdit.facilities || []);
      setDescription(roomTypeToEdit.description || "");
      setPhotos(roomTypeToEdit.photos || []);
      setIsActive(roomTypeToEdit.is_active ?? true);
    } else {
      setName("");
      setBasePrice(1500000);
      setRoomSize("3 x 4 m");
      setFacilities(["AC", "Kamar Mandi Dalam", "Kasur Springbed", "WiFi"]);
      setDescription("");
      setPhotos([]);
      setIsActive(true);
    }
  }, [roomTypeToEdit, isOpen]);

  const toggleFacility = (fac: string) => {
    if (facilities.includes(fac)) {
      setFacilities(facilities.filter((f) => f !== fac));
    } else {
      setFacilities([...facilities, fac]);
    }
  };

  const handleAddCustomFacility = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customFacility.trim()) return;
    const trimmed = customFacility.trim();
    if (!facilities.includes(trimmed)) {
      setFacilities([...facilities, trimmed]);
    }
    setCustomFacility("");
  };

  const handleUploadPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (!activeBusiness?.id || !activeProperty?.id) {
      notify.alert({
        title: "Workspace belum dipilih",
        message: "Pilih Bisnis & Kost Room aktif sebelum mengunggah foto kamar.",
        variant: "danger",
      });
      return;
    }

    setIsUploadingPhotos(true);
    const supabase = createClient();
    const newUrls: string[] = [...photos];

    try {
      const folderSlug = name
        ? name.toLowerCase().replace(/[^a-z0-9]+/g, "-")
        : "type";

      for (const file of Array.from(files)) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
        const path = `${activeBusiness.id}/${activeProperty.id}/room-types/${folderSlug}/${Date.now()}-${safeName}`;
        const { error } = await supabase.storage.from("room-photos").upload(path, file);

        if (error) {
          notify.alert({
            title: "Upload foto gagal",
            message: error.message,
            variant: "danger",
          });
          continue;
        }

        const { data } = supabase.storage.from("room-photos").getPublicUrl(path);
        if (data?.publicUrl) {
          newUrls.push(data.publicUrl);
        }
      }
      setPhotos(newUrls);
    } catch (err: any) {
      notify.alert({
        title: "Gagal Mengunggah Foto",
        message: err.message || "Terjadi kesalahan saat mengunggah foto tipe kamar.",
        variant: "danger",
      });
    } finally {
      setIsUploadingPhotos(false);
    }
  };

  const handleRemovePhoto = (urlToRemove: string) => {
    setPhotos(photos.filter((url) => url !== urlToRemove));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      notify.warning("Nama Tipe Kamar Wajib Diisi", "Silakan masukkan nama jenis/kategori kamar.");
      return;
    }

    setIsSubmitting(true);
    try {
      const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const payload: Partial<RoomType> = {
        name: name.trim(),
        slug,
        base_price: Number(basePrice) || 0,
        room_size: roomSize.trim(),
        facilities,
        description: description.trim(),
        photos,
        is_active: isActive,
      };

      if (roomTypeToEdit) {
        await KostApiClient.updateRoomType(roomTypeToEdit.id, payload);
        notify.success("Tipe Kamar Diperbarui", `Kategori "${name.trim()}" berhasil disimpan dan tersinkronisasi ke landing page.`);
      } else {
        await KostApiClient.createRoomType(payload);
        notify.success("Tipe Kamar Ditambahkan", `Kategori baru "${name.trim()}" berhasil dibuat.`);
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      notify.alert({
        title: "Gagal Menyimpan Tipe Kamar",
        message: err.message || "Terjadi kendala saat menghubungi server.",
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
      title={roomTypeToEdit ? `Edit Tipe: ${roomTypeToEdit.name}` : "Tambah Kategori / Tipe Kamar"}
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
            disabled={isSubmitting}
            className="flex-1 sm:flex-initial font-black shadow-honey-glow"
          >
            {isSubmitting ? "Menyimpan..." : roomTypeToEdit ? "Simpan Perubahan Tipe" : "Buat Tipe Kamar"}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {/* Sync Info Banner */}
        <div className="flex items-start gap-2.5 rounded-[16px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-3 text-xs font-medium text-[var(--app-ink)]">
          <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#FFF0CE] dark:bg-[#FFAD18]/20 text-[#B45D0E] dark:text-[#FFAD18]">
            <Globe className="h-3.5 w-3.5" />
          </div>
          <p className="leading-snug">
            Nama, tarif, ukuran, fasilitas, deskripsi, dan foto galeri{" "}
            <strong className="font-bold text-[var(--app-ink-strong)]">
              otomatis tersinkron ke landing page publik
            </strong>
            .
          </p>
        </div>

        {/* Basic Type Info */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="app-field sm:col-span-2">
            <label htmlFor={`${formId}-name`}>Nama Jenis / Tipe Kamar *</label>
            <input
              id={`${formId}-name`}
              type="text"
              required
              placeholder="Contoh: Deluxe AC, VIP Balcony, Standard AC"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="app-input"
            />
          </div>

          <div className="app-field">
            <label htmlFor={`${formId}-size`}>Ukuran Kamar</label>
            <input
              id={`${formId}-size`}
              type="text"
              placeholder="Contoh: 3 x 4 m"
              value={roomSize}
              onChange={(e) => setRoomSize(e.target.value)}
              className="app-input"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-price`}>Tarif Sewa Acuan (Rp/bln) *</label>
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

          <div className="app-field">
            <span className="app-label">Visibilitas Tipe Kamar</span>
            <SegmentedControl<"active" | "hidden">
              ariaLabel="Visibilitas Tipe Kamar"
              shape="rounded"
              fullWidth
              value={isActive ? "active" : "hidden"}
              onChange={(next) => setIsActive(next === "active")}
              options={[
                { value: "active", label: "Aktif (Tampil)" },
                { value: "hidden", label: "Sembunyikan" },
              ]}
            />
          </div>
        </div>

        {/* Fasilitas Standar Tipe Kamar */}
        <div className="app-field">
          <span className="app-label">Fasilitas Standar Tipe Ini</span>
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

          {/* Add custom facility */}
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              placeholder="Tambah fasilitas lain..."
              value={customFacility}
              onChange={(e) => setCustomFacility(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  if (e.nativeEvent.isComposing || e.keyCode === 229) {
                    return;
                  }
                  e.preventDefault();
                  handleAddCustomFacility(e);
                }
              }}
              className="app-input flex-1"
            />
            <Button
              type="button"
              variant="outline"
              onClick={handleAddCustomFacility}
              className="shrink-0 font-bold"
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Tambah
            </Button>
          </div>
        </div>

        {/* Galeri Foto Tipe Kamar (Showcase Landing Page) */}
        <div className="space-y-3 rounded-[18px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImagePlus className="h-4 w-4 text-[var(--app-ink-strong)]" />
              <span className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-[var(--app-ink-strong)]">
                Galeri Foto Showcase
              </span>
            </div>
            <Badge variant="outline" className="text-[10px] tabular-nums">
              {photos.length} Foto
            </Badge>
          </div>

          <p className="text-[11px] font-medium text-[var(--app-ink-muted)]">
            Foto ini tampil sebagai galeri utama tipe kamar di landing page publik.
          </p>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {photos.map((url, idx) => (
              <div
                key={url + idx}
                className="group relative aspect-video overflow-hidden rounded-[13px] border border-[var(--app-border)] bg-[var(--app-surface)]"
              >
                <img
                  src={url}
                  alt={`Tipe ${name} ${idx + 1}`}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  data-compact-target="true"
                  onClick={() => handleRemovePhoto(url)}
                  title="Hapus foto"
                  aria-label="Hapus foto"
                  className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-white transition-colors active:scale-90 hover:bg-rose-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}

            <label className="flex aspect-video cursor-pointer flex-col items-center justify-center rounded-[13px] border border-dashed border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)] transition-colors active:scale-[0.98] hover:text-[var(--app-ink-strong)]">
              {isUploadingPhotos ? (
                <div className="flex flex-col items-center gap-1">
                  <Loader2 className="h-5 w-5 animate-spin text-[var(--app-ink)]" />
                  <span className="text-[10px] font-bold">Mengunggah...</span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1 p-2 text-center">
                  <UploadCloud className="h-5 w-5" />
                  <span className="text-[10px] font-bold">+ Upload Foto</span>
                </div>
              )}
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={isUploadingPhotos}
                onChange={(e) => handleUploadPhotos(e.target.files)}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* Deskripsi / Keterangan Kamar (Landing Page) */}
        <div className="app-field">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`${formId}-desc`} className="flex items-center gap-1.5">
              <Globe className="h-3 w-3" />
              <span>Deskripsi Tipe Kamar</span>
            </label>
            <Badge variant="success" className="text-[10px]">
              Publik
            </Badge>
          </div>
          <textarea
            id={`${formId}-desc`}
            rows={3}
            placeholder="Contoh: Kamar Deluxe lantai 1 dengan pencahayaan alami yang baik, meja kerja lebar, kasur queen springbed empuk, dan kamar mandi dalam."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="app-textarea"
          />
          <p className="text-[11px] font-medium text-[var(--app-ink-muted)]">
            Tampil di landing page publik untuk memperkenalkan keunggulan tipe kamar ini.
          </p>
        </div>
      </form>
    </Modal>
  );
}
