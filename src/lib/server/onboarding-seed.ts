import type { User } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "./supabase-admin";
import { ApiError, slugifyName } from "./http";

export interface ProvisionOwnerInput {
  businessName: string;
  roomName: string;
  address: string;
  city?: string;
  phone?: string;
  description?: string;
  timezone?: string;
  useDemoData?: boolean;
  initialRooms?: {
    roomCount: number;
    floors: number;
    roomTypeName: string;
    basePrice: number;
  };
}

export async function logAccountAuditEvent(params: {
  businessId: string;
  propertyId?: string | null;
  actorUserId?: string | null;
  targetMemberId?: string | null;
  eventType: string;
  metadata?: Record<string, unknown>;
}) {
  const admin = getSupabaseAdmin();
  await admin.from("account_audit_events").insert({
    business_id: params.businessId,
    property_id: params.propertyId || null,
    actor_user_id: params.actorUserId || null,
    target_member_id: params.targetMemberId || null,
    event_type: params.eventType,
    metadata: params.metadata || {},
  });
}

export async function seedStarterRoomSetup(params: {
  propertyId: string;
  roomCount: number;
  floors: number;
  roomTypeName: string;
  basePrice: number;
}) {
  const admin = getSupabaseAdmin();
  const count = Math.min(Math.max(Math.round(params.roomCount), 0), 40);
  if (count <= 0) return;

  const floors = Math.min(Math.max(Math.round(params.floors || 1), 1), 10);
  const typeName = params.roomTypeName.trim() || "Standard AC";
  const price = Math.max(0, Number(params.basePrice) || 1500000);

  const { data: createdType, error: typeError } = await admin
    .from("room_types")
    .insert({
      property_id: params.propertyId,
      name: typeName,
      slug: slugifyName(typeName, true),
      base_price: price,
      facilities: ["AC", "Kasur Springbed", "Lemari", "WiFi", "Kamar Mandi Dalam"],
      room_size: "3 x 4 m",
      description: `Tipe kamar ${typeName} siap huni.`,
      is_active: true,
      display_order: 1,
    })
    .select()
    .single();

  if (typeError) throw typeError;

  const roomsToInsert = [];
  const perFloor = Math.ceil(count / floors);
  for (let i = 0; i < count; i++) {
    const floor = Math.floor(i / perFloor) + 1;
    const indexOnFloor = (i % perFloor) + 1;
    const roomNumber = `${floor}${String(indexOnFloor).padStart(2, "0")}`;
    roomsToInsert.push({
      property_id: params.propertyId,
      room_type_id: createdType.id,
      room_number: roomNumber,
      floor,
      room_type: typeName,
      base_price: price,
      facilities: createdType.facilities,
      status: "available",
    });
  }

  const { error: roomError } = await admin.from("rooms").insert(roomsToInsert);
  if (roomError) throw roomError;
}

