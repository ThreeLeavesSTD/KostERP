import { requireCloudContext } from "@/lib/server/auth-guard";
import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { ApiError, jsonError, jsonOk, parseJsonBody, slugifyName } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const ctx = await requireCloudContext(request, { requireProperty: false });
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("business_roles")
      .select("*")
      .eq("business_id", ctx.activeBusiness!.id)
      .order("is_system", { ascending: false })
      .order("created_at", { ascending: true });
    if (error) throw error;
    return jsonOk(data || []);
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireCloudContext(request, {
      requireProperty: false,
      allowedRoles: ["owner"],
    });
    const body = await parseJsonBody<{
      name?: string;
      description?: string;
      badge_color?: string;
      permissions?: string[];
    }>(request);

    const name = body.name?.trim() || "";
    if (!name) throw new ApiError(422, "Nama role wajib diisi.");

    const admin = getSupabaseAdmin();
    const slug = slugifyName(name, true);

    const { data, error } = await admin
      .from("business_roles")
      .insert({
        business_id: ctx.activeBusiness!.id,
        slug,
        name,
        description: body.description?.trim() || "",
        badge_color: body.badge_color || "info",
        is_system: false,
        permissions: Array.isArray(body.permissions) ? body.permissions : [],
      })
      .select()
      .single();
    if (error) throw error;
    return jsonOk(data, 201);
  } catch (err) {
    return jsonError(err);
  }
}
