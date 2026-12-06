import { requireCloudContext } from "@/lib/server/auth-guard";
import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { logAccountAuditEvent } from "@/lib/server/onboarding-seed";
import { ApiError, isValidUuid, jsonError, jsonOk, parseJsonBody } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireCloudContext(request, {
      requireProperty: false,
      allowedRoles: ["owner", "admin"],
      requiredPermission: "staff-management",
    });
    const { id } = await context.params;
    if (!isValidUuid(id)) throw new ApiError(400, "ID anggota tidak valid.");

    const body = await parseJsonBody<{
      version?: number;
      role?: string;
      business_role_id?: string | null;
      property_scope?: string[] | null;
      display_name?: string;
      full_name?: string;
      phone_number?: string;
      is_active?: boolean;
    }>(request);

    const admin = getSupabaseAdmin();
    const businessId = ctx.activeBusiness!.id;
    const { data: target, error: loadErr } = await admin
      .from("business_members")
      .select("*")
      .eq("id", id)
      .eq("business_id", businessId)
      .maybeSingle();
    if (loadErr) throw loadErr;
    if (!target) throw new ApiError(404, "Anggota tidak ditemukan.");

    if (target.role === "owner" || target.user_id === ctx.user.id || (ctx.role === "admin" && target.role === "admin")) {
      throw new ApiError(403, "Owner, akun sendiri, atau Admin lain tidak dapat diubah.");
    }

    if (typeof body.version === "number" && body.version !== target.version) {
      throw new ApiError(409, "Data anggota telah berubah. Muat ulang dan coba lagi.", "VERSION_CONFLICT");
    }

    const updates: Record<string, any> = {
      updated_at: new Date().toISOString(),
      version: target.version + 1,
    };

    const name = body.display_name ?? body.full_name;
    if (typeof name === "string" && name.trim()) updates.display_name = name.trim();
    if (typeof body.phone_number === "string") updates.phone_number = body.phone_number.trim() || null;
    if (typeof body.is_active === "boolean") updates.status = body.is_active ? "active" : "revoked";

    if (body.property_scope !== undefined) {
      if (Array.isArray(body.property_scope) && body.property_scope.length > 0) {
        const { data: validProps } = await admin
          .from("properties")
          .select("id")
          .eq("business_id", businessId)
          .in("id", body.property_scope);
        updates.property_scope = (validProps || []).map((p: { id: string }) => p.id);
      } else {
        updates.property_scope = null;
      }
    }

    const requestedRole = body.business_role_id ?? body.role;
    if (requestedRole !== undefined && requestedRole !== null) {
      if (requestedRole === "owner") throw new ApiError(403, "Role Owner tidak dapat diberikan via edit.");
      if (isValidUuid(requestedRole)) {
        const { data: roleRow } = await admin
          .from("business_roles")
          .select("id, slug")
          .eq("id", requestedRole)
          .eq("business_id", businessId)
          .maybeSingle();
        if (!roleRow || roleRow.slug === "owner") throw new ApiError(422, "Role tidak valid.");
        if (ctx.role === "admin" && roleRow.slug === "admin") {
          throw new ApiError(403, "Hanya Owner yang dapat menetapkan role Admin.");
        }
        updates.business_role_id = roleRow.id;
        updates.role = roleRow.slug === "cleaning_staff" ? "cleaning_staff" : "admin";
      } else {
        const nextSlug = requestedRole === "cleaning_staff" ? "cleaning_staff" : "admin";
        if (ctx.role === "admin" && nextSlug === "admin") {
          throw new ApiError(403, "Hanya Owner yang dapat menetapkan role Admin.");
        }
        const { data: sysRole } = await admin
          .from("business_roles")
          .select("id")
          .eq("business_id", businessId)
          .eq("slug", requestedRole)
          .maybeSingle();
        updates.role = nextSlug;
        updates.business_role_id = sysRole?.id || null;
      }
    }

    const { data: updated, error: updErr } = await admin
      .from("business_members")
      .update(updates)
      .eq("id", id)
      .eq("business_id", businessId)
      .eq("version", target.version)
      .select()
      .maybeSingle();
    if (updErr) throw updErr;
    if (!updated) throw new ApiError(409, "Konflik versi data anggota. Muat ulang.", "VERSION_CONFLICT");

    await logAccountAuditEvent({
      businessId,
      actorUserId: ctx.user.id,
      targetMemberId: id,
      eventType: "member_updated",
      metadata: { fields: Object.keys(updates) },
    });

    return jsonOk({
      ...updated,
      full_name: updated.display_name,
      custom_role_id: updated.business_role_id || updated.role,
      is_active: updated.status === "active",
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return PATCH(request, context);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireCloudContext(request, {
      requireProperty: false,
      allowedRoles: ["owner", "admin"],
      requiredPermission: "staff-management",
    });
    const { id } = await context.params;
    if (!isValidUuid(id)) throw new ApiError(400, "ID anggota tidak valid.");

    const admin = getSupabaseAdmin();
    const businessId = ctx.activeBusiness!.id;
    const { data: target } = await admin
      .from("business_members")
      .select("*")
      .eq("id", id)
      .eq("business_id", businessId)
      .maybeSingle();
    if (!target) throw new ApiError(404, "Anggota tidak ditemukan.");

    if (target.role === "owner" || target.user_id === ctx.user.id || (ctx.role === "admin" && target.role === "admin")) {
      throw new ApiError(403, "Akses Owner, akun sendiri, atau Admin lain tidak dapat dicabut.");
    }

    const { data: revoked, error } = await admin
      .from("business_members")
      .update({
        status: "revoked",
        version: target.version + 1,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("business_id", businessId)
      .select()
      .single();
    if (error) throw error;

    await logAccountAuditEvent({
      businessId,
      actorUserId: ctx.user.id,
      targetMemberId: id,
      eventType: "member_revoked",
    });

    return jsonOk({ success: true, member: revoked });
  } catch (err) {
    return jsonError(err);
  }
}
