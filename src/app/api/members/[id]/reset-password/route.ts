import { requireCloudContext } from "@/lib/server/auth-guard";
import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { logAccountAuditEvent } from "@/lib/server/onboarding-seed";
import { ApiError, generateTempPassword, isValidUuid, jsonError, jsonOk, parseJsonBody } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function POST(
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

    const body = await parseJsonBody<{ password?: string }>(request);
    const newPassword = body.password?.trim() || generateTempPassword(12);
    if (newPassword.length < 8 || newPassword.length > 128) {
      throw new ApiError(422, "Password sementara baru harus 8–128 karakter.");
    }

    const admin = getSupabaseAdmin();
    const businessId = ctx.activeBusiness!.id;
    const { data: target } = await admin
      .from("business_members")
      .select("*")
      .eq("id", id)
      .eq("business_id", businessId)
      .maybeSingle();

    if (!target || !target.user_id) {
      throw new ApiError(404, "Anggota aktif tidak ditemukan.");
    }
    if (target.role === "owner" || target.user_id === ctx.user.id || (ctx.role === "admin" && target.role === "admin")) {
      throw new ApiError(403, "Anda tidak diizinkan mereset password akun ini.");
    }

    const { error: resetErr } = await admin.auth.admin.updateUserById(target.user_id, {
      password: newPassword,
    });
    if (resetErr) throw new ApiError(400, resetErr.message || "Gagal mereset password.");

    await admin
      .from("business_members")
      .update({
        must_change_password: true,
        version: target.version + 1,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("business_id", businessId);

    await logAccountAuditEvent({
      businessId,
      actorUserId: ctx.user.id,
      targetMemberId: id,
      eventType: "member_password_reset",
    });

    return jsonOk({ password: newPassword });
  } catch (err) {
    return jsonError(err);
  }
}
