import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { isValidUuid, jsonError, jsonOk } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const webhookSecret = process.env.N8N_WEBHOOK_SECRET;
    if (webhookSecret) {
      const provided = req.headers.get("x-webhook-secret");
      if (provided !== webhookSecret) {
        return NextResponse.json(
          { success: false, error: "Forbidden: Invalid webhook secret" },
          { status: 403 }
        );
      }
    }

    const body = await req.json();
    const {
      property_id,
      property_slug,
      sender_phone,
      tenant_phone,
      sender_name,
      tenant_name,
      room_number,
      message,
      raw_chat_message,
      category,
      priority,
      ai_summary,
      ai_extracted_summary,
      ai_reply,
      ai_response_sent,
    } = body || {};

    const textMessage = raw_chat_message || message;
    if (!textMessage || !room_number) {
      return NextResponse.json(
        {
          success: false,
          message: "room_number dan message wajib diisi pada payload webhook WhatsApp CS AI.",
        },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdmin();
    let targetPropertyId: string | null = isValidUuid(property_id) ? property_id : null;

    if (!targetPropertyId && typeof property_slug === "string" && property_slug.trim()) {
      const { data: prop } = await admin
        .from("properties")
        .select("id")
        .eq("public_slug", property_slug.trim().toLowerCase())
        .maybeSingle();
      targetPropertyId = prop?.id || null;
    }

    if (!targetPropertyId) {
      return NextResponse.json(
        {
          success: false,
          message: "property_id (UUID) atau property_slug wajib disertakan untuk menentukan Kost Room target.",
        },
        { status: 400 }
      );
    }

    const { data: room } = await admin
      .from("rooms")
      .select("id")
      .eq("property_id", targetPropertyId)
      .eq("room_number", String(room_number).trim())
      .maybeSingle();

    const phone = String(tenant_phone || sender_phone || "").trim();
    let tenantId: string | null = null;
    if (phone) {
      const { data: tenant } = await admin
        .from("tenants")
        .select("id")
        .eq("property_id", targetPropertyId)
        .eq("phone_number", phone)
        .maybeSingle();
      tenantId = tenant?.id || null;
    }

    const { data: inserted, error } = await admin
      .from("room_complaints")
      .insert({
        property_id: targetPropertyId,
        room_id: room?.id || null,
        room_number: String(room_number).trim(),
        tenant_id: tenantId,
        tenant_name: String(tenant_name || sender_name || "Penghuni WhatsApp").trim(),
        tenant_phone: phone || "-",
        source: "whatsapp_cs_ai",
        raw_chat_message: String(textMessage),
        ai_extracted_summary: ai_extracted_summary || ai_summary || `Keluhan Kamar ${room_number}: ${String(textMessage).slice(0, 80)}`,
        ai_response_sent: ai_response_sent || ai_reply || "Laporan Anda telah dicatat oleh sistem ke database cloud.",
        category: category || "general",
        priority: priority || "medium",
        status: "pending",
      })
      .select()
      .single();

    if (error) throw error;

    return jsonOk(inserted, 201);
  } catch (error) {
    return jsonError(error);
  }
}
