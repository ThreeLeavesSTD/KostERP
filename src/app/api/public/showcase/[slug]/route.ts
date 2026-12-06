import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { ApiError, jsonError, jsonOk } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/**
 * Public read-only Kost Room Showcase endpoint by slug.
 * Exposes ONLY Kost Rooms that explicitly enable public_showcase_enabled = true.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const cleanSlug = String(slug || "").trim().toLowerCase();
    if (!cleanSlug) throw new ApiError(400, "Slug showcase wajib diisi.");

    const admin = getSupabaseAdmin();
    const { data: property, error: propErr } = await admin
      .from("properties")
      .select("id, name, address, city, phone, description, cover_image, public_slug")
      .eq("public_slug", cleanSlug)
      .eq("public_showcase_enabled", true)
      .maybeSingle();

    if (propErr) throw propErr;
    if (!property) throw new ApiError(404, "Showcase Kost Room tidak ditemukan atau sedang nonaktif.");

    const [{ data: roomTypes }, { data: rooms }] = await Promise.all([
      admin
        .from("room_types")
        .select("id, name, slug, base_price, facilities, room_size, description, photos, display_order")
        .eq("property_id", property.id)
        .eq("is_active", true)
        .order("display_order", { ascending: true }),
      admin
        .from("rooms")
        .select("id, room_number, floor, room_type, room_type_id, base_price, facilities, status, description, photos")
        .eq("property_id", property.id)
        .order("room_number", { ascending: true }),
    ]);

    return jsonOk({
      property,
      roomTypes: roomTypes || [],
      rooms: (rooms || []).map((r: any) => ({
        id: r.id,
        room_number: r.room_number,
        floor: r.floor,
        room_type: r.room_type,
        room_type_id: r.room_type_id,
        base_price: Number(r.base_price),
        facilities: r.facilities || [],
        status: r.status,
        description: r.description,
        photos: r.photos || [],
      })),
    });
  } catch (err) {
    return jsonError(err);
  }
}
