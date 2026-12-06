"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from "lucide-react";
import { KostApiClient } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { createClient } from "@/lib/supabase/client";
import { triggerHaptic } from "@/lib/fluid-motion";

interface ForcePasswordViewProps {
  mode?: "force" | "recovery";
  theme?: "dark" | "light";
  onToggleTheme?: () => void;
}

export function ForcePasswordView({
  mode = "force",
  theme = "light",
  onToggleTheme,
}: ForcePasswordViewProps) {
  const { profile, user, signOut, refreshProfile, completePasswordRecovery } = useAuth();
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [touched, setTouched] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  const passRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const lenOk = password.length >= 8 && password.length <= 128;
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasNumOrSymbol = /[\d\W_]/.test(password);

  const passwordErr = useMemo(() => {
    if (!touched && !submitAttempted) return "";
    if (!password) return "Error: Password baru wajib diisi.";
    if (password.length < 8 || password.length > 128) {
      return "Error: Password baru wajib antara 8 hingga 128 karakter.";
    }
    return "";
  }, [touched, submitAttempted, password]);

  const accountLabel =
    profile?.full_name || user?.email || profile?.email || "Akun Operasional BeeKost";
  const accountEmail = user?.email || profile?.email || "";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setStatusMessage("");
    setSubmitAttempted(true);

    if (password.length < 8 || password.length > 128) {
      setStatusMessage("Password baru belum memenuhi minimal 8 karakter.");
      passRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    triggerHaptic(8);
    try {
      if (mode === "recovery") {
        const res = await completePasswordRecovery(password);
        if (res.error) {
          setError(res.error);
          setStatusMessage(res.error);
          return;
        }
        setSavedSuccess(true);
        setStatusMessage("Password berhasil diperbarui. Mengarahkan ke workspace BeeKost.");
        triggerHaptic([8, 18, 10]);
        return;
      }

      await KostApiClient.changeOwnPassword(password);
      const loginEmail = user?.email || profile?.email;
      if (loginEmail) {
        const supabase = createClient();
        await supabase.auth.signInWithPassword({ email: loginEmail, password });
      }
      setSavedSuccess(true);
      setStatusMessage("Password pribadi tersimpan. Membuka workspace BeeKost.");
      triggerHaptic([8, 18, 10]);
      await refreshProfile();
    } catch (err: any) {
      const msg = err?.message || "Gagal memperbarui password.";
      setError(msg);
      setStatusMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="app-shell min-h-[100dvh] flex flex-col bg-[var(--app-canvas)] text-[var(--app-ink)]">
      <span id="force-pass-toggle-warning" className="visually-hidden">
        Perhatian: mengaktifkan tombol ini akan menampilkan password baru Anda di layar.
      </span>
      <div aria-live="polite" className="visually-hidden">
        {statusMessage}
      </div>

      {/* Sticky Translucent Mobile-Style Top Bar */}
      <header className={`app-topbar ${isScrolled ? "is-scrolled" : ""}`}>
        <div className="mx-auto flex h-full w-full max-w-2xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src="/mascots/beekost-icon.png"
              alt="BeeKost"
              className="h-9 w-9 shrink-0 rounded-[12px] object-cover shadow-xs ring-1 ring-[var(--app-border)]"
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-black tracking-tight text-[var(--app-ink-strong)]">
                BeeKost
              </p>
              <p className="truncate text-[11px] font-semibold text-[var(--app-ink-muted)]">
                {mode === "recovery" ? "Pemulihan Akses Akun" : "Aktivasi Keamanan Tim"}
              </p>
            </div>
          </div>

          {onToggleTheme && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(5);
                onToggleTheme();
              }}
              aria-label={theme === "dark" ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
              className="app-topbar-icon-btn"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-[#FFDA91]" />
              ) : (
                <Moon className="h-4 w-4 text-[#382317]" />
              )}
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-4 px-4 py-6 sm:py-8">
        {/* Compact NoBee Honey/Cocoa Hero Summary Card */}
        <section
          aria-label="Status Keamanan Akun"
          className="rounded-[24px] border border-[#E6B85C] p-5 text-[var(--app-on-hero)] shadow-[0_14px_32px_rgba(145,86,16,0.12)] dark:border-[#513C30] dark:shadow-[0_18px_36px_rgba(10,5,2,0.38)]"
          style={{ background: "var(--app-hero-bg)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E2A83E] bg-[#FFFDF8]/85 px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-[#7A4B12] dark:border-[#FFAD18]/40 dark:bg-[#251915]/90 dark:text-[#FFDA91]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#F98419] dark:text-[#FFAD18]" aria-hidden="true" />
                {mode === "recovery" ? "Reset Link Aktif" : "Wajib Ganti Password"}
              </span>
              <h1
                id="force-pass-title"
                className="app-display-title mt-3 text-xl font-black tracking-tight text-[var(--app-on-hero)] sm:text-2xl"
              >
                {mode === "recovery" ? "Atur Ulang Password" : "Buat Password Pribadi"}
              </h1>
              <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#6E533E] dark:text-[#D9C6B6]">
                {mode === "recovery"
                  ? `Tetapkan password baru yang kuat untuk akun ${accountEmail || "Anda"}.`
                  : `Demi keamanan tim (${accountLabel}), ubah password sementara sebelum masuk ke workspace BeeKost.`}
              </p>
            </div>
            <img
              src="/mascots/beekost-billing.webp"
              alt=""
              aria-hidden="true"
              className="animate-bee-float h-[76px] w-[76px] shrink-0 object-contain drop-shadow-[0_8px_16px_rgba(145,86,16,0.2)]"
            />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-[14px] border border-[#E6C68A] bg-[#FFFDF8]/85 px-3 py-2.5 dark:border-[#513C30] dark:bg-[#251915]/85">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8F7968] dark:text-[#C8B5A5]">
                Akun Terverifikasi
              </p>
              <p className="mt-0.5 truncate text-xs font-bold text-[#382317] dark:text-[#FFF3E5]">
                {accountEmail || accountLabel}
              </p>
            </div>
            <div className="rounded-[14px] border border-[#E6C68A] bg-[#FFFDF8]/85 px-3 py-2.5 dark:border-[#513C30] dark:bg-[#251915]/85">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8F7968] dark:text-[#C8B5A5]">
                Status Sesi
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs font-bold text-[#9A5A0A] dark:text-[#FFAD18]">
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{savedSuccess ? "Tersimpan" : "Siap Diperbarui"}</span>
              </p>
            </div>
          </div>
        </section>

        {/* Concentric Primary Surface Card */}
        <section
          aria-labelledby="force-pass-title"
          className="rounded-[26px] border border-[var(--app-border)] bg-[var(--app-surface)] p-5 shadow-spatial sm:p-6"
        >
          {savedSuccess && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2.5 rounded-[16px] border border-[#397A54]/30 bg-[#397A54]/10 p-3.5 text-xs font-semibold text-[#2D6A38] dark:text-[#7CE0A3]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#397A54]" />
              <span>Password baru Anda aktif. Membuka workspace BeeKost...</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-[16px] border border-[#B85B48]/35 bg-[#B85B48]/10 p-3.5 text-xs font-semibold text-[#9C493B] dark:text-[#FFB4A3]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B85B48]" />
              <span>{error}</span>
            </div>
          )}

          <form
            method="post"
            onSubmit={handleSubmit}
            noValidate
            aria-labelledby="force-pass-title"
            className="space-y-4"
          >
            <div className="app-field">
              <label htmlFor="force-new-pass">
                Password Baru <span aria-hidden="true" className="text-rose-500">*</span>
              </label>

              {/* Format hints placed ABOVE the field */}
              <div
                id="force-pass-rules"
                className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[14px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2 text-[11px] font-semibold"
              >
                <span
                  className={`inline-flex items-center gap-1.5 ${
                    lenOk
                      ? "text-[#397A54] dark:text-[#5CC485]"
                      : "text-[var(--app-ink-muted)]"
                  }`}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  8–128 karakter
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 ${
                    hasLetter && hasNumOrSymbol
                      ? "text-[#397A54] dark:text-[#5CC485]"
                      : "text-[var(--app-ink-muted)]"
                  }`}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Kombinasi huruf & angka/simbol
                </span>
              </div>

              <div
                className="relative"
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setTouched(true);
                  }
                }}
              >
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                  <Lock className="h-4 w-4 text-[var(--app-ink-muted)]" aria-hidden="true" />
                </div>
                <input
                  ref={passRef}
                  id="force-new-pass"
                  name="new-password"
                  type={showPass ? "text" : "password"}
                  autoComplete="new-password"
                  enterKeyHint="done"
                  minLength={8}
                  maxLength={128}
                  required
                  value={password}
                  aria-invalid={passwordErr ? "true" : "false"}
                  aria-describedby={
                    passwordErr ? "force-pass-rules force-pass-error" : "force-pass-rules"
                  }
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError("");
                  }}
                  className={`app-input app-input-with-icon app-input-with-toggle ${
                    passwordErr ? "user-invalid-fallback" : ""
                  }`}
                  placeholder="Minimal 8 karakter"
                />
                <button
                  type="button"
                  data-compact-target="true"
                  onClick={() => {
                    triggerHaptic(5);
                    setShowPass((p) => !p);
                    passRef.current?.focus();
                  }}
                  aria-label={showPass ? "Sembunyikan password" : "Lihat password"}
                  aria-pressed={showPass}
                  aria-describedby="force-pass-toggle-warning"
                  className="absolute inset-y-0 right-1.5 my-auto flex h-9 w-9 items-center justify-center rounded-full text-[var(--app-ink-muted)] hover:text-[var(--app-ink-strong)]"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {passwordErr && (
                <div
                  id="force-pass-error"
                  className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-300"
                >
                  <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                  <span>{passwordErr}</span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#EFA928] bg-gradient-to-r from-[#FFDA91] via-[#FFBD45] to-[#FFA51C] px-4 py-3 text-sm font-black text-[#382317] shadow-honey-glow transition-transform active:scale-[0.98] disabled:opacity-65"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <span>Simpan & Lanjutkan</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(5);
              signOut();
            }}
            className="mt-3.5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-[var(--app-border)] text-xs font-bold text-[var(--app-ink-muted)] transition-colors hover:text-[var(--app-ink-strong)]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Keluar dari Akun</span>
          </button>
        </section>
      </main>
    </div>
  );
}
