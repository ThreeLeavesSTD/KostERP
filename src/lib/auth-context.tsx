"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import type {
  Business,
  BusinessMember,
  Property,
  RolePermissionConfig,
  UserProfile,
  UserRole,
} from "@/types";
import { createClient } from "./supabase/client";
import { KostApiClient, CloudApiError } from "./api-client";
import {
  loadPreferredBusiness,
  loadPreferredProperty,
  savePreferredBusiness,
  savePreferredProperty,
  setActiveWorkspaceScope,
} from "./workspace-session";
import { KostStorage } from "./storage";

export type { UserProfile };

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  role: UserRole;
  isLoading: boolean;
  authError: string;
  businesses: Business[];
  memberships: BusinessMember[];
  roles: RolePermissionConfig[];
  properties: Property[];
  activeBusiness: Business | null;
  activeMembership: BusinessMember | null;
  activeProperty: Property | null;
  needsOnboarding: boolean;
  mustChangePassword: boolean;
  isPasswordRecovery: boolean;
  switchBusiness: (businessId: string) => Promise<void>;
  switchProperty: (propertyId: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signUp: (
    email: string,
    password: string,
    fullName?: string,
    phone?: string
  ) => Promise<{ error?: string; message?: string }>;
  requestPasswordReset: (email: string) => Promise<{ error?: string; message?: string }>;
  completePasswordRecovery: (newPassword: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  refreshProfile: (override?: { businessId?: string; propertyId?: string }) => Promise<void>;
}

function translateAuthError(raw?: string): string {
  const msg = (raw || "").trim();
  const lower = msg.toLowerCase();
  if (!msg) return "Terjadi kesalahan pada sistem autentikasi.";
  if (lower.includes("invalid login credentials")) {
    return "Email/ID atau password salah. Silakan periksa kembali.";
  }
  if (lower.includes("email not confirmed")) {
    return "Email Anda belum dikonfirmasi. Silakan cek kotak masuk atau folder spam email Anda.";
  }
  if (lower.includes("user already registered") || lower.includes("already been registered")) {
    return "Email ini sudah terdaftar. Silakan masuk menggunakan akun yang sudah ada atau reset password.";
  }
  if (lower.includes("password should be at least") || lower.includes("weak password")) {
    return "Password terlalu lemah. Gunakan minimal 8 karakter dengan kombinasi huruf dan angka.";
  }
  if (lower.includes("rate limit") || lower.includes("security purposes")) {
    return "Terlalu banyak percobaan dalam waktu singkat. Tunggu sebentar sebelum mencoba lagi.";
  }
  if (lower.includes("unable to validate email address") || lower.includes("invalid email")) {
    return "Format alamat email tidak valid.";
  }
  if (lower.includes("failed to fetch") || lower.includes("network")) {
    return "Koneksi ke server autentikasi terputus. Periksa jaringan internet Anda.";
  }
  return msg;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function clearLegacyOfflineAuthKeys() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem("kost_local_auth_user");
    localStorage.removeItem("kost_local_auth_profile");
  } catch {}
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<UserRole>("admin");
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [memberships, setMemberships] = useState<BusinessMember[]>([]);
  const [roles, setRoles] = useState<RolePermissionConfig[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [activeBusiness, setActiveBusiness] = useState<Business | null>(null);
  const [activeMembership, setActiveMembership] = useState<BusinessMember | null>(null);
  const [activeProperty, setActiveProperty] = useState<Property | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [authError, setAuthError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const supabase = useMemo(() => createClient(), []);
  const inFlightHydrateRef = useRef<{ key: string; promise: Promise<void> } | null>(null);

  const applyUnauthenticated = useCallback(() => {
    setActiveWorkspaceScope(null, null);
    setSession(null);
    setUser(null);
    setProfile(null);
    setRole("admin");
    setBusinesses([]);
    setMemberships([]);
    setRoles([]);
    setProperties([]);
    setActiveBusiness(null);
    setActiveMembership(null);
    setActiveProperty(null);
    setNeedsOnboarding(false);
    setMustChangePassword(false);
    setIsPasswordRecovery(false);
    setAuthError("");
    setIsLoading(false);
  }, []);

  const hydrateCloudSession = useCallback(
    async (currentSession: Session | null, override?: { businessId?: string; propertyId?: string }) => {
      if (!currentSession?.access_token || !currentSession.user) {
        applyUnauthenticated();
        return;
      }

      const userId = currentSession.user.id;
      const preferredBiz = override?.businessId || loadPreferredBusiness(userId);
      const preferredProp =
        override?.propertyId || (preferredBiz ? loadPreferredProperty(userId, preferredBiz) : "");
      const requestKey = `${currentSession.access_token.slice(-16)}:${preferredBiz || ""}:${preferredProp || ""}`;

      if (inFlightHydrateRef.current?.key === requestKey) {
        return inFlightHydrateRef.current.promise;
      }

      const run = (async () => {
        clearLegacyOfflineAuthKeys();

        try {
          // Set temporary headers for session discovery if valid UUIDs exist
          setActiveWorkspaceScope(preferredBiz || null, preferredProp || null);
          const data = await KostApiClient.getSessionContext({
            businessId: preferredBiz || undefined,
            propertyId: preferredProp || undefined,
          });

          setSession(currentSession);
          setUser(currentSession.user);
          setBusinesses(data.businesses || []);
          setMemberships(data.memberships || []);
          setRoles(data.roles || []);
          setProperties(data.properties || []);
          setActiveBusiness(data.activeBusiness || null);
          setActiveMembership(data.activeMembership || null);
          setActiveProperty(data.activeProperty || null);
          setNeedsOnboarding(Boolean(data.needsOnboarding));
          setMustChangePassword(Boolean(data.mustChangePassword));
          setProfile(data.profile || null);
          setRole(data.role || "admin");
          setAuthError("");

          if (data.activeBusiness?.id) {
            savePreferredBusiness(userId, data.activeBusiness.id);
          }
          if (data.activeBusiness?.id && data.activeProperty?.id) {
            savePreferredProperty(userId, data.activeBusiness.id, data.activeProperty.id);
          }
          setActiveWorkspaceScope(
            data.activeBusiness?.id || null,
            data.activeProperty?.id || null
          );
        } catch (err: any) {
          // Recover gracefully if stored preferred business/property became inaccessible
          if (
            err instanceof CloudApiError &&
            (err.code === "BUSINESS_FORBIDDEN" || err.code === "PROPERTY_FORBIDDEN") &&
            !override
          ) {
            setActiveWorkspaceScope(null, null);
            try {
              const fallback = await KostApiClient.getSessionContext();
              setSession(currentSession);
              setUser(currentSession.user);
              setBusinesses(fallback.businesses || []);
              setMemberships(fallback.memberships || []);
              setRoles(fallback.roles || []);
              setProperties(fallback.properties || []);
              setActiveBusiness(fallback.activeBusiness || null);
              setActiveMembership(fallback.activeMembership || null);
              setActiveProperty(fallback.activeProperty || null);
              setNeedsOnboarding(Boolean(fallback.needsOnboarding));
              setMustChangePassword(Boolean(fallback.mustChangePassword));
              setProfile(fallback.profile || null);
              setRole(fallback.role || "admin");
              setAuthError("");
              setActiveWorkspaceScope(
                fallback.activeBusiness?.id || null,
                fallback.activeProperty?.id || null
              );
              return;
            } catch (retryErr: any) {
              setSession(currentSession);
              setUser(currentSession.user);
              setAuthError(retryErr?.message || "Gagal memuat workspace cloud.");
            }
          } else if (err instanceof CloudApiError && err.status === 401) {
            applyUnauthenticated();
            return;
          } else {
            setSession(currentSession);
            setUser(currentSession.user);
            setAuthError(err?.message || "Gagal terhubung ke Cloud Server KOST.");
          }
        } finally {
          if (inFlightHydrateRef.current?.key === requestKey) {
            inFlightHydrateRef.current = null;
          }
          setIsLoading(false);
        }
      })();

      inFlightHydrateRef.current = { key: requestKey, promise: run };
      return run;
    },
    [applyUnauthenticated]
  );

  useEffect(() => {
    clearLegacyOfflineAuthKeys();

    supabase.auth
      .getSession()
      .then(({ data: { session: current } }) => {
        void hydrateCloudSession(current);
      })
      .catch(() => {
        applyUnauthenticated();
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "SIGNED_OUT" || !nextSession) {
        applyUnauthenticated();
        return;
      }
      if (event === "PASSWORD_RECOVERY") {
        setIsPasswordRecovery(true);
      }
      void hydrateCloudSession(nextSession);
    });

    return () => subscription.unsubscribe();
  }, [supabase, hydrateCloudSession, applyUnauthenticated]);

  const switchBusiness = useCallback(
    async (businessId: string) => {
      if (!user || !session) return;
      savePreferredBusiness(user.id, businessId);
      const preferredProp = loadPreferredProperty(user.id, businessId);
      setIsLoading(true);
      await hydrateCloudSession(session, {
        businessId,
        propertyId: preferredProp || undefined,
      });
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("kost_workspace_changed", { detail: { businessId } }));
      }
    },
    [user, session, hydrateCloudSession]
  );

  const switchProperty = useCallback(
    async (propertyId: string) => {
      if (!user || !session || !activeBusiness) return;
      savePreferredProperty(user.id, activeBusiness.id, propertyId);
      await hydrateCloudSession(session, {
        businessId: activeBusiness.id,
        propertyId,
      });
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("kost_workspace_changed", {
            detail: { businessId: activeBusiness.id, propertyId },
          })
        );
      }
    },
    [user, session, activeBusiness, hydrateCloudSession]
  );

  const refreshProfile = useCallback(
    async (override?: { businessId?: string; propertyId?: string }) => {
      if (!session) return;
      await hydrateCloudSession(session, override);
    },
    [session, hydrateCloudSession]
  );

  const signIn = async (email: string, password: string): Promise<{ error?: string }> => {
    setAuthError("");
    try {
      clearLegacyOfflineAuthKeys();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        return { error: translateAuthError(error.message) };
      }
      if (data.session) {
        // Brief joyful animation beat while workspace metadata hydrates atomically
        await hydrateCloudSession(data.session);
      }
      return {};
    } catch (err: any) {
      return { error: translateAuthError(err?.message) };
    }
  };

  const signUp = async (
    email: string,
    password: string,
    fullName?: string,
    phone?: string
  ): Promise<{ error?: string; message?: string }> => {
    setAuthError("");
    try {
      clearLegacyOfflineAuthKeys();
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName?.trim(),
            name: fullName?.trim(),
            phone: phone?.trim(),
          },
        },
      });
      if (error) {
        return { error: translateAuthError(error.message) };
      }
      if (data.session) {
        await hydrateCloudSession(data.session);
        return { message: "Akun berhasil dibuat! Lanjutkan setup Bisnis atau gabung sebagai Tim." };
      }
      return {
        message:
          "Pendaftaran berhasil! Periksa kotak masuk email Anda untuk tautan konfirmasi sebelum masuk.",
      };
    } catch (err: any) {
      return { error: translateAuthError(err?.message) };
    }
  };

  const requestPasswordReset = async (
    email: string
  ): Promise<{ error?: string; message?: string }> => {
    setAuthError("");
    try {
      const redirectTo =
        typeof window !== "undefined" ? `${window.location.origin}/` : undefined;
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo,
      });
      if (error) {
        return { error: translateAuthError(error.message) };
      }
      return {
        message:
          "Jika email terdaftar di BeeKost, tautan atur ulang password telah dikirim ke kotak masuk Anda.",
      };
    } catch (err: any) {
      return { error: translateAuthError(err?.message) };
    }
  };

  const completePasswordRecovery = async (
    newPassword: string
  ): Promise<{ error?: string }> => {
    try {
      const { data, error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) {
        return { error: translateAuthError(error.message) };
      }
      setIsPasswordRecovery(false);
      if (data.user) {
        const { data: sessionData } = await supabase.auth.getSession();
        if (sessionData.session) {
          await hydrateCloudSession(sessionData.session);
        }
      }
      return {};
    } catch (err: any) {
      return { error: translateAuthError(err?.message) };
    }
  };

  const signOut = async () => {
    setIsLoading(true);
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.warn("Error signing out:", err);
    } finally {
      clearLegacyOfflineAuthKeys();
      KostStorage.clearTenantRuntimeCaches();
      if (typeof window !== "undefined") {
        localStorage.removeItem("kost_erp_session");
      }
      applyUnauthenticated();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        role,
        isLoading,
        authError,
        businesses,
        memberships,
        roles,
        properties,
        activeBusiness,
        activeMembership,
        activeProperty,
        needsOnboarding,
        mustChangePassword,
        isPasswordRecovery,
        switchBusiness,
        switchProperty,
        signIn,
        signUp,
        requestPasswordReset,
        completePasswordRecovery,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
