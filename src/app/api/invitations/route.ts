import { requireCloudContext } from "@/lib/server/auth-guard";
import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { logAccountAuditEvent } from "@/lib/server/onboarding-seed";
import { ApiError, generateInviteCode, isValidUuid, jsonError, jsonOk, parseJsonBody } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const ctx = await requireCloudContext(request, {
      requireProperty: false,
      allowedRoles: ["owner", "admin"],
      requiredPermission: "staff-management",
    });
    const admin = getSupabaseAdmin();
    const [{ data, error }, { data: roles }] = await Promise.all([
      admin
        .from("business_invitations")
        .select("id, business_id, role, business_role_id, property_scope, invited_email, code_hint, max_uses, uses_count, expires_at, revoked_at, created_at")
        .eq("business_id", ctx.activeBusiness!.id)
        .order("created_at", { ascending: false }),
      admin
        .from("business_roles")
        .select("id, name, slug")
        .eq("business_id", ctx.activeBusiness!.id),
    ]);
    if (error) throw error;

    const enriched = (data || []).map((inv: any) => ({
      ...inv,
      role_name: roles?.find((r: any) => r.id === inv.business_role_id)?.name || inv.role,
    }));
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
      role?: string;
      businessRoleId?: string;
      propertyScope?: string[] | null;
      invitedEmail?: string;
      maxUses?: number;
      expiresInDays?: number;
    }>(request);

    const admin = getSupabaseAdmin();
    const businessId = ctx.activeBusiness!.id;

    // Determine role & custom business_role_id within business
    let systemRole: "admin" | "cleaning_staff" = body.role === "cleaning_staff" ? "cleaning_staff" : "admin";
    let businessRoleId: string | null = null;

    if (isValidUuid(body.businessRoleId)) {
      const { data: customRole } = await admin
        .from("business_roles")
        .select("id, slug")
        .eq("id", body.businessRoleId)
        .eq("business_id", businessId)
        .maybeSingle();
      if (!customRole) throw new ApiError(422, "Role tidak ditemukan di bisnis ini.");
      if (customRole.slug === "owner") throw new ApiError(403, "Undangan tidak boleh memberikan role Owner.");
      businessRoleId = customRole.id;
      systemRole = customRole.slug === "cleaning_staff" ? "cleaning_staff" : "admin";
    } else {
      const { data: matched } = await admin
        .from("business_roles")
        .select("id, slug")
        .eq("business_id", businessId)
        .eq("slug", systemRole)
        .maybeSingle();
      businessRoleId = matched?.id || null;
    }

    if (ctx.role === "admin" && systemRole === "admin") {
      throw new ApiError(403, "Hanya Owner yang dapat membuat kode undangan untuk Admin.", "FORBIDDEN");
    }

    // Validate propertyScope belongs to business
    let scopedProps: string[] | null = null;
    if (Array.isArray(body.propertyScope) && body.propertyScope.length > 0) {
      const { data: validProps } = await admin
        .from("properties")
        .select("id")
        .eq("business_id", businessId)
        .in("id", body.propertyScope);
      scopedProps = (validProps || []).map((p: { id: string }) => p.id);
      if (scopedProps.length === 0) {
        throw new ApiError(422, "Pilih minimal satu Kost Room yang valid.");
      }
    }

    const invitedEmail = body.invitedEmail?.trim().toLowerCase() || null;
    if (invitedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invitedEmail)) {
      throw new ApiError(422, "Format email undangan tidak valid.");
    }

    const { code, digest, hint } = generateInviteCode();
    const maxUses = Math.min(Math.max(Number(body.maxUses || 1), 1), 25);
    const expiresDays = Math.min(Math.max(Number(body.expiresInDays || 7), 1), 30);
    const expiresAt = new Date(Date.now() + expiresDays * 24 * 60 * 60 * 1000).toISOString();

    const { data: created, error } = await admin
      .from("business_invitations")
      .insert({
        business_id: businessId,
        role: systemRole,
        business_role_id: businessRoleId,
        property_scope: scopedProps,
        invited_email: invitedEmail,
        token_digest: digest,
        code_hint: hint,
        max_uses: maxUses,
        expires_at: expiresAt,
        created_by: ctx.user.id,
      })
      .select()
      .single();
    if (error) throw error;

    await logAccountAuditEvent({
      businessId,
      actorUserId: ctx.user.id,
      eventType: "invite_created",
      metadata: { role: systemRole, hint, maxUses },
    });

    // Plain code is returned ONLY once at creation time
    return jsonOk({ ...created, code }, 201);
  } catch (err) {
    return jsonError(err);
  }
}
