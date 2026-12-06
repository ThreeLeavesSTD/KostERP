import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import type {
  Business,
  BusinessMember,
  Property,
  RolePermissionConfig,
  UserProfile,
} from "@/types";
import { ALL_PERMISSIONS, getPermissionsForRole } from "@/lib/permissions";
import { getSupabaseAdmin } from "./supabase-admin";
import { ApiError, isValidUuid } from "./http";

export interface AuthenticatedContext {
  user: User;
  profile: UserProfile | null;
  memberships: BusinessMember[];
  businesses: Business[];
  roles: RolePermissionConfig[];
  properties: Property[];
  activeBusiness: Business | null;
  activeMembership: BusinessMember | null;
  accessibleProperties: Property[];
  activeProperty: Property | null;
  role: string;
  permissions: string[];
  mustChangePassword: boolean;
  needsOnboarding: boolean;
}

export interface GuardOptions {
  allowWithoutWorkspace?: boolean;
  allowMustChangePassword?: boolean;
  requireProperty?: boolean;
  allowedRoles?: string[];
  requiredPermission?: string;
}

export async function resolveAuthenticatedUser(request: Request): Promise<User> {
  const admin = getSupabaseAdmin();
  const authHeader = request.headers.get("authorization");
  const bearer = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();

  if (bearer) {
    const { data, error } = await admin.auth.getUser(bearer);
    if (error || !data?.user || (data.user as { is_anonymous?: boolean }).is_anonymous) {
      throw new ApiError(401, "Sesi tidak valid atau kedaluwarsa. Silakan login kembali.", "UNAUTHENTICATED");
    }
    return data.user;
  }

  // Fallback: SSR cookie session (useful for browser downloads / same-origin calls)
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (supabaseUrl && supabaseAnonKey) {
    try {
      const cookieStore = await cookies();
      const ssr = createServerClient(supabaseUrl, supabaseAnonKey, {
        cookies: {
          getAll: () => cookieStore.getAll(),
          setAll: () => {},
        },
      });
      const { data, error } = await ssr.auth.getUser();
      if (!error && data?.user && !(data.user as { is_anonymous?: boolean }).is_anonymous) {
        return data.user;
      }
    } catch {
      // Ignore cookie failure in non-request contexts
    }
  }

  throw new ApiError(401, "Unauthorized: Token login diperlukan.", "UNAUTHENTICATED");
}

function memberCanSeeProperty(member: BusinessMember, property: Property): boolean {
  if (property.business_id && property.business_id !== member.business_id) {
    return false;
  }
  if (member.role === "owner") return true;
  if (!member.property_scope || member.property_scope.length === 0) return true;
  return member.property_scope.includes(property.id);
}

