import { requireCloudContext } from "@/lib/server/auth-guard";
import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { logAccountAuditEvent } from "@/lib/server/onboarding-seed";
import { ApiError, isValidUuid, jsonError, jsonOk } from "@/lib/server/http";

export const dynamic = "force-dynamic";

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
    if (!isValidUuid(id)) throw new ApiError(400, "ID undangan tidak valid.");

    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("business_invitations")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", id)
      .eq("business_id", ctx.activeBusiness!.id)
      .is("revoked_at", null)
      .select("id, code_hint")
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new ApiError(404, "Kode undangan tidak ditemukan atau sudah dicabut.");

    await logAccountAuditEvent({
      businessId: ctx.activeBusiness!.id,
      actorUserId: ctx.user.id,
      eventType: "invite_revoked",
      metadata: { invitationId: id, hint: data.code_hint },
    });

    return jsonOk({ success: true });
  } catch (err) {
    return jsonError(err);
  }
}
