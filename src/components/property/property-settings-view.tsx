"use client";

import React, { useState, useEffect } from "react";
import {
  Building2,
  Save,
  CheckCircle2,
  MapPin,
  Phone,
  FileText,
  ShieldAlert,
  Sparkles,
  ImagePlus,
  UploadCloud,
  X,
  Loader2,
  Globe,
  ExternalLink,
} from "lucide-react";
import { UserRole, Property } from "@/types";
import { KostApiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/client";

interface PropertySettingsViewProps {
  currentRole: UserRole;
}

export function PropertySettingsView({ currentRole }: PropertySettingsViewProps) {
  const { activeBusiness, activeProperty, refreshProfile } = useAuth();
  const [property, setProperty] = useState<Property | null>(null);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [phone, setPhone] = useState("");
  const [description, setDescription] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [publicShowcaseEnabled, setPublicShowcaseEnabled] = useState(false);
  const [publicSlug, setPublicSlug] = useState("");
  const [isUploadingCover, setIsUploadingCover] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaved, setIsSaved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Owner-only guard
  const isOwner = currentRole === "owner";

  const applyPropertyFields = (p: Property) => {
    setProperty(p);
    setName(p.name || "");
    setAddress(p.address || "");
    setCity(p.city || "");
    setPhone(p.phone || "");
    setDescription(p.description || "");
    setCoverImage(p.cover_image || "");
    setPublicShowcaseEnabled(Boolean(p.public_showcase_enabled));
    setPublicSlug(p.public_slug || "");
  };

  const loadData = async () => {
    setIsLoading(true);
    try {
      const props = await KostApiClient.getProperties();
      const target =
        (activeProperty?.id && props.find((p) => p.id === activeProperty.id)) ||
        activeProperty ||
        props[0] ||
        null;
      if (target) {
        applyPropertyFields(target);
      }
    } catch (err) {
      console.error("Gagal memuat pengaturan properti:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeProperty?.id]);

  const handleUploadCover = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const businessId = activeBusiness?.id || property?.business_id;
    const propertyId = activeProperty?.id || property?.id;
    if (!businessId || !propertyId) {
      alert("Pilih Bisnis & Kost Room aktif terlebih dahulu sebelum mengunggah foto sampul.");
      return;
    }
    const file = files[0];
    setIsUploadingCover(true);
    const supabase = createClient();
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
      const path = `${businessId}/${propertyId}/property-cover/${Date.now()}-${safeName}`;
      const { error } = await supabase.storage.from("room-photos").upload(path, file);
      if (error) {
        alert(`Gagal mengunggah foto sampul: ${error.message}`);
        return;
      }
      const { data } = supabase.storage.from("room-photos").getPublicUrl(path);
      if (data?.publicUrl) {
        setCoverImage(data.publicUrl);
      }
    } catch (err: any) {
      alert(`Gagal mengunggah foto sampul: ${err.message}`);
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!property) return;

    if (!name.trim()) {
      alert("Nama properti wajib diisi.");
      return;
    }

    if (!address.trim()) {
      alert("Alamat properti wajib diisi.");
      return;
    }

    const normalizedSlug = publicSlug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "");

    setIsSubmitting(true);
    try {
      const updated = await KostApiClient.updateProperty(property.id, {
        name: name.trim(),
        address: address.trim(),
        city: city.trim(),
        phone: phone.trim(),
        description: description.trim(),
        cover_image: coverImage.trim(),
        public_showcase_enabled: publicShowcaseEnabled,
        public_slug: normalizedSlug || undefined,
      });

      applyPropertyFields(updated);
      await refreshProfile({
        businessId: activeBusiness?.id || updated.business_id,
        propertyId: updated.id,
      });

      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 2500);
    } catch (err: any) {
      alert(`Gagal menyimpan pengaturan properti: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOwner) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] text-center p-6 bg-white dark:bg-[#18181B] rounded-3xl shadow-spatial border border-neutral-100 dark:border-white/10">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 mb-4">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <h3 className="text-base font-black text-neutral-900 dark:text-white">
          Akses Ditolak
        </h3>
        <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 mt-1 max-w-sm">
          Akses ditolak — hanya Owner yang dapat mengubah pengaturan properti.
        </p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-neutral-900 border-t-transparent dark:border-white" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header Utama */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="app-page-title">
              Pengaturan Properti
            </h2>
            <Badge variant="honey">Owner</Badge>
          </div>
          <p className="app-page-subtitle mt-1">
            Identitas properti ini tampil sebagai judul BeeKost, lokasi header, dan template WhatsApp penagihan.
          </p>
        </div>

        {/* Live Preview Pill */}
        <div className="hidden sm:flex items-center gap-2 rounded-full bg-[var(--app-surface)] px-4 py-2 text-xs font-bold text-[var(--app-ink)] shadow-spatial border border-[var(--app-border)] shrink-0">
          <Building2 className="h-4 w-4 text-[var(--app-ink-muted)] shrink-0" />
          <span className="font-extrabold">{name || "Nama Properti"}</span>
          <span className="text-[var(--app-ink-subtle)]">·</span>
          <span className="text-[var(--app-ink-muted)] font-medium truncate max-w-[150px]">
            {city || "Kota"}
          </span>
        </div>
      </div>

      {/* Success Notification Banner */}
      {isSaved && (
        <div className="flex items-center gap-2.5 rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800 border border-emerald-200 shadow-xs dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900 animate-in fade-in slide-in-from-top-2 duration-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>Pengaturan properti berhasil disimpan dan langsung diperbarui ke sistem!</span>
        </div>
      )}

      {/* Form Settings Card */}
      <form onSubmit={handleSave} className="space-y-6">
        <div className="rounded-3xl bg-[#FFFDF8] p-6 shadow-spatial border border-[#EADBC8] dark:bg-[#251915] dark:border-[#513C30] space-y-5">
          {/* Section 1: Nama & Kontak */}
          <div>
            <h3 className="text-xs font-extrabold text-[#8F7968] dark:text-[#C8B5A5] uppercase tracking-wider mb-4 flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-[#F98419] dark:text-[#FFAD18]" />
              <span>Identitas & Kontak Utama</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Nama Properti */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#382317] dark:text-[#FFF3E5] mb-1.5 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-[#8F7968]" />
                  <span>Nama Properti Kost</span>
                  <span className="text-[#B85B48]">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Kost Putri Graha Asri"
                  required
                  className="w-full rounded-2xl border border-[#EADBC8] bg-[#FFF6E3] px-4 py-2.5 text-xs font-bold text-[#382317] focus:bg-[#FFFDF8] focus:ring-2 focus:ring-[#FFAD18] focus:outline-none dark:bg-[#35231C] dark:border-[#513C30] dark:text-[#FFF3E5] transition-all"
                />
                <p className="text-[10px] font-semibold text-[#8F7968] dark:text-[#C8B5A5] mt-1">
                  Nama ini akan menjadi judul utama aplikasi pada bilah header kiri atas.
                </p>
              </div>

              {/* Kota */}
              <div>
                <label className="block text-xs font-bold text-[#382317] dark:text-[#FFF3E5] mb-1.5 flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[#8F7968]" />
                  <span>Kota / Wilayah</span>
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Contoh: Depok"
                  className="w-full rounded-2xl border border-[#EADBC8] bg-[#FFF6E3] px-4 py-2.5 text-xs font-bold text-[#382317] focus:bg-[#FFFDF8] focus:ring-2 focus:ring-[#FFAD18] focus:outline-none dark:bg-[#35231C] dark:border-[#513C30] dark:text-[#FFF3E5] transition-all"
                />
              </div>

              {/* Telepon / WhatsApp */}
              <div>
                <label className="block text-xs font-bold text-[#382317] dark:text-[#FFF3E5] mb-1.5 flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-[#8F7968]" />
                  <span>No. WhatsApp / Telepon Pengelola</span>
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Contoh: +6281234567890"
                  className="w-full rounded-2xl border border-[#EADBC8] bg-[#FFF6E3] px-4 py-2.5 text-xs font-bold text-[#382317] focus:bg-[#FFFDF8] focus:ring-2 focus:ring-[#FFAD18] focus:outline-none dark:bg-[#35231C] dark:border-[#513C30] dark:text-[#FFF3E5] transition-all"
                />
              </div>
            </div>
          </div>

          <div className="h-px bg-[#EADBC8]/70 dark:bg-[#513C30] my-4" />

          {/* Section 2: Alamat & Keterangan */}
          <div>
            <h3 className="text-xs font-extrabold text-[#8F7968] dark:text-[#C8B5A5] uppercase tracking-wider mb-4 flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-[#8F7968]" />
              <span>Lokasi & Deskripsi Gedung</span>
            </h3>

            <div className="space-y-4">
              {/* Alamat Lengkap */}
              <div>
                <label className="block text-xs font-bold text-[#382317] dark:text-[#FFF3E5] mb-1.5">
                  <span>Alamat Lengkap</span>
                  <span className="text-[#B85B48] ml-1">*</span>
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Contoh: Jl. Margonda Raya No. 45, Beji"
                  required
                  className="w-full rounded-2xl border border-[#EADBC8] bg-[#FFF6E3] px-4 py-2.5 text-xs font-bold text-[#382317] focus:bg-[#FFFDF8] focus:ring-2 focus:ring-[#FFAD18] focus:outline-none dark:bg-[#35231C] dark:border-[#513C30] dark:text-[#FFF3E5] transition-all"
                />
                <p className="text-[10px] font-semibold text-[#8F7968] dark:text-[#C8B5A5] mt-1">
                  Ditampilkan pada kapsul lokasi di pojok kanan atas dan digunakan di invoice WhatsApp.
                </p>
              </div>

              {/* Keterangan Properti (Deskripsi) */}
              <div>
                <label className="block text-xs font-bold text-[#382317] dark:text-[#FFF3E5] mb-1.5 flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-[#8F7968]" />
                  <span>Keterangan Properti (Fasilitas, Kebijakan, & Target)</span>
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Contoh: Kost putri dekat kampus UI, WiFi dedicated + AC, keamanan CCTV 24 jam, parkir motor luas."
                  className="w-full rounded-2xl border border-[#EADBC8] bg-[#FFF6E3] p-4 text-xs font-medium text-[#382317] focus:bg-[#FFFDF8] focus:ring-2 focus:ring-[#FFAD18] focus:outline-none dark:bg-[#35231C] dark:border-[#513C30] dark:text-[#FFF3E5] transition-all leading-relaxed"
                />
                <p className="text-[10px] font-semibold text-neutral-400 mt-1">
                  Deskripsi singkat properti (fasilitas, target penghuni, lokasi).
                </p>
              </div>

              {/* Foto Sampul Properti (Cover Hero Image) */}
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5 flex items-center gap-1.5">
                  <ImagePlus className="h-3.5 w-3.5 text-neutral-400" />
                  <span>Foto Sampul Properti (Hero Landing Page)</span>
                </label>

                {coverImage ? (
                  <div className="relative aspect-video max-w-md rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 shadow-spatial mb-2">
                    <img
                      src={coverImage}
                      alt="Cover Properti"
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setCoverImage("")}
                      title="Hapus foto sampul"
                      className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-white hover:bg-rose-600 transition-colors shadow-md"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <label className="flex aspect-video max-w-md cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-neutral-300 hover:border-neutral-500 bg-neutral-50/50 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800/40 dark:hover:bg-neutral-800 transition-all text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200">
                    {isUploadingCover ? (
                      <div className="flex flex-col items-center gap-1.5">
                        <Loader2 className="h-6 w-6 animate-spin text-neutral-600 dark:text-neutral-300" />
                        <span className="text-xs font-bold">Mengunggah Foto Sampul...</span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-center p-4">
                        <UploadCloud className="h-7 w-7 text-neutral-400" />
                        <span className="text-xs font-bold">Pilih Foto Sampul Properti</span>
                        <span className="text-[10px] text-neutral-400">Format gambar (JPG, PNG, WebP)</span>
                      </div>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={isUploadingCover}
                      onChange={(e) => handleUploadCover(e.target.files)}
                      className="hidden"
                    />
                  </label>
                )}
                <p className="text-[10px] font-semibold text-neutral-400 mt-1">
                  Foto ini akan tampil sebagai banner hero utama di landing page publik kost Anda.
                </p>
              </div>

              {/* Katalog Publik & Webhook Showcase */}
              <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-800 dark:text-neutral-200">
                      <Globe className="h-3.5 w-3.5 text-emerald-500" />
                      <span>Katalog Publik Kost Room</span>
                    </div>
                    <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                      Ekspos ketersediaan unit & foto tipe kamar lewat endpoint showcase publik terpisah per properti.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={publicShowcaseEnabled}
                    onClick={() => setPublicShowcaseEnabled((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFAD18] ${
                      publicShowcaseEnabled ? "bg-[#397A54]" : "bg-[#EADBC8] dark:bg-[#513C30]"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-[#FFFDF8] shadow transition ${
                        publicShowcaseEnabled ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#382317] dark:text-[#FFF3E5] mb-1">
                    Slug Publik Properti
                  </label>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="text"
                      value={publicSlug}
                      onChange={(e) => setPublicSlug(e.target.value)}
                      placeholder="contoh: kost-putri-depok-1"
                      className="flex-1 rounded-xl border border-[#EADBC8] bg-[#FFFDF8] px-3 py-2 text-xs font-semibold text-[#382317] focus:ring-2 focus:ring-[#FFAD18] focus:outline-none dark:bg-[#35231C] dark:border-[#513C30] dark:text-[#FFF3E5]"
                    />
                    {publicShowcaseEnabled && publicSlug.trim() && (
                      <a
                        href={`/api/public/showcase/${publicSlug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-")}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFFDF8] dark:bg-[#35231C] border border-[#EADBC8] dark:border-[#513C30] px-3 py-2 text-[11px] font-bold text-[#382317] dark:text-[#FFF3E5] hover:bg-[#FFF0CE] dark:hover:bg-[#49322C] transition-colors"
                      >
                        <span>Lihat JSON</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Action Button */}
        <div className="flex items-center justify-end">
          <Button
            type="submit"
            variant="honey"
            disabled={isSubmitting}
            className="gap-2 rounded-2xl px-6 py-2.5 text-xs font-black shadow-honey-glow transition-transform active:scale-95"
          >
            <Save className="h-4 w-4" />
            <span>{isSubmitting ? "Menyimpan..." : "Simpan Pengaturan Properti"}</span>
          </Button>
        </div>
      </form>
    </div>
  );
}

export default PropertySettingsView;
