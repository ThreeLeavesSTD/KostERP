import { resolveAuthenticatedUser } from "@/lib/server/auth-guard";
import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { logAccountAuditEvent } from "@/lib/server/onboarding-seed";
import {
  ApiError,
  jsonError,
  jsonOk,
  normalizeInviteCode,
  parseJsonBody,
  sha256Hex,
} from "@/lib/server/http";

export const dynamic = "force-dynamic";

async function findValidInvitation(rawCode: string, userEmail: string) {
  const cleanCode = normalizeInviteCode(rawCode);
  if (!cleanCode || cleanCode.length < 6) {
    throw new ApiError(422, "Masukkan kode undangan yang valid.");
  }

  const admin = getSupabaseAdmin();
  const digest = sha256Hex(cleanCode);
  const { data: invite, error } = await admin
    .from("business_invitations")
    .select("*")
    .eq("token_digest", digest)
    .maybeSingle();

  if (error) throw error;
  if (!invite) {
    throw new ApiError(404, "Kode undangan tidak ditemukan.", "INVITE_NOT_FOUND");
  }
  if (invite.revoked_at) {
    throw new ApiError(403, "Kode undangan sudah dicabut oleh Owner.", "INVITE_REVOKED");
  }
  if (new Date(invite.expires_at).getTime() <= Date.now()) {
    throw new ApiError(403, "Kode undangan sudah kedaluwarsa.", "INVITE_EXPIRED");
  }
  if (invite.uses_count >= invite.max_uses) {
    throw new ApiError(403, "Kuota pemakaian kode undangan sudah habis.", "INVITE_EXHAUSTED");
  }
  if (invite.invited_email && invite.invited_email.toLowerCase() !== userEmail.toLowerCase()) {
    throw new ApiError(403, "Kode undangan ini khusus untuk alamat email yang didaftarkan Owner.", "INVITE_EMAIL_MISMATCH");
  }

  return invite;
}

export async function GET(request: Request) {
  try {
    const user = await resolveAuthenticatedUser(request);
    const code = new URL(request.url).searchParams.get("code") || "";
    const email = (user.email || "").trim().toLowerCase();
    const invite = await findValidInvitation(code, email);

    const admin = getSupabaseAdmin();
    const [{ data: biz }, { data: roleRow }, { data: props }] = await Promise.all([
      admin.from("businesses").select("id, name, timezone").eq("id", invite.business_id).single(),
      invite.business_role_id
        ? admin.from("business_roles").select("id, name").eq("id", invite.business_role_id).maybeSingle()
        : Promise.resolve({ data: null }),
      admin.from("properties").select("id, name, city").eq("business_id", invite.business_id),
    ]);

    const scopedProperties =
      invite.property_scope && invite.property_scope.length > 0
        ? (props || []).filter((p: { id: string }) => invite.property_scope.includes(p.id))
        : props || [];

    return jsonOk({
      business: biz,
      role: invite.role,
      role_name: roleRow?.name || (invite.role === "admin" ? "Admin Pengelola" : "Staff"),
      properties: scopedProperties,
      expires_at: invite.expires_at,
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await resolveAuthenticatedUser(request);
    const body = await parseJsonBody<{ code?: string; displayName?: string }>(request);
    const email = (user.email || "").trim().toLowerCase();
    if (!email) {
      throw new ApiError(422, "Akun harus memiliki email untuk bergabung lewat kode undangan.");
    }

    const invite = await findValidInvitation(body.code || "", email);
    const admin = getSupabaseAdmin();

    // Atomic CAS increment on uses_count
    const { data: claimed, error: claimErr } = await admin
      .from("business_invitations")
      .update({ uses_count: invite.uses_count + 1 })
      .eq("id", invite.id)
      .eq("uses_count", invite.uses_count)
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .select()
      .maybeSingle();

    if (claimErr) throw claimErr;
    if (!claimed) {
      throw new ApiError(409, "Kode undangan baru saja diklaim atau berubah. Coba lagi.", "INVITE_CONFLICT");
    }

    const displayName =
      body.displayName?.trim() ||
      (user.user_metadata?.full_name as string)?.trim() ||
      email.split("@")[0];

    try {
      let roleId = invite.business_role_id;
      if (!roleId) {
        const { data: sysRole } = await admin
          .from("business_roles")
          .select("id")
          .eq("business_id", invite.business_id)
          .eq("slug", invite.role)
          .maybeSingle();
        roleId = sysRole?.id || null;
      }

      const { data: existingMember } = await admin
        .from("business_members")
        .select("*")
        .eq("business_id", invite.business_id)
        .eq("email", email)
        .maybeSingle();

      if (existingMember && existingMember.role === "owner") {
        throw new ApiError(409, "Akun ini sudah menjadi Owner pada bisnis tersebut.");
      }

      const nowIso = new Date().toISOString();
      const { data: member, error: memErr } = await admin
        .from("business_members")
        .upsert(
          {
            ...(existingMember ? { id: existingMember.id, version: existingMember.version + 1 } : {}),
            business_id: invite.business_id,
            user_id: user.id,
            email,
            display_name: displayName,
            phone_number: user.phone || existingMember?.phone_number || null,
            role: invite.role,
            business_role_id: roleId,
            property_scope: invite.property_scope || null,
            status: "active",
            must_change_password: false,
            invited_by: invite.created_by || null,
            joined_at: nowIso,
            updated_at: nowIso,
          },
          { onConflict: "business_id,email" }
        )
        .select()
        .single();

      if (memErr) throw memErr;

      await logAccountAuditEvent({
        businessId: invite.business_id,
        actorUserId: user.id,
        targetMemberId: member.id,
        eventType: "invite_claimed",
        metadata: { role: invite.role, hint: invite.code_hint },
      });

      return jsonOk({ member, business_id: invite.business_id }, 201);
    } catch (innerErr) {
      await admin
        .from("business_invitations")
        .update({ uses_count: invite.uses_count })
        .eq("id", invite.id);
      throw innerErr;
    }
  } catch (err) {
    return jsonError(err);
  }
}
