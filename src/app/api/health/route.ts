import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { jsonError, jsonOk } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const admin = getSupabaseAdmin();
    const { error } = await admin.from("businesses").select("id").limit(1);
    if (error && (error.code === "42P01" || error.code === "42703")) {
      return jsonError(error);
    }
    return jsonOk({
      status: "ok",
      service: "kost-cloud-erp-nextjs",
      database: "Supabase Connected",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return jsonError(err);
  }
}