export async function seedDemoKostData(params: {
  propertyId: string;
  propertyName: string;
  ownerName: string;
  walletId: string;
}) {
  const admin = getSupabaseAdmin();
  const today = new Date();
  const yyyyMm = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const todayStr = today.toISOString().slice(0, 10);
  const nextMonthDate = new Date(today.getFullYear(), today.getMonth() + 1, 5).toISOString().slice(0, 10);

  // 1. Seed 2 Room Categories
  const { data: roomTypes, error: rtErr } = await admin
    .from("room_types")
    .insert([
      {
        property_id: params.propertyId,
        name: "Deluxe AC",
        slug: slugifyName("deluxe-ac"),
        base_price: 1850000,
        facilities: ["AC", "Kamar Mandi Dalam", "Kasur Springbed", "Meja Kerja", "WiFi"],
        room_size: "3.5 x 4 m",
        description: "Kamar nyaman dilengkapi AC, kamar mandi dalam, dan akses WiFi cepat.",
        display_order: 1,
      },
      {
        property_id: params.propertyId,
        name: "Standard AC",
        slug: slugifyName("standard-ac"),
        base_price: 1450000,
        facilities: ["AC", "Kasur", "Lemari", "WiFi"],
        room_size: "3 x 3 m",
        description: "Pilihan hemat dan rapi untuk mahasiswa maupun pekerja.",
        display_order: 2,
      },
    ])
    .select();
  if (rtErr) throw rtErr;

  const deluxe = roomTypes[0];
  const standard = roomTypes[1];

  // 2. Seed 6 Rooms
  const { data: rooms, error: rErr } = await admin
    .from("rooms")
    .insert([
      { property_id: params.propertyId, room_type_id: deluxe.id, room_number: "101", floor: 1, room_type: deluxe.name, base_price: deluxe.base_price, facilities: deluxe.facilities, status: "available" },
      { property_id: params.propertyId, room_type_id: deluxe.id, room_number: "102", floor: 1, room_type: deluxe.name, base_price: deluxe.base_price, facilities: deluxe.facilities, status: "available" },
      { property_id: params.propertyId, room_type_id: standard.id, room_number: "103", floor: 1, room_type: standard.name, base_price: standard.base_price, facilities: standard.facilities, status: "available" },
      { property_id: params.propertyId, room_type_id: standard.id, room_number: "201", floor: 2, room_type: standard.name, base_price: standard.base_price, facilities: standard.facilities, status: "available" },
      { property_id: params.propertyId, room_type_id: deluxe.id, room_number: "202", floor: 2, room_type: deluxe.name, base_price: deluxe.base_price, facilities: deluxe.facilities, status: "maintenance", notes: "Pengecekan AC berkala" },
    ])
    .select();
  if (rErr) throw rErr;

  // 3. Seed 2 Tenants + Active Leases (trigger updates rooms 101 & 103 to occupied)
  const { data: tenants, error: tErr } = await admin
    .from("tenants")
    .insert([
      {
        property_id: params.propertyId,
        full_name: "Nadia Putri (Contoh)",
        phone_number: "+628120000101",
        emergency_contact_name: "Ibu Ratna",
        emergency_contact_phone: "+628120000102",
        emergency_contact_relation: "Orang Tua",
      },
      {
        property_id: params.propertyId,
        full_name: "Raka Pratama (Contoh)",
        phone_number: "+628120000201",
        emergency_contact_name: "Bapak Hendra",
        emergency_contact_phone: "+628120000202",
        emergency_contact_relation: "Wali",
      },
    ])
    .select();
  if (tErr) throw tErr;

  const { data: leases, error: lErr } = await admin
    .from("leases")
    .insert([
      {
        property_id: params.propertyId,
        room_id: rooms[0].id,
        tenant_id: tenants[0].id,
        start_date: todayStr,
        billing_cycle_day: 1,
        rent_amount: deluxe.base_price,
        deposit_amount: 500000,
        status: "active",
      },
      {
        property_id: params.propertyId,
        room_id: rooms[2].id,
        tenant_id: tenants[1].id,
        start_date: todayStr,
        billing_cycle_day: 5,
        rent_amount: standard.base_price,
        deposit_amount: 300000,
        status: "active",
      },
    ])
    .select();
  if (lErr) throw lErr;

  // 4. Seed 2 Invoices (1 paid -> payment posted into Kas Utama, 1 unpaid)
  const suffix = params.propertyId.slice(0, 6).toUpperCase();
  const { data: invoices, error: iErr } = await admin
    .from("invoices")
    .insert([
      {
        property_id: params.propertyId,
        lease_id: leases[0].id,
        invoice_number: `INV-${suffix}-001`,
        billing_period: yyyyMm,
        subtotal_rent: deluxe.base_price,
        additional_fees: 0,
        total_amount: deluxe.base_price,
        due_date: todayStr,
        status: "paid",
        notes: `Sewa contoh ${params.propertyName}`,
      },
      {
        property_id: params.propertyId,
        lease_id: leases[1].id,
        invoice_number: `INV-${suffix}-002`,
        billing_period: yyyyMm,
        subtotal_rent: standard.base_price,
        additional_fees: 0,
        total_amount: standard.base_price,
        due_date: nextMonthDate,
        status: "unpaid",
        notes: "Tagihan sewa contoh bulan berjalan",
      },
    ])
    .select();
  if (iErr) throw iErr;

  await admin.from("payments").insert({
    invoice_id: invoices[0].id,
    wallet_id: params.walletId,
    amount_paid: deluxe.base_price,
    payment_method: "Kas Utama",
    verified_by: params.ownerName,
    notes: "Pembayaran contoh onboarding",
  });

  // 5. Seed 1 Sample Expense + 1 Lead + 1 Complaint
  await admin.from("expenses").insert({
    property_id: params.propertyId,
    title: "Biaya WiFi & Kebersihan Area (Contoh)",
    category: "Internet & WiFi",
    amount: 350000,
    date: todayStr,
    wallet_id: params.walletId,
    payment_method: "Kas Utama",
    recorded_by: params.ownerName,
  });

  await admin.from("leads").insert({
    property_id: params.propertyId,
    name: "Calon Penghuni Contoh",
    phone: "+6281399990001",
    channel: "whatsapp",
    preferred_room_type: "Deluxe AC",
    budget_max: 2000000,
    is_warm: true,
    status: "contacted",
    notes: "Data contoh yang bisa langsung diedit atau dihapus.",
  });

  await admin.from("room_complaints").insert({
    property_id: params.propertyId,
    room_id: rooms[0].id,
    room_number: "101",
    tenant_id: tenants[0].id,
    tenant_name: tenants[0].full_name,
    tenant_phone: tenants[0].phone_number,
    source: "whatsapp_cs_ai",
    raw_chat_message: "Halo kak, keran wastafel agak kendor ya (Contoh).",
    ai_extracted_summary: "Pengecekan keran wastafel Kamar 101",
    category: "plumbing",
    priority: "medium",
    status: "pending",
  });
}

