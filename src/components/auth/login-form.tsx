"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  User,
  Users,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { CommandPopover, type CommandPopoverItem } from "@/components/ui/command-popover";
import { Modal } from "@/components/ui/modal";
import { triggerHaptic } from "@/lib/fluid-motion";
import "./login-form.css";

const STAFF_EMAIL_DOMAIN = process.env.NEXT_PUBLIC_STAFF_EMAIL_DOMAIN || "staff.kost.noud.id";
const REMEMBER_IDENTIFIER_KEY = "kost_remembered_identifier";

type AuthView = "signin" | "signup" | "forgot";
type LoginMethod = "email" | "staff";

interface LoginFormProps {
  theme?: "dark" | "light";
  onToggleTheme?: () => void;
}

export function LoginForm({ theme = "light", onToggleTheme }: LoginFormProps) {
  const { signIn, signUp, requestPasswordReset } = useAuth();

  const [view, setView] = useState<AuthView>("signin");
  const [loginMethod, setLoginMethod] = useState<LoginMethod>("email");
  const [identifier, setIdentifier] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [forgotEmail, setForgotEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberIdentifier, setRememberIdentifier] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const fullNameInputRef = useRef<HTMLInputElement | null>(null);
  const identifierInputRef = useRef<HTMLInputElement | null>(null);
  const signupEmailInputRef = useRef<HTMLInputElement | null>(null);
  const forgotEmailInputRef = useRef<HTMLInputElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const announceTimerRef = useRef<number | null>(null);

  // Restore remembered Email or Staff ID (never passwords)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_IDENTIFIER_KEY);
      if (saved) {
        setIdentifier(saved);
        setRememberIdentifier(true);
        setLoginMethod(saved.includes("@") ? "email" : "staff");
      }
    } catch {
      // Ignore unavailable storage
    }
  }, []);

  useEffect(() => {
    return () => {
      if (announceTimerRef.current) window.clearTimeout(announceTimerRef.current);
    };
  }, []);

  const scheduleBlurAnnouncement = (message: string | null) => {
    if (announceTimerRef.current) window.clearTimeout(announceTimerRef.current);
    if (!message) {
      setLiveAnnouncement("");
      return;
    }
    announceTimerRef.current = window.setTimeout(() => {
      setLiveAnnouncement(message);
    }, 400);
  };

  const resetFeedbackState = () => {
    setError("");
    setSuccessMessage("");
    setSubmitAttempted(false);
    setTouched({});
    setDirty({});
    setLiveAnnouncement("");
  };

  const switchView = (next: AuthView, nextMethod?: LoginMethod) => {
    triggerHaptic(5);
    if (next === "forgot" && !forgotEmail && identifier.trim().includes("@")) {
      setForgotEmail(identifier.trim());
    }
    if (nextMethod) {
      setLoginMethod(nextMethod);
    }
    setView(next);
    if (next !== "signin") {
      setPassword("");
    }
    setShowPassword(false);
    resetFeedbackState();
    window.setTimeout(() => headingRef.current?.focus(), 20);
  };

  const handleMethodChange = (next: LoginMethod) => {
    if (next === loginMethod) return;
    triggerHaptic(5);
    setLoginMethod(next);
    setError("");
    setTouched((prev) => ({ ...prev, identifier: false }));
    setDirty((prev) => ({ ...prev, identifier: false }));
    setSubmitAttempted(false);
    window.setTimeout(() => identifierInputRef.current?.focus(), 20);
  };

  // Deferred validation (runs only after field blur or submit attempt)
  const validation = useMemo(() => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    let fullNameErr = "";
    if (view === "signup" && (touched.fullName || submitAttempted)) {
      if (!fullName.trim()) {
        fullNameErr = "Nama lengkap wajib diisi.";
      } else if (fullName.trim().length < 2) {
        fullNameErr = "Masukkan minimal 2 karakter untuk nama lengkap.";
      }
    }

    let identifierErr = "";
    if (view === "signin" && (touched.identifier || submitAttempted)) {
      const v = identifier.trim();
      if (!v) {
        identifierErr =
          loginMethod === "staff"
            ? "Masukkan ID Numerik Staff Anda (contoh: 1300001)."
            : "Masukkan alamat email akun Anda.";
      } else if (loginMethod === "email" && !emailRegex.test(v)) {
        identifierErr = "Masukkan alamat email dengan format nama@domain.com.";
      }
    }

    let signupEmailErr = "";
    if (view === "signup" && (touched.signupEmail || submitAttempted)) {
      const v = signupEmail.trim();
      if (!v) {
        signupEmailErr = "Alamat email wajib diisi.";
      } else if (!emailRegex.test(v)) {
        signupEmailErr = "Masukkan email dengan format nama@domain.com.";
      }
    }

    let forgotEmailErr = "";
    if (view === "forgot" && (touched.forgotEmail || submitAttempted)) {
      const v = forgotEmail.trim();
      if (!v) {
        forgotEmailErr = "Masukkan alamat email akun Owner atau Tim Anda.";
      } else if (!v.includes("@")) {
        forgotEmailErr = `ID Numerik Staff (${v}) tidak memiliki inbox email. Hubungi Owner kost untuk mereset password via menu Tim & Role.`;
      } else if (!emailRegex.test(v)) {
        forgotEmailErr = "Format email belum valid (contoh: nama@domain.com).";
      }
    }

    let passwordErr = "";
    if ((view === "signin" || view === "signup") && (touched.password || submitAttempted)) {
      if (!password) {
        passwordErr = "Password wajib diisi.";
      } else if (view === "signup" && password.length < 8) {
        passwordErr = "Password akun baru harus minimal 8 karakter.";
      }
    }

    return {
      fullNameErr,
      identifierErr,
      signupEmailErr,
      forgotEmailErr,
      passwordErr,
    };
  }, [
    view,
    loginMethod,
    touched,
    submitAttempted,
    fullName,
    identifier,
    signupEmail,
    forgotEmail,
    password,
  ]);

  const passwordMetrics = useMemo(() => {
    const lenOk = password.length >= 8;
    const hasLetter = /[a-zA-Z]/.test(password);
    const hasNumOrSymbol = /[\d\W_]/.test(password);
    return { lenOk, hasLetter, hasNumOrSymbol };
  }, [password]);

  const trimmedSignInId = identifier.trim();
  const resolvedStaffPreview =
    view === "signin" && loginMethod === "staff" && trimmedSignInId && !trimmedSignInId.includes("@")
      ? `${trimmedSignInId}@${STAFF_EMAIL_DOMAIN}`
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");
    setSubmitAttempted(true);

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (view === "forgot") {
      const target = forgotEmail.trim();
      if (!target || !target.includes("@") || !emailRegex.test(target)) {
        forgotEmailInputRef.current?.focus();
        return;
      }

      setIsSubmitting(true);
      triggerHaptic(8);
      try {
        const result = await requestPasswordReset(target);
        if (result.error) {
          setError(result.error);
        } else if (result.message) {
          triggerHaptic([8, 18, 10]);
          setSuccessMessage(result.message);
        }
      } catch (err: any) {
        setError(err?.message || "Gagal mengirim tautan atur ulang password.");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (view === "signup") {
      if (!fullName.trim() || fullName.trim().length < 2) {
        fullNameInputRef.current?.focus();
        return;
      }
      if (!signupEmail.trim() || !emailRegex.test(signupEmail.trim())) {
        signupEmailInputRef.current?.focus();
        return;
      }
      if (!password || password.length < 8) {
        passwordInputRef.current?.focus();
        return;
      }

      setIsSubmitting(true);
      triggerHaptic(8);
      try {
        const result = await signUp(signupEmail.trim(), password, fullName.trim(), phone.trim());
        if (result.error) {
          setError(result.error);
        } else if (result.message) {
          triggerHaptic([8, 18, 10]);
          setSuccessMessage(result.message);
        }
      } catch (err: any) {
        setError(err?.message || "Terjadi kesalahan saat mendaftarkan akun.");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Sign-In validation & submission
    if (!trimmedSignInId) {
      identifierInputRef.current?.focus();
      return;
    }
    if (loginMethod === "email" && !emailRegex.test(trimmedSignInId)) {
      identifierInputRef.current?.focus();
      return;
    }
    if (!password) {
      passwordInputRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    triggerHaptic(8);
    try {
      try {
        if (rememberIdentifier) {
          localStorage.setItem(REMEMBER_IDENTIFIER_KEY, trimmedSignInId);
        } else {
          localStorage.removeItem(REMEMBER_IDENTIFIER_KEY);
        }
      } catch {
        // Ignore storage error
      }

      const loginEmail = trimmedSignInId.includes("@")
        ? trimmedSignInId
        : `${trimmedSignInId}@${STAFF_EMAIL_DOMAIN}`;

      const result = await signIn(loginEmail, password);
      if (result.error) {
        setError(result.error);
      } else {
        triggerHaptic([8, 18, 10]);
      }
    } catch (err: any) {
      setError(err?.message || "Terjadi kesalahan pada sistem autentikasi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const overflowItems: CommandPopoverItem[] = [
    {
      id: "staff-id-shortcut",
      title: "Masuk Pakai ID Staff",
      subtitle: "Login cepat dengan ID numerik 7 digit",
      icon: <User className="h-4 w-4" />,
      tone: "accent",
      onSelect: () => {
        if (view !== "signin") {
          switchView("signin", "staff");
        } else {
          handleMethodChange("staff");
        }
        window.setTimeout(() => identifierInputRef.current?.focus(), 40);
      },
    },
    {
      id: "forgot-password",
      title: "Lupa Password",
      subtitle: "Kirim tautan pemulihan ke email",
      icon: <KeyRound className="h-4 w-4" />,
      onSelect: () => switchView("forgot"),
    },
    {
      id: "access-guide",
      title: "Panduan Akses & Peran",
      subtitle: "Owner, Admin, Staff & Kode Undangan",
      icon: <HelpCircle className="h-4 w-4" />,
      onSelect: () => setIsGuideOpen(true),
    },
    ...(onToggleTheme
      ? [
          {
            id: "toggle-theme",
            title: theme === "dark" ? "Beralih ke Mode Terang" : "Beralih ke Mode Gelap",
            subtitle: "Sesuaikan tampilan layar login",
            icon: theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />,
            dividerBefore: true,
            onSelect: onToggleTheme,
          } satisfies CommandPopoverItem,
        ]
      : []),
  ];

  const eyebrowText =
    view === "forgot"
      ? "PULIHKAN AKSES AKUN"
      : view === "signup"
      ? "MULAI KELOLA KOST"
      : "MASUK & KELOLA KOST";

  const headingTitle =
    view === "forgot"
      ? "Reset Password"
      : view === "signup"
      ? "Buat Akun BeeKost"
      : "Masuk ke BeeKost";

  const headingSubtitle =
    view === "forgot"
      ? "Masukkan email akun Owner atau Tim untuk menerima tautan pengaturan ulang password."
      : view === "signup"
      ? "Daftar cepat untuk membangun properti Owner atau bergabung ke tim dengan kode undangan."
      : "Masuk dengan Email Owner/Tim atau ID Numerik Staff untuk mengelola operasional properti.";

  return (
    <main className="bk-login-page">
      {/* Live region for screen readers on blur validation */}
      <div aria-live="polite" className="visually-hidden">
        {liveAnnouncement}
      </div>

      {/* Screen reader hint for password visibility toggle */}
      <span id="password-toggle-warning" className="visually-hidden">
        Perhatian: mengaktifkan tombol ini akan menampilkan karakter password di layar.
      </span>

      {/* Left Column: Minimal Editorial Auth Form */}
      <section className="bk-login-form-side" aria-labelledby="auth-form-title">
        <div className="bk-login-topbar">
          <div className="bk-login-brand">
            <img
              src="/mascots/beekost-icon.png"
              alt="BeeKost"
              className="bk-login-brand-logo"
            />
            <span className="bk-login-brand-wordmark">BeeKost</span>
            <span className="bk-login-brand-kicker">OPERASIONAL KOST · CLOUD ERP</span>
          </div>

          <div className="bk-login-utils">
            {onToggleTheme && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(5);
                  onToggleTheme();
                }}
                aria-label={theme === "dark" ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
                aria-pressed={theme === "dark"}
                className="bk-login-util-btn"
              >
                {theme === "dark" ? (
                  <Sun className="h-4 w-4 text-[#FFDA91]" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>
            )}

            <CommandPopover
              items={overflowItems}
              triggerLabel="Menu bantuan autentikasi"
              triggerClassName="bk-login-util-btn"
            />
          </div>
        </div>

        <div className="bk-login-form-wrap">
          <div className="bk-login-heading">
            <span className="bk-login-eyebrow">{eyebrowText}</span>
            <h1 id="auth-form-title" ref={headingRef} tabIndex={-1}>
              {headingTitle}
            </h1>
            <p>{headingSubtitle}</p>
          </div>

          {error && (
            <div className="bk-login-error" role="alert" aria-live="polite">
              <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="bk-login-success" role="status" aria-live="polite">
              <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {view === "signin" && (
            <fieldset className="bk-login-method-fieldset">
              <legend className="bk-login-method-legend">Metode identitas masuk</legend>
              <div className="bk-login-method-group">
                <label
                  className={`bk-login-method-option ${
                    loginMethod === "email" ? "is-active" : ""
                  }`}
                >
                  <input
                    type="radio"
                    name="loginMethod"
                    value="email"
                    checked={loginMethod === "email"}
                    onChange={() => handleMethodChange("email")}
                  />
                  <span>Email Owner / Tim</span>
                </label>

                <label
                  className={`bk-login-method-option ${
                    loginMethod === "staff" ? "is-active" : ""
                  }`}
                >
                  <input
                    type="radio"
                    name="loginMethod"
                    value="staff"
                    checked={loginMethod === "staff"}
                    onChange={() => handleMethodChange("staff")}
                  />
                  <span>ID Numerik Staff</span>
                </label>
              </div>
            </fieldset>
          )}

          <form
            method="post"
            onSubmit={handleSubmit}
            noValidate
            aria-labelledby="auth-form-title"
            className="bk-login-form"
          >
            {/* SIGN-IN IDENTIFIER */}
            {view === "signin" && (
              <div className="bk-login-field">
                <label htmlFor="signin-identifier">
                  {loginMethod === "staff" ? "ID Staff" : "Email"}{" "}
                  <span aria-hidden="true" className="text-[#B85B48]">*</span>
                </label>
                <div
                  className={`bk-login-input-wrap ${
                    validation.identifierErr ? "is-invalid" : ""
                  }`}
                >
                  {loginMethod === "staff" ? (
                    <User aria-hidden="true" className="bk-login-input-icon h-4 w-4" />
                  ) : (
                    <Mail aria-hidden="true" className="bk-login-input-icon h-4 w-4" />
                  )}
                  <input
                    ref={identifierInputRef}
                    id="signin-identifier"
                    name="username"
                    type={loginMethod === "email" ? "email" : "text"}
                    inputMode={loginMethod === "staff" ? "numeric" : "email"}
                    spellCheck={false}
                    autoCapitalize="none"
                    autoCorrect="off"
                    enterKeyHint="next"
                    autoComplete="username"
                    required
                    value={identifier}
                    aria-invalid={validation.identifierErr ? "true" : "false"}
                    aria-describedby={
                      [
                        loginMethod === "staff" ? "signin-identifier-hint" : "",
                        validation.identifierErr ? "signin-identifier-error" : "",
                      ]
                        .filter(Boolean)
                        .join(" ") || undefined
                    }
                    onBlur={() => {
                      if (!dirty.identifier && !identifier.trim()) return;
                      setTouched((prev) => ({ ...prev, identifier: true }));
                      if (!identifier.trim()) {
                        scheduleBlurAnnouncement(
                          loginMethod === "staff"
                            ? "Masukkan ID Numerik Staff Anda."
                            : "Masukkan alamat email akun Anda."
                        );
                      }
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      setIdentifier(val);
                      if (val) setDirty((prev) => ({ ...prev, identifier: true }));
                      if (val.includes("@") && loginMethod === "staff") {
                        setLoginMethod("email");
                      }
                      if (error) setError("");
                      if (val.trim()) scheduleBlurAnnouncement(null);
                    }}
                    placeholder={loginMethod === "staff" ? "Contoh: 1300001" : "nama@email.com"}
                  />
                </div>
                {loginMethod === "staff" && (
                  <span id="signin-identifier-hint" className="bk-login-hint">
                    {resolvedStaffPreview
                      ? `Terhubung sebagai ${resolvedStaffPreview}`
                      : "Gunakan ID angka 7 digit dari Owner (mis. 1300001)."}
                  </span>
                )}
                {validation.identifierErr && (
                  <div id="signin-identifier-error" className="bk-login-field-error">
                    <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    <span>{validation.identifierErr}</span>
                  </div>
                )}
              </div>
            )}

            {/* SIGN-UP FIELDS */}
            {view === "signup" && (
              <>
                <div className="bk-login-field">
                  <label htmlFor="signup-fullname">
                    Nama Lengkap <span aria-hidden="true" className="text-[#B85B48]">*</span>
                  </label>
                  <div
                    className={`bk-login-input-wrap ${
                      validation.fullNameErr ? "is-invalid" : ""
                    }`}
                  >
                    <User aria-hidden="true" className="bk-login-input-icon h-4 w-4" />
                    <input
                      ref={fullNameInputRef}
                      id="signup-fullname"
                      name="name"
                      type="text"
                      autoComplete="name"
                      enterKeyHint="next"
                      required
                      minLength={2}
                      value={fullName}
                      aria-invalid={validation.fullNameErr ? "true" : "false"}
                      aria-describedby={
                        validation.fullNameErr ? "signup-fullname-error" : undefined
                      }
                      onBlur={() => {
                        if (!dirty.fullName && !fullName.trim()) return;
                        setTouched((prev) => ({ ...prev, fullName: true }));
                        if (!fullName.trim()) {
                          scheduleBlurAnnouncement("Nama lengkap wajib diisi.");
                        }
                      }}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (e.target.value) setDirty((prev) => ({ ...prev, fullName: true }));
                        if (error) setError("");
                        if (e.target.value.trim().length >= 2) scheduleBlurAnnouncement(null);
                      }}
                      placeholder="Contoh: Budi Santoso"
                    />
                  </div>
                  {validation.fullNameErr && (
                    <div id="signup-fullname-error" className="bk-login-field-error">
                      <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                      <span>{validation.fullNameErr}</span>
                    </div>
                  )}
                </div>

                <div className="bk-login-field">
                  <label htmlFor="signup-phone">Nomor WhatsApp (Opsional)</label>
                  <div className="bk-login-input-wrap">
                    <span className="bk-login-phone-prefix">+62</span>
                    <input
                      id="signup-phone"
                      name="tel"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      enterKeyHint="next"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="81234567890"
                    />
                  </div>
                </div>

                <div className="bk-login-field">
                  <label htmlFor="signup-email">
                    Email <span aria-hidden="true" className="text-[#B85B48]">*</span>
                  </label>
                  <div
                    className={`bk-login-input-wrap ${
                      validation.signupEmailErr ? "is-invalid" : ""
                    }`}
                  >
                    <Mail aria-hidden="true" className="bk-login-input-icon h-4 w-4" />
                    <input
                      ref={signupEmailInputRef}
                      id="signup-email"
                      name="email"
                      type="email"
                      inputMode="email"
                      spellCheck={false}
                      autoCapitalize="none"
                      autoCorrect="off"
                      enterKeyHint="next"
                      autoComplete="username"
                      required
                      value={signupEmail}
                      aria-invalid={validation.signupEmailErr ? "true" : "false"}
                      aria-describedby={
                        validation.signupEmailErr ? "signup-email-error" : undefined
                      }
                      onBlur={() => {
                        if (!dirty.signupEmail && !signupEmail.trim()) return;
                        setTouched((prev) => ({ ...prev, signupEmail: true }));
                        if (
                          !signupEmail.trim() ||
                          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(signupEmail.trim())
                        ) {
                          scheduleBlurAnnouncement(
                            "Masukkan email dengan format nama@domain.com."
                          );
                        }
                      }}
                      onChange={(e) => {
                        setSignupEmail(e.target.value);
                        if (e.target.value) setDirty((prev) => ({ ...prev, signupEmail: true }));
                        if (error) setError("");
                        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.target.value.trim())) {
                          scheduleBlurAnnouncement(null);
                        }
                      }}
                      placeholder="nama@email.com"
                    />
                  </div>
                  {validation.signupEmailErr && (
                    <div id="signup-email-error" className="bk-login-field-error">
                      <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                      <span>{validation.signupEmailErr}</span>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* FORGOT PASSWORD EMAIL */}
            {view === "forgot" && (
              <div className="bk-login-field">
                <label htmlFor="forgot-email-input">
                  Email Terdaftar <span aria-hidden="true" className="text-[#B85B48]">*</span>
                </label>
                <div
                  className={`bk-login-input-wrap ${
                    validation.forgotEmailErr ? "is-invalid" : ""
                  }`}
                >
                  <KeyRound aria-hidden="true" className="bk-login-input-icon h-4 w-4" />
                  <input
                    ref={forgotEmailInputRef}
                    id="forgot-email-input"
                    name="email"
                    type="email"
                    inputMode="email"
                    spellCheck={false}
                    autoCapitalize="none"
                    autoCorrect="off"
                    enterKeyHint="done"
                    autoComplete="email"
                    required
                    value={forgotEmail}
                    aria-invalid={validation.forgotEmailErr ? "true" : "false"}
                    aria-describedby={
                      validation.forgotEmailErr
                        ? "forgot-email-hint forgot-email-error"
                        : "forgot-email-hint"
                    }
                    onBlur={() => {
                      if (!dirty.forgotEmail && !forgotEmail.trim()) return;
                      setTouched((prev) => ({ ...prev, forgotEmail: true }));
                    }}
                    onChange={(e) => {
                      setForgotEmail(e.target.value);
                      if (e.target.value) setDirty((prev) => ({ ...prev, forgotEmail: true }));
                      if (error) setError("");
                      if (successMessage) setSuccessMessage("");
                    }}
                    placeholder="nama@email.com"
                  />
                </div>
                <span id="forgot-email-hint" className="bk-login-hint">
                  Khusus akun email Owner/Tim. Untuk ID Staff numerik, minta reset dari Owner.
                </span>
                {validation.forgotEmailErr && (
                  <div id="forgot-email-error" className="bk-login-field-error">
                    <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    <span>{validation.forgotEmailErr}</span>
                  </div>
                )}
              </div>
            )}

            {/* PASSWORD FIELD (SIGN IN & SIGN UP) */}
            {(view === "signin" || view === "signup") && (
              <div className="bk-login-field">
                <div className="bk-login-field-head">
                  <label htmlFor={view === "signup" ? "signup-password" : "signin-password"}>
                    Password <span aria-hidden="true" className="text-[#B85B48]">*</span>
                  </label>
                  {view === "signin" && (
                    <button
                      type="button"
                      className="bk-login-inline-link"
                      onClick={() => switchView("forgot")}
                    >
                      Lupa password?
                    </button>
                  )}
                </div>

                <div
                  className={`bk-login-input-wrap ${
                    validation.passwordErr ? "is-invalid" : ""
                  }`}
                >
                  <Lock aria-hidden="true" className="bk-login-input-icon h-4 w-4" />
                  <input
                    ref={passwordInputRef}
                    id={view === "signup" ? "signup-password" : "signin-password"}
                    name={view === "signup" ? "new-password" : "password"}
                    type={showPassword ? "text" : "password"}
                    enterKeyHint="done"
                    required
                    minLength={view === "signup" ? 8 : undefined}
                    maxLength={128}
                    autoComplete={view === "signup" ? "new-password" : "current-password"}
                    value={password}
                    aria-invalid={validation.passwordErr ? "true" : "false"}
                    aria-describedby={
                      [
                        view === "signup" ? "signup-password-rules" : "",
                        validation.passwordErr ? "auth-password-error" : "",
                      ]
                        .filter(Boolean)
                        .join(" ") || undefined
                    }
                    onBlur={() => {
                      if (!dirty.password && !password) return;
                      setTouched((prev) => ({ ...prev, password: true }));
                      if (!password) {
                        scheduleBlurAnnouncement("Password wajib diisi.");
                      } else if (view === "signup" && password.length < 8) {
                        scheduleBlurAnnouncement("Password harus minimal 8 karakter.");
                      }
                    }}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (e.target.value) setDirty((prev) => ({ ...prev, password: true }));
                      if (error) setError("");
                      if (e.target.value && (view !== "signup" || e.target.value.length >= 8)) {
                        scheduleBlurAnnouncement(null);
                      }
                    }}
                    placeholder={
                      view === "signup" ? "Minimal 8 karakter" : "Masukkan password"
                    }
                  />
                  <button
                    type="button"
                    className="bk-login-password-toggle"
                    onClick={() => {
                      triggerHaptic(5);
                      setShowPassword((prev) => !prev);
                      passwordInputRef.current?.focus();
                    }}
                    aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                    aria-pressed={showPassword}
                    aria-describedby="password-toggle-warning"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                {view === "signup" && (
                  <div id="signup-password-rules" className="bk-login-rules">
                    <span className={`bk-login-rule ${passwordMetrics.lenOk ? "is-ok" : ""}`}>
                      <Check className="h-3 w-3" />
                      Minimal 8 karakter
                    </span>
                    <span
                      className={`bk-login-rule ${
                        passwordMetrics.hasLetter && passwordMetrics.hasNumOrSymbol ? "is-ok" : ""
                      }`}
                    >
                      <Check className="h-3 w-3" />
                      Huruf &amp; angka/simbol
                    </span>
                  </div>
                )}

                {validation.passwordErr && (
                  <div id="auth-password-error" className="bk-login-field-error">
                    <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    <span>{validation.passwordErr}</span>
                  </div>
                )}
              </div>
            )}

            {/* REMEMBER IDENTIFIER */}
            {view === "signin" && (
              <div className="bk-login-remember-row">
                <label htmlFor="remember-identifier" className="bk-login-checkbox-label">
                  <input
                    id="remember-identifier"
                    name="remember"
                    type="checkbox"
                    checked={rememberIdentifier}
                    onChange={(e) => setRememberIdentifier(e.target.checked)}
                  />
                  <span>Ingat Email / ID terakhir</span>
                </label>
              </div>
            )}

            {/* PRIMARY HONEY CTA */}
            <button type="submit" disabled={isSubmitting} className="bk-login-submit">
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Memproses...</span>
                </>
              ) : view === "forgot" ? (
                <>
                  <span>Kirim Link Reset</span>
                  <ArrowRight className="h-4 w-4 bk-arrow-icon" />
                </>
              ) : view === "signup" ? (
                <>
                  <span>Daftar Sekarang</span>
                  <ArrowRight className="h-4 w-4 bk-arrow-icon" />
                </>
              ) : (
                <>
                  <span>Masuk</span>
                  <ArrowRight className="h-4 w-4 bk-arrow-icon" />
                </>
              )}
            </button>
          </form>

          {/* MODE SWITCH LINK */}
          {view === "forgot" ? (
            <p className="bk-login-switch">
              Ingat passwordmu?
              <button type="button" onClick={() => switchView("signin")}>
                Kembali ke login
              </button>
            </p>
          ) : view === "signup" ? (
            <p className="bk-login-switch">
              Sudah punya akun?
              <button type="button" onClick={() => switchView("signin")}>
                Masuk di sini
              </button>
            </p>
          ) : (
            <p className="bk-login-switch">
              Belum punya akun?
              <button type="button" onClick={() => switchView("signup")}>
                Daftar sekarang
              </button>
            </p>
          )}

          <div className="bk-login-security-note">
            <ShieldCheck aria-hidden="true" className="bk-login-security-icon h-4 w-4" />
            <span>Data bisnis &amp; keuangan kost kamu tetap aman dan privat.</span>
          </div>
        </div>

        <p className="bk-login-footer">
          Dengan masuk, kamu setuju terhubung ke workspace BeeKost.
          <button
            type="button"
            onClick={() => {
              triggerHaptic(5);
              setIsGuideOpen(true);
            }}
          >
            Panduan Akses
          </button>
        </p>
      </section>

      {/* Right Column: Editorial Honey Showcase + Rounded Hairline Frame + 3D Bee Mascot */}
      <aside
        className="bk-login-showcase"
        aria-label="BeeKost membantu operasional dan kas kost lebih terarah"
      >
        <div className="bk-login-showcase-row">
          <div className="bk-login-showcase-copy">
            <span className="bk-login-showcase-kicker">
              <span aria-hidden="true">✦</span>
              <span>OPERASIONAL KOST · FINANCE &amp; UNIT</span>
            </span>
            <h2>
              Kost lebih rapi.
              <br />
              Kas tetap terkendali.
            </h2>
            <p>
              Kelola kamar, penagihan jatuh tempo, token PLN, dan laporan kas per properti
              dalam satu sarang BeeKost.
            </p>
          </div>

          <img
            className="bk-login-mobile-mascot animate-bee-float"
            src="/mascots/beekost-wave.webp"
            alt=""
            aria-hidden="true"
          />
        </div>

        <img
          className="bk-login-art animate-bee-float"
          src="/mascots/beekost-login.png"
          alt="Maskot lebah BeeKost menyambut dengan pose ceria"
        />
      </aside>

      {/* Access Role Guide Bottom Sheet Modal */}
      <Modal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        title="Panduan Akses BeeKost"
        description="Penjelasan cepat cara masuk untuk Owner, Admin, dan Staff operasional."
        maxWidth="md"
        footer={
          <button
            type="button"
            onClick={() => setIsGuideOpen(false)}
            className="min-h-[44px] w-full rounded-full border border-[#EFA928] bg-gradient-to-r from-[#FFDA91] via-[#FFBD45] to-[#FFA51C] px-5 text-xs font-black text-[#382317] sm:w-auto"
          >
            Mengerti
          </button>
        }
      >
        <div className="app-feed-group app-feed-divider mb-2">
          <div className="flex items-start gap-3 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[var(--app-accent-soft)] text-[var(--app-accent-strong)]">
              <Building2 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-[var(--app-ink-strong)]">
                Pemilik Kost (Owner)
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--app-ink-muted)]">
                Masuk atau daftar memakai alamat email pribadi. Setelah daftar, Anda bisa langsung
                membuat bisnis &amp; properti pertama atau mengisi data simulasi.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[var(--app-surface-subtle)] text-[var(--app-ink-strong)]">
              <User className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-[var(--app-ink-strong)]">
                Admin &amp; Staff (ID Numerik)
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--app-ink-muted)]">
                Pilih opsi <strong>ID Numerik Staff</strong> lalu ketik ID 7 digit (mis.{" "}
                <span className="font-mono font-bold text-[var(--app-ink-strong)]">1300001</span>)
                dengan password sementara dari Owner. Anda akan diminta membuat password pribadi saat
                login pertama.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[var(--app-surface-subtle)] text-[var(--app-ink-strong)]">
              <Users className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-[var(--app-ink-strong)]">
                Gabung via Kode Undangan
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--app-ink-muted)]">
                Klik <strong>Daftar sekarang</strong> untuk membuat akun terlebih dahulu, lalu
                pilih tab <strong>Gabung Tim</strong> di halaman berikutnya untuk memasukkan kode
                undangan dari Owner.
              </p>
            </div>
          </div>
        </div>
      </Modal>
    </main>
  );
}
