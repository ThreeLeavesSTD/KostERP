import { requireCloudContext } from "@/lib/server/auth-guard";
import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { logAccountAuditEvent } from "@/lib/server/onboarding-seed";
import {
  ApiError,
  generateTempPassword,
  isValidUuid,
  jsonError,
  jsonOk,
  parseJsonBody,
} from "@/lib/server/http";

export const dynamic = "force-dynamic";

const STAFF_EMAIL_DOMAIN = process.env.NEXT_PUBLIC_STAFF_EMAIL_DOMAIN || "staff.kost.noud.id";

async function nextStaffLoginId(admin: ReturnType<typeof getSupabaseAdmin>): Promise<string> {
  try {
    const { data, error } = await admin.rpc("get_next_staff_login_id");
    if (!error && data) return String(data);
  } catch {
    // fallback below
  }
  const { data } = await admin
    .from("business_members")
    .select("login_id")
    .not("login_id", "is", null);
  const nums = (data || [])
    .map((r: { login_id?: string | null }) => Number(r.login_id))
    .filter((n: number) => Number.isFinite(n));
  if (nums.length > 0) return String(Math.max(...nums) + 1);
  return "1300001";
}

export async function GET(request: Request) {
  try {
    const ctx = await requireCloudContext(request, { requireProperty: false });
    const admin = getSupabaseAdmin();
    const businessId = ctx.activeBusiness!.id;

    const { data: members, error } = await admin
      .from("business_members")
      .select("*")
      .eq("business_id", businessId)
      .order("created_at", { ascending: true });
    if (error) throw error;

    const roles = ctx.roles.filter((r) => r.business_id === businessId);

    // Non-owner/non-admin callers receive a redacted directory without sensitive audit/email metadata
    if (!["owner", "admin"].includes(ctx.role)) {
      return jsonOk(
        (members || [])
          .filter((m: any) => m.status === "active")
          .map((m: any) => ({
            id: m.id,
            user_id: m.user_id,
            display_name: m.display_name,
            full_name: m.display_name,
            role: m.role,
            role_name: roles.find((r) => r.id === m.business_role_id)?.name || m.role,
          }))
      );
    }

    const enriched = (members || []).map((m: any) => {
      const matchedRole =
        roles.find((r) => r.id === m.business_role_id) ||
        roles.find((r) => r.slug === m.role);
      return {
        ...m,
        full_name: m.display_name,
        custom_role_id: m.business_role_id || m.role,
        role_name: matchedRole?.name || m.role,
        is_active: m.status === "active",
      };
    });

    return jsonOk(enriched);
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireCloudContext(request, {
      requireProperty: false,
      allowedRoles: ["owner", "admin"],
      requiredPermission: "staff-management",
    });

    const body = await parseJsonBody<{
      full_name?: string;
      display_name?: string;
      email?: string;
      phone_number?: string;
      role?: string;
      business_role_id?: string;
      login_id?: string;
      password?: string;
      property_scope?: string[] | null;
    }>(request);

    const displayName = (body.display_name || body.full_name || "").trim();
    if (!displayName || displayName.length > 150) {
      throw new ApiError(422, "Nama lengkap anggota tim wajib diisi.");
    }

    const admin = getSupabaseAdmin();
    const businessId = ctx.activeBusiness!.id;

    // Resolve role & business_role_id safely inside active business
    let roleSlug: "admin" | "cleaning_staff" = "admin";
    let businessRoleId: string | null = null;
    const requestedRole = body.business_role_id || body.role || "admin";

    if (isValidUuid(requestedRole)) {
      const { data: roleRow } = await admin
        .from("business_roles")
        .select("id, slug")
        .eq("id", requestedRole)
        .eq("business_id", businessId)
        .maybeSingle();
      if (!roleRow) throw new ApiError(422, "Role tidak ditemukan di bisnis ini.");
      if (roleRow.slug === "owner") throw new ApiError(403, "Role Owner tidak dapat diberikan via tambah anggota.");
      businessRoleId = roleRow.id;
      roleSlug = roleRow.slug === "cleaning_staff" ? "cleaning_staff" : "admin";
    } else {
      if (requestedRole === "owner") {
        throw new ApiError(403, "Role Owner tidak dapat diberikan via tambah staf.");
      }
      roleSlug = requestedRole === "cleaning_staff" ? "cleaning_staff" : "admin";
      const { data: roleRow } = await admin
        .from("business_roles")
        .select("id, slug")
        .eq("business_id", businessId)
        .eq("slug", requestedRole)
        .maybeSingle();
      businessRoleId = roleRow?.id || null;
    }

    if (ctx.role === "admin" && roleSlug === "admin") {
      throw new ApiError(403, "Hanya Owner yang dapat menambahkan atau mengelola akun Admin.");
    }

    // Validate property_scope
    let propertyScope: string[] | null = null;
    if (Array.isArray(body.property_scope) && body.property_scope.length > 0) {
      const { data: validProps } = await admin
        .from("properties")
        .select("id")
        .eq("business_id", businessId)
        .in("id", body.property_scope);
      propertyScope = (validProps || []).map((p: { id: string }) => p.id);
    }

    const customLoginId = body.login_id?.trim() || null;
    const contactEmail = body.email?.trim().toLowerCase() || "";
    const generatedLoginId = customLoginId || (!contactEmail ? await nextStaffLoginId(admin) : null);
    const authEmail = contactEmail || `${generatedLoginId}@${STAFF_EMAIL_DOMAIN}`.toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authEmail)) {
      throw new ApiError(422, "Format email login tidak valid.");
    }

    // Check duplicate active membership in this business
    const { data: existingInBiz } = await admin
      .from("business_members")
      .select("*")
      .eq("business_id", businessId)
      .eq("email", authEmail)
      .maybeSingle();

    if (existingInBiz) {
      if (existingInBiz.role === "owner" || existingInBiz.user_id === ctx.user.id) {
        throw new ApiError(403, "Anggota ini tidak dapat dimodifikasi.");
      }
      if (existingInBiz.status !== "revoked") {
        throw new ApiError(409, "Email ini sudah terdaftar sebagai anggota aktif bisnis Anda.");
      }
    }

    // Check if user already exists in auth / user_profiles across the cloud platform
    let targetUserId: string | null = existingInBiz?.user_id || null;
    let createdNewAuthUser = false;
    let tempPasswordReturned: string | null = null;
    let mustChangePassword = false;

    if (!targetUserId) {
      const { data: existingProfile } = await admin
        .from("user_profiles")
        .select("id")
        .eq("email", authEmail)
        .maybeSingle();

      if (existingProfile?.id) {
        const existingAuth = await admin.auth.admin.getUserById(existingProfile.id);
        if (!existingAuth.error && existingAuth.data?.user) {
          targetUserId = existingAuth.data.user.id;
        }
      }
    }

    if (!targetUserId) {
      const rawPassword = body.password?.trim() || generateTempPassword(12);
      if (rawPassword.length < 8 || rawPassword.length > 128) {
        throw new ApiError(422, "Password sementara harus minimal 8 karakter.");
      }
      const { data: authCreated, error: authError } = await admin.auth.admin.createUser({
        email: authEmail,
        password: rawPassword,
        email_confirm: true,
        user_metadata: {
          full_name: displayName,
          login_id: generatedLoginId,
          email: contactEmail || authEmail,
        },
      });
      if (authError || !authCreated.user) {
        throw new ApiError(409, authError?.message || "Gagal membuat akun auth pengguna.");
      }
      targetUserId = authCreated.user.id;
      createdNewAuthUser = true;
      tempPasswordReturned = rawPassword;
      mustChangePassword = true;
    }

    const nowIso = new Date().toISOString();
    const { data: savedMember, error: saveError } = await admin
      .from("business_members")
      .upsert(
        {
          ...(existingInBiz ? { id: existingInBiz.id, version: existingInBiz.version + 1 } : {}),
          business_id: businessId,
          user_id: targetUserId,
          email: authEmail,
          login_id: generatedLoginId,
          display_name: displayName,
          phone_number: body.phone_number?.trim() || null,
          role: roleSlug,
          business_role_id: businessRoleId,
          property_scope: propertyScope,
          status: "active",
          must_change_password: mustChangePassword,
          invited_by: ctx.user.id,
          joined_at: nowIso,
          updated_at: nowIso,
        },
        { onConflict: "business_id,email" }
      )
      .select()
      .single();

    if (saveError) {
      if (createdNewAuthUser && targetUserId) {
        await admin.auth.admin.deleteUser(targetUserId);
      }
      throw saveError;
    }

    await logAccountAuditEvent({
      businessId,
      actorUserId: ctx.user.id,
      targetMemberId: savedMember.id,
      eventType: createdNewAuthUser ? "staff_created" : "existing_account_added",
      metadata: { role: roleSlug, email: authEmail },
    });

    return jsonOk(
      {
        ...savedMember,
        full_name: savedMember.display_name,
        custom_role_id: savedMember.business_role_id || savedMember.role,
        is_active: true,
        ...(tempPasswordReturned ? { password: tempPasswordReturned } : {}),
        linked_existing_account: !createdNewAuthUser,
      },
      201
    );
  } catch (err) {
    return jsonError(err);
  }
}