export async function loadAuthenticatedContext(
  request: Request,
  userOverride?: User
): Promise<AuthenticatedContext> {
  const admin = getSupabaseAdmin();
  const user = userOverride ?? (await resolveAuthenticatedUser(request));

  const [{ data: userProfileRow }, { data: rawMemberships, error: memError }] = await Promise.all([
    admin
      .from("user_profiles")
      .select("id, full_name, role, custom_role_id, property_id, phone_number, is_active, login_id, email, created_at, updated_at")
      .eq("id", user.id)
      .maybeSingle(),
    admin
      .from("business_members")
      .select("*")
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("created_at", { ascending: true }),
  ]);

  if (memError) throw memError;

  const memberRows = (rawMemberships || []) as Array<BusinessMember & { business_role_id?: string | null }>;
  const businessIds = [...new Set(memberRows.map((m) => m.business_id).filter(Boolean))];

  let businesses: Business[] = [];
  let roles: RolePermissionConfig[] = [];
  let properties: Property[] = [];

  if (businessIds.length > 0) {
    const [bizRes, roleRes, propRes] = await Promise.all([
      admin.from("businesses").select("*").in("id", businessIds).order("created_at", { ascending: true }),
      admin.from("business_roles").select("*").in("business_id", businessIds).order("is_system", { ascending: false }),
      admin.from("properties").select("*").in("business_id", businessIds).order("created_at", { ascending: true }),
    ]);

    if (bizRes.error) throw bizRes.error;
    if (roleRes.error) throw roleRes.error;
    if (propRes.error) throw propRes.error;

    businesses = (bizRes.data || []) as Business[];
    roles = (roleRes.data || []) as RolePermissionConfig[];
    properties = (propRes.data || []) as Property[];
  }

  const enrichedMemberships: BusinessMember[] = memberRows.map((member) => {
    const matchedRole =
      roles.find((r) => r.id === member.business_role_id) ||
      roles.find((r) => r.business_id === member.business_id && r.slug === member.role);

    const permissions =
      member.role === "owner"
        ? [...ALL_PERMISSIONS]
        : getPermissionsForRole(member.role, matchedRole?.permissions);

    return {
      ...member,
      role_name: matchedRole?.name || member.role,
      permissions,
    };
  });

  const mustChangePassword = enrichedMemberships.some((m) => m.must_change_password);
  const needsOnboarding = enrichedMemberships.length === 0;

  const url = new URL(request.url);
  const requestedBizHeader =
    request.headers.get("x-business-id")?.trim() || url.searchParams.get("businessId")?.trim() || "";
  const requestedPropHeader =
    request.headers.get("x-property-id")?.trim() || url.searchParams.get("propertyId")?.trim() || "";

  let activeMembership: BusinessMember | null = null;
  if (enrichedMemberships.length > 0) {
    if (requestedBizHeader) {
      if (!isValidUuid(requestedBizHeader)) {
        throw new ApiError(400, "Header X-Business-Id tidak valid.", "INVALID_BUSINESS_ID");
      }
      activeMembership = enrichedMemberships.find((m) => m.business_id === requestedBizHeader) || null;
      if (!activeMembership) {
        throw new ApiError(403, "Akun Anda tidak memiliki akses ke bisnis yang diminta.", "BUSINESS_FORBIDDEN");
      }
    } else {
      activeMembership = enrichedMemberships[0];
    }
  }

  const activeBusiness = activeMembership
    ? businesses.find((b) => b.id === activeMembership.business_id) || null
    : null;

  const accessibleProperties = activeMembership
    ? properties.filter((p) => memberCanSeeProperty(activeMembership!, p))
    : [];

  let activeProperty: Property | null = null;
  if (accessibleProperties.length > 0) {
    if (requestedPropHeader) {
      if (!isValidUuid(requestedPropHeader)) {
        throw new ApiError(400, "Header X-Property-Id tidak valid.", "INVALID_PROPERTY_ID");
      }
      activeProperty = accessibleProperties.find((p) => p.id === requestedPropHeader) || null;
      if (!activeProperty) {
        throw new ApiError(403, "Akun Anda tidak memiliki akses ke Kost Room yang diminta.", "PROPERTY_FORBIDDEN");
      }
    } else {
      activeProperty = accessibleProperties[0];
    }
  }

  const role = activeMembership?.role || userProfileRow?.role || "admin";
  const permissions = activeMembership?.permissions || [];

  const profile: UserProfile = {
    id: user.id,
    full_name:
      activeMembership?.display_name ||
      userProfileRow?.full_name ||
      (user.user_metadata?.full_name as string) ||
      user.email ||
      "Pengguna",
    email: activeMembership?.email || userProfileRow?.email || user.email || undefined,
    phone_number: activeMembership?.phone_number || userProfileRow?.phone_number || user.phone || undefined,
    login_id: activeMembership?.login_id || userProfileRow?.login_id || null,
    role,
    custom_role_id: activeMembership?.business_role_id || activeMembership?.role || null,
    role_name: activeMembership?.role_name || role,
    permissions,
    business_id: activeBusiness?.id || null,
    business_name: activeBusiness?.name || null,
    property_id: activeProperty?.id || null,
    property_name: activeProperty?.name || undefined,
    property_scope: activeMembership?.property_scope ?? null,
    must_change_password: mustChangePassword,
    is_active: true,
    created_at: userProfileRow?.created_at || user.created_at,
  };

  return {
    user,
    profile,
    memberships: enrichedMemberships,
    businesses,
    roles,
    properties,
    activeBusiness,
    activeMembership,
    accessibleProperties,
    activeProperty,
    role,
    permissions,
    mustChangePassword,
    needsOnboarding,
  };
}

export async function requireCloudContext(
  request: Request,
  options: GuardOptions = {}
): Promise<AuthenticatedContext> {
  const ctx = await loadAuthenticatedContext(request);

  if (ctx.mustChangePassword && !options.allowMustChangePassword) {
    throw new ApiError(
      403,
      "Anda harus mengganti password sementara terlebih dahulu sebelum mengakses data.",
      "PASSWORD_CHANGE_REQUIRED"
    );
  }

  if (ctx.needsOnboarding) {
    if (options.allowWithoutWorkspace) {
      return ctx;
    }
    throw new ApiError(
      403,
      "Akun belum terhubung ke bisnis kost. Selesaikan onboarding terlebih dahulu.",
      "ONBOARDING_REQUIRED"
    );
  }

  if (options.requireProperty !== false && !ctx.activeProperty) {
    throw new ApiError(
      409,
      "Belum ada Kost Room yang tersedia atau dipilih untuk akun Anda.",
      "PROPERTY_REQUIRED"
    );
  }

  if (options.allowedRoles && !options.allowedRoles.includes(ctx.role)) {
    throw new ApiError(
      403,
      `Akses ditolak: aksi ini memerlukan peran ${options.allowedRoles.join(" / ")}.`,
      "FORBIDDEN"
    );
  }

  if (
    options.requiredPermission &&
    ctx.role !== "owner" &&
    !ctx.permissions.includes(options.requiredPermission)
  ) {
    throw new ApiError(
      403,
      `Akses ditolak: akun tidak memiliki izin modul '${options.requiredPermission}'.`,
      "FORBIDDEN"
    );
  }

  return ctx;
}
