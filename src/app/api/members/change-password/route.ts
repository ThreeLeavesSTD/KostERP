import { requireCloudContext } from "@/lib/server/auth-guard";
import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { logAccountAuditEvent } from "@/lib/server/onboarding-seed";
import { ApiError, jsonError, jsonOk, parseJsonBody } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const ctx = await requireCloudContext(request, {
      allowMustChangePassword: true,
      allowWithoutWorkspace: true,
      requireProperty: false,
    });

    const body = await parseJsonBody<{ password?: string }>(request);
    const password = body.password?.trim() || "";
    if (password.length < 8 || password.length > 128) {
      throw new ApiError(422, "Password baru harus antara 8 hingga 128 karakter.");
    }

    const admin = getSupabaseAdmin();
    const { error: updAuthErr } = await admin.auth.admin.updateUserById(ctx.user.id, {
      password,
    });
    if (updAuthErr) {
      throw new ApiError(400, updAuthErr.message || "Gagal memperbarui password.");
    }

    const nowIso = new Date().toISOString();
    for (const membership of ctx.memberships) {
      await admin
        .from("business_members")
        .update({
          must_change_password: false,
          version: membership.version + 1,
          updated_at: nowIso,
        })
        .eq("id", membership.id)
        .eq("user_id", ctx.user.id);

      await logAccountAuditEvent({
        businessId: membership.business_id,
        actorUserId: ctx.user.id,
        targetMemberId: membership.id,
        eventType: "password_changed",
      });
    }

    return jsonOk({ changed: true });
  } catch (err) {
    return jsonError(err);
  }
}
