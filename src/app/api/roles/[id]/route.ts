import { requireCloudContext } from "@/lib/server/auth-guard";
import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { ApiError, isValidUuid, jsonError, jsonOk, parseJsonBody } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireCloudContext(request, {
      requireProperty: false,
      allowedRoles: ["owner"],
    });
    const { id } = await context.params;
    if (!isValidUuid(id)) throw new ApiError(400, "ID role tidak valid.");

    const body = await parseJsonBody<{
      name?: string;
      description?: string;
      badge_color?: string;
      permissions?: string[];
    }>(request);

    const admin = getSupabaseAdmin();
    const businessId = ctx.activeBusiness!.id;

    const { data: existing } = await admin
      .from("business_roles")
      .select("*")
      .eq("id", id)
      .eq("business_id", businessId)
      .maybeSingle();
    if (!existing) throw new ApiError(404, "Role tidak ditemukan di bisnis ini.");

    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (body.name !== undefined && body.name.trim()) updates.name = body.name.trim();
    if (body.description !== undefined) updates.description = body.description;
    if (body.badge_color !== undefined) updates.badge_color = body.badge_color;
    if (Array.isArray(body.permissions) && existing.slug !== "owner") {
      updates.permissions = body.permissions;
    }

    const { data, error } = await admin
      .from("business_roles")
      .update(updates)
      .eq("id", id)
      .eq("business_id", businessId)
      .select()
      .single();
    if (error) throw error;
    return jsonOk(data);
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireCloudContext(request, {
      requireProperty: false,
      allowedRoles: ["owner"],
    });
    const { id } = await context.params;
    if (!isValidUuid(id)) throw new ApiError(400, "ID role tidak valid.");

    const admin = getSupabaseAdmin();
    const businessId = ctx.activeBusiness!.id;

    const { data: existing } = await admin
      .from("business_roles")
      .select("*")
      .eq("id", id)
      .eq("business_id", businessId)
      .maybeSingle();
    if (!existing) throw new ApiError(404, "Role tidak ditemukan.");
    if (existing.is_system) {
      throw new ApiError(409, "Role sistem bawaan (Owner, Admin, Staff) tidak dapat dihapus.");
    }

    const { data: assigned } = await admin
      .from("business_members")
      .select("id")
      .eq("business_id", businessId)
      .eq("business_role_id", id)
      .eq("status", "active");
    if ((assigned || []).length > 0) {
      throw new ApiError(
        409,
        `Role "${existing.name}" masih digunakan oleh ${assigned!.length} anggota tim.`
      );
    }

    const { error } = await admin
      .from("business_roles")
      .delete()
      .eq("id", id)
      .eq("business_id", businessId);
    if (error) throw error;
    return jsonOk({ success: true });
  } catch (err) {
    return jsonError(err);
  }
}