export async function provisionOwnerBusiness(user: User, input: ProvisionOwnerInput) {
  const admin = getSupabaseAdmin();
  const businessName = input.businessName.trim();
  const roomName = input.roomName.trim();
  const address = input.address.trim();

  if (!businessName || !roomName || !address) {
    throw new ApiError(422, "Nama bisnis, nama Kost Room, dan alamat wajib diisi.");
  }

  const displayName =
    (user.user_metadata?.full_name as string)?.trim() ||
    (user.user_metadata?.name as string)?.trim() ||
    user.email ||
    "Owner";
  const email = (user.email || "").trim().toLowerCase();
  if (!email) {
    throw new ApiError(422, "Akun harus memiliki email terverifikasi untuk membuat bisnis.");
  }

  let createdBusinessId: string | null = null;
  try {
    // 1. Buat Business
    const { data: biz, error: bizErr } = await admin
      .from("businesses")
      .insert({
        name: businessName,
        slug: slugifyName(businessName),
        owner_user_id: user.id,
        timezone: input.timezone || "Asia/Jakarta",
      })
      .select()
      .single();
    if (bizErr) throw bizErr;
    createdBusinessId = biz.id;

    // 2. Seed System Roles di Business tersebut
    const { error: seedErr } = await admin.rpc("seed_business_default_roles", {
      target_business_id: biz.id,
    });
    if (seedErr) throw seedErr;

    const { data: ownerRole } = await admin
      .from("business_roles")
      .select("id")
      .eq("business_id", biz.id)
      .eq("slug", "owner")
      .single();

    // 3. Buat Kost Room pertama
    const { data: prop, error: propErr } = await admin
      .from("properties")
      .insert({
        business_id: biz.id,
        name: roomName,
        address,
        city: input.city?.trim() || "Jakarta",
        phone: input.phone?.trim() || null,
        description: input.description?.trim() || null,
        demo_mode: Boolean(input.useDemoData),
        initialized: true,
        public_slug: slugifyName(roomName),
        timezone: input.timezone || "Asia/Jakarta",
      })
      .select()
      .single();
    if (propErr) throw propErr;

    // 4. Masukkan user sebagai Owner di business_members + property_memberships
    const { data: member, error: memErr } = await admin
      .from("business_members")
      .insert({
        business_id: biz.id,
        user_id: user.id,
        email,
        display_name: displayName,
        phone_number: user.phone || input.phone?.trim() || null,
        role: "owner",
        business_role_id: ownerRole?.id || null,
        property_scope: null,
        status: "active",
        must_change_password: false,
        invited_by: user.id,
        joined_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (memErr) throw memErr;

    await admin
      .from("property_memberships")
      .upsert({ user_id: user.id, property_id: prop.id }, { onConflict: "user_id,property_id" });

    // Sinkronkan legacy user_profiles jika masih kosong
    await admin
      .from("user_profiles")
      .update({
        role: "owner",
        property_id: prop.id,
        full_name: displayName,
        email,
      })
      .eq("id", user.id)
      .is("property_id", null);

    // 5. Buat Wallet default (Kas Utama)
    const { data: wallet, error: wErr } = await admin
      .from("finance_wallets")
      .insert({
        property_id: prop.id,
        name: "Kas Utama",
        type: "cash",
        wallet_kind: "asset",
        category_name: "Operasional",
        initial_balance: 0,
        is_default: true,
      })
      .select()
      .single();
    if (wErr) throw wErr;

    // 6. Isi kamar awal atau Data Contoh
    if (input.useDemoData) {
      await seedDemoKostData({
        propertyId: prop.id,
        propertyName: prop.name,
        ownerName: displayName,
        walletId: wallet.id,
      });
    } else if (input.initialRooms && input.initialRooms.roomCount > 0) {
      await seedStarterRoomSetup({
        propertyId: prop.id,
        roomCount: input.initialRooms.roomCount,
        floors: input.initialRooms.floors,
        roomTypeName: input.initialRooms.roomTypeName,
        basePrice: input.initialRooms.basePrice,
      });
    }

    await logAccountAuditEvent({
      businessId: biz.id,
      propertyId: prop.id,
      actorUserId: user.id,
      targetMemberId: member.id,
      eventType: "business_created",
      metadata: { businessName: biz.name, roomName: prop.name, demoMode: Boolean(input.useDemoData) },
    });

    return { business: biz, property: prop, member };
  } catch (err) {
    if (createdBusinessId) {
      await admin.from("businesses").delete().eq("id", createdBusinessId);
    }
    throw err;
  }
}

export async function provisionKostRoomForBusiness(params: {
  businessId: string;
  actorUserId: string;
  name: string;
  address: string;
  city?: string;
  phone?: string;
  description?: string;
  initialRooms?: {
    roomCount: number;
    floors: number;
    roomTypeName: string;
    basePrice: number;
  };
}) {
  const admin = getSupabaseAdmin();
  const name = params.name.trim();
  const address = params.address.trim();
  if (!name || !address) {
    throw new ApiError(422, "Nama dan alamat Kost Room wajib diisi.");
  }

  const { data: prop, error: propErr } = await admin
    .from("properties")
    .insert({
      business_id: params.businessId,
      name,
      address,
      city: params.city?.trim() || "Jakarta",
      phone: params.phone?.trim() || null,
      description: params.description?.trim() || null,
      demo_mode: false,
      initialized: true,
      public_slug: slugifyName(name),
    })
    .select()
    .single();
  if (propErr) throw propErr;

  await admin
    .from("property_memberships")
    .upsert({ user_id: params.actorUserId, property_id: prop.id }, { onConflict: "user_id,property_id" });

  await admin.from("finance_wallets").insert({
    property_id: prop.id,
    name: "Kas Utama",
    type: "cash",
    wallet_kind: "asset",
    category_name: "Operasional",
    initial_balance: 0,
    is_default: true,
  });

  if (params.initialRooms && params.initialRooms.roomCount > 0) {
    await seedStarterRoomSetup({
      propertyId: prop.id,
      roomCount: params.initialRooms.roomCount,
      floors: params.initialRooms.floors,
      roomTypeName: params.initialRooms.roomTypeName,
      basePrice: params.initialRooms.basePrice,
    });
  }

  await logAccountAuditEvent({
    businessId: params.businessId,
    propertyId: prop.id,
    actorUserId: params.actorUserId,
    eventType: "kost_room_created",
    metadata: { roomName: prop.name },
  });

  return prop;
}
