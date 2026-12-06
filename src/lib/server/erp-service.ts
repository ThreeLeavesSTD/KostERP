import { getSupabaseAdmin } from "./supabase-admin";
import { ApiError, isValidUuid, normalizeIndoPhone, slugifyName } from "./http";

function assertFound<T>(data: T | null, label = "Data"): T {
  if (!data) throw new ApiError(404, `${label} tidak ditemukan di Kost Room ini.`, "NOT_FOUND");
  return data;
}

export const CloudErpService = {
  // =================== PROPERTIES (KOST ROOMS) ===================
  async updateProperty(
    businessId: string,
    propertyId: string,
    payload: Partial<{
      name: string;
      address: string;
      city: string;
      phone: string;
      description: string;
      cover_image: string;
      public_showcase_enabled: boolean;
      public_slug: string;
      timezone: string;
    }>
  ) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("properties")
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq("id", propertyId)
      .eq("business_id", businessId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return assertFound(data, "Kost Room");
  },

  async deleteProperty(businessId: string, propertyId: string) {
    const admin = getSupabaseAdmin();
    const { data: siblings } = await admin
      .from("properties")
      .select("id")
      .eq("business_id", businessId);
    if ((siblings || []).length <= 1) {
      throw new ApiError(409, "Sisakan minimal satu Kost Room aktif di dalam bisnis ini.", "LAST_ROOM");
    }
    const { error } = await admin
      .from("properties")
      .delete()
      .eq("id", propertyId)
      .eq("business_id", businessId);
    if (error) throw error;
    return { success: true };
  },

  async clearDemoData(businessId: string, propertyId: string) {
    const admin = getSupabaseAdmin();
    const { data: prop } = await admin
      .from("properties")
      .select("id")
      .eq("id", propertyId)
      .eq("business_id", businessId)
      .maybeSingle();
    if (!prop) throw new ApiError(404, "Kost Room tidak ditemukan.");

    // Delete transactional & operational rows cleanly in FK-safe order
    await Promise.all([
      admin.from("room_complaints").delete().eq("property_id", propertyId),
      admin.from("survey_schedules").delete().eq("property_id", propertyId),
      admin.from("leads").delete().eq("property_id", propertyId),
      admin.from("electricity_transactions").delete().eq("property_id", propertyId),
      admin.from("cash_transactions").delete().eq("property_id", propertyId),
      admin.from("expenses").delete().eq("property_id", propertyId),
      admin.from("finance_budgets").delete().eq("property_id", propertyId),
      admin.from("room_investments").delete().eq("property_id", propertyId),
    ]);
    await admin.from("invoices").delete().eq("property_id", propertyId);
    await admin.from("leases").delete().eq("property_id", propertyId);
    await admin.from("tenants").delete().eq("property_id", propertyId);
    await admin.from("rooms").delete().eq("property_id", propertyId);
    await admin.from("room_types").delete().eq("property_id", propertyId);

    const { data: updated, error } = await admin
      .from("properties")
      .update({ demo_mode: false, updated_at: new Date().toISOString() })
      .eq("id", propertyId)
      .eq("business_id", businessId)
      .select()
      .single();
    if (error) throw error;
    return updated;
  },

  // =================== ROOMS ===================
  async getRooms(propertyId: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("rooms")
      .select(`
        *,
        room_types (id, name, base_price, facilities, room_size, description),
        leases (
          id, tenant_id, start_date, end_date, status,
          tenants (
            id, full_name, phone_number, id_card_number, id_card_url,
            emergency_contact_name, emergency_contact_phone, emergency_contact_relation
          )
        )
      `)
      .eq("property_id", propertyId)
      .order("room_number", { ascending: true });
    if (error) throw error;

    return (data || []).map((room: any) => {
      const activeLease = (room.leases || []).find((l: any) => l.status === "active");
      const tenant = activeLease?.tenants;
      const rt = room.room_types;
      return {
        id: room.id,
        property_id: room.property_id,
        room_number: room.room_number,
        floor: room.floor,
        room_type: rt?.name || room.room_type || "Standard",
        room_type_id: room.room_type_id || null,
        base_price: rt?.base_price !== undefined ? Number(rt.base_price) : Number(room.base_price),
        facilities: rt?.facilities?.length ? rt.facilities : (room.facilities || []),
        status: room.status,
        notes: room.notes,
        description: rt?.description || room.description || null,
        photos: room.photos || [],
        created_at: room.created_at,
        tenant_id: tenant?.id,
        current_tenant: tenant
          ? {
              id: tenant.id,
              full_name: tenant.full_name,
              phone_number: tenant.phone_number,
              id_card_number: tenant.id_card_number,
              id_card_url: tenant.id_card_url,
              emergency_contact_name: tenant.emergency_contact_name,
              emergency_contact_phone: tenant.emergency_contact_phone,
              emergency_contact_relation: tenant.emergency_contact_relation,
              lease_id: activeLease.id,
              start_date: activeLease.start_date,
              end_date: activeLease.end_date,
            }
          : undefined,
      };
    });
  },

  async createRoom(propertyId: string, payload: any) {
    const admin = getSupabaseAdmin();
    const roomNumber = String(payload.room_number || "").trim();
    if (!roomNumber) throw new ApiError(422, "Nomor kamar wajib diisi.");

    if (isValidUuid(payload.room_type_id)) {
      const { data: rt } = await admin
        .from("room_types")
        .select("id")
        .eq("id", payload.room_type_id)
        .eq("property_id", propertyId)
        .maybeSingle();
      if (!rt) throw new ApiError(422, "Kategori kamar tidak ditemukan di Kost Room ini.");
    }

    const { data, error } = await admin
      .from("rooms")
      .insert({
        property_id: propertyId,
        room_number: roomNumber,
        floor: Number(payload.floor) || 1,
        room_type: payload.room_type || "Standard",
        room_type_id: isValidUuid(payload.room_type_id) ? payload.room_type_id : null,
        base_price: Number(payload.base_price) || 0,
        facilities: Array.isArray(payload.facilities) ? payload.facilities : [],
        status: payload.status || "available",
        notes: payload.notes || null,
        description: payload.description || null,
        photos: Array.isArray(payload.photos) ? payload.photos : [],
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async updateRoom(propertyId: string, id: string, payload: any) {
    const admin = getSupabaseAdmin();
    const updateData: Record<string, any> = { updated_at: new Date().toISOString() };
    if (payload.room_number !== undefined) updateData.room_number = String(payload.room_number).trim();
    if (payload.floor !== undefined) updateData.floor = Number(payload.floor);
    if (payload.room_type !== undefined) updateData.room_type = payload.room_type;
    if (payload.room_type_id !== undefined) {
      if (isValidUuid(payload.room_type_id)) {
        const { data: rt } = await admin
          .from("room_types")
          .select("id")
          .eq("id", payload.room_type_id)
          .eq("property_id", propertyId)
          .maybeSingle();
        if (!rt) throw new ApiError(422, "Kategori kamar tidak ditemukan di Kost Room ini.");
        updateData.room_type_id = payload.room_type_id;
      } else {
        updateData.room_type_id = null;
      }
    }
    if (payload.base_price !== undefined) updateData.base_price = Number(payload.base_price);
    if (payload.facilities !== undefined) updateData.facilities = payload.facilities;
    if (payload.status !== undefined) updateData.status = payload.status;
    if (payload.notes !== undefined) updateData.notes = payload.notes;
    if (payload.description !== undefined) updateData.description = payload.description;
    if (payload.photos !== undefined) updateData.photos = payload.photos;

    const { data, error } = await admin
      .from("rooms")
      .update(updateData)
      .eq("id", id)
      .eq("property_id", propertyId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return assertFound(data, "Kamar");
  },

  async deleteRoom(propertyId: string, id: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("rooms")
      .delete()
      .eq("id", id)
      .eq("property_id", propertyId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    assertFound(data, "Kamar");
    return { success: true };
  },

  // =================== ROOM TYPES ===================
  async getRoomTypes(propertyId: string) {
    const admin = getSupabaseAdmin();
    const [{ data, error }, { data: roomsData }] = await Promise.all([
      admin
        .from("room_types")
        .select("*")
        .eq("property_id", propertyId)
        .order("display_order", { ascending: true }),
      admin
        .from("rooms")
        .select("id, room_type, room_type_id, status")
        .eq("property_id", propertyId),
    ]);
    if (error) throw error;

    const allRooms = roomsData || [];
    return (data || []).map((rt: any) => {
      const linked = allRooms.filter(
        (r: any) => (r.room_type_id && r.room_type_id === rt.id) || r.room_type === rt.name
      );
      return {
        ...rt,
        base_price: Number(rt.base_price),
        facilities: rt.facilities || [],
        photos: rt.photos || [],
        total_rooms: linked.length,
        available_rooms: linked.filter((r: any) => r.status === "available").length,
      };
    });
  },

  async createRoomType(propertyId: string, payload: any) {
    const admin = getSupabaseAdmin();
    const name = String(payload.name || "").trim();
    if (!name) throw new ApiError(422, "Nama kategori kamar wajib diisi.");
    const { data, error } = await admin
      .from("room_types")
      .insert({
        property_id: propertyId,
        name,
        slug: payload.slug || slugifyName(name, false),
        base_price: Number(payload.base_price) || 0,
        facilities: Array.isArray(payload.facilities) ? payload.facilities : [],
        room_size: payload.room_size || null,
        description: payload.description || null,
        photos: Array.isArray(payload.photos) ? payload.photos : [],
        is_active: payload.is_active ?? true,
        display_order: Number(payload.display_order) || 0,
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async updateRoomType(propertyId: string, id: string, payload: any) {
    const admin = getSupabaseAdmin();
    const updateData: Record<string, any> = { updated_at: new Date().toISOString() };
    if (payload.name !== undefined) updateData.name = String(payload.name).trim();
    if (payload.slug !== undefined) updateData.slug = payload.slug;
    if (payload.base_price !== undefined) updateData.base_price = Number(payload.base_price);
    if (payload.facilities !== undefined) updateData.facilities = payload.facilities;
    if (payload.room_size !== undefined) updateData.room_size = payload.room_size;
    if (payload.description !== undefined) updateData.description = payload.description;
    if (payload.photos !== undefined) updateData.photos = payload.photos;
    if (payload.is_active !== undefined) updateData.is_active = payload.is_active;
    if (payload.display_order !== undefined) updateData.display_order = Number(payload.display_order);

    const { data, error } = await admin
      .from("room_types")
      .update(updateData)
      .eq("id", id)
      .eq("property_id", propertyId)
      .select()
      .maybeSingle();
    if (error) throw error;
    const updated = assertFound(data, "Kategori kamar");

    if (updateData.name) {
      await admin
        .from("rooms")
        .update({ room_type: updateData.name })
        .eq("room_type_id", id)
        .eq("property_id", propertyId);
    }
    return updated;
  },

  async deleteRoomType(propertyId: string, id: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("room_types")
      .delete()
      .eq("id", id)
      .eq("property_id", propertyId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    assertFound(data, "Kategori kamar");
    return { success: true };
  },

  // =================== TENANTS ===================
  async getTenants(propertyId: string, sanitizePrivacy = false) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("tenants")
      .select(`
        *,
        leases (
          id, room_id, start_date, end_date, billing_cycle_day, rent_amount, deposit_amount, status,
          rooms (room_number)
        )
      `)
      .eq("property_id", propertyId)
      .order("full_name", { ascending: true });
    if (error) throw error;

    return (data || []).map((t: any) => {
      const activeLease = (t.leases || []).find((l: any) => l.status === "active");
      if (sanitizePrivacy) {
        return {
          id: t.id,
          property_id: t.property_id,
          full_name: t.full_name,
          phone_number: t.phone_number,
          room_number: activeLease?.rooms?.room_number || "-",
          status: activeLease?.status || "active",
          created_at: t.created_at,
        };
      }
      return {
        id: t.id,
        property_id: t.property_id,
        full_name: t.full_name,
        phone_number: t.phone_number,
        id_card_number: t.id_card_number,
        id_card_url: t.id_card_url,
        emergency_contact_name: t.emergency_contact_name,
        emergency_contact_phone: t.emergency_contact_phone,
        emergency_contact_relation: t.emergency_contact_relation,
        created_at: t.created_at,
        active_lease: activeLease
          ? {
              id: activeLease.id,
              property_id: t.property_id,
              room_id: activeLease.room_id,
              room_number: activeLease.rooms?.room_number,
              tenant_id: t.id,
              start_date: activeLease.start_date,
              end_date: activeLease.end_date,
              billing_cycle_day: activeLease.billing_cycle_day,
              rent_amount: Number(activeLease.rent_amount),
              deposit_amount: Number(activeLease.deposit_amount),
              status: activeLease.status,
            }
          : undefined,
      };
    });
  },

  async createTenant(propertyId: string, payload: any) {
    const admin = getSupabaseAdmin();
    if (!String(payload.full_name || "").trim() || !String(payload.phone_number || "").trim()) {
      throw new ApiError(422, "Nama lengkap dan nomor WhatsApp penghuni wajib diisi.");
    }
    const { data, error } = await admin
      .from("tenants")
      .insert({
        property_id: propertyId,
        full_name: String(payload.full_name).trim(),
        phone_number: String(payload.phone_number).trim(),
        id_card_number: payload.id_card_number || null,
        id_card_url: payload.id_card_url || null,
        emergency_contact_name: payload.emergency_contact_name || null,
        emergency_contact_phone: payload.emergency_contact_phone || null,
        emergency_contact_relation: payload.emergency_contact_relation || null,
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async updateTenant(propertyId: string, id: string, payload: any) {
    const admin = getSupabaseAdmin();
    const { property_id: _ignored, id: _ignoredId, ...fields } = payload;
    const { data, error } = await admin
      .from("tenants")
      .update({ ...fields, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("property_id", propertyId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return assertFound(data, "Penghuni");
  },

  async deleteTenant(propertyId: string, id: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("tenants")
      .delete()
      .eq("id", id)
      .eq("property_id", propertyId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    assertFound(data, "Penghuni");
    return { success: true };
  },

  // =================== LEASES ===================
  async getLeases(propertyId: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("leases")
      .select(`*, rooms (room_number), tenants (full_name, phone_number)`)
      .eq("property_id", propertyId)
      .order("created_at", { ascending: false });
    if (error) throw error;

    return (data || []).map((l: any) => ({
      id: l.id,
      property_id: l.property_id,
      room_id: l.room_id,
      tenant_id: l.tenant_id,
      start_date: l.start_date,
      end_date: l.end_date,
      billing_cycle_day: l.billing_cycle_day,
      rent_amount: Number(l.rent_amount),
      deposit_amount: Number(l.deposit_amount),
      status: l.status,
      created_at: l.created_at,
      room_number: l.rooms?.room_number,
      tenant_name: l.tenants?.full_name,
      tenant_phone: l.tenants?.phone_number,
    }));
  },

  async createLease(propertyId: string, payload: any) {
    const admin = getSupabaseAdmin();
    if (!isValidUuid(payload.room_id) || !isValidUuid(payload.tenant_id)) {
      throw new ApiError(422, "Kamar dan penghuni wajib dipilih.");
    }
    const [{ data: room }, { data: tenant }] = await Promise.all([
      admin.from("rooms").select("id").eq("id", payload.room_id).eq("property_id", propertyId).maybeSingle(),
      admin.from("tenants").select("id").eq("id", payload.tenant_id).eq("property_id", propertyId).maybeSingle(),
    ]);
    if (!room || !tenant) {
      throw new ApiError(422, "Kamar atau penghuni bukan milik Kost Room ini.");
    }

    const { data, error } = await admin
      .from("leases")
      .insert({
        property_id: propertyId,
        room_id: payload.room_id,
        tenant_id: payload.tenant_id,
        start_date: payload.start_date,
        end_date: payload.end_date || null,
        billing_cycle_day: Number(payload.billing_cycle_day) || 1,
        rent_amount: Number(payload.rent_amount),
        deposit_amount: Number(payload.deposit_amount) || 0,
        status: payload.status || "active",
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async updateLease(propertyId: string, id: string, payload: any) {
    const admin = getSupabaseAdmin();
    const { property_id: _p, id: _id, ...fields } = payload;
    const { data, error } = await admin
      .from("leases")
      .update({ ...fields, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("property_id", propertyId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return assertFound(data, "Kontrak sewa");
  },

  async deleteLease(propertyId: string, id: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("leases")
      .delete()
      .eq("id", id)
      .eq("property_id", propertyId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    assertFound(data, "Kontrak sewa");
    return { success: true };
  },

  // =================== INVOICES & PAYMENTS ===================
  async getInvoices(propertyId: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("invoices")
      .select(`
        *,
        leases (room_id, rooms (room_number), tenants (full_name, phone_number)),
        payments (*)
      `)
      .eq("property_id", propertyId)
      .order("created_at", { ascending: false });
    if (error) throw error;

    return (data || []).map((inv: any) => ({
      id: inv.id,
      property_id: inv.property_id,
      lease_id: inv.lease_id,
      room_id: inv.leases?.room_id,
      invoice_number: inv.invoice_number,
      billing_period: inv.billing_period,
      subtotal_rent: Number(inv.subtotal_rent),
      additional_fees: Number(inv.additional_fees || 0),
      notes: inv.notes,
      total_amount: Number(inv.total_amount),
      due_date: inv.due_date,
      status: inv.status,
      created_at: inv.created_at,
      room_number: inv.leases?.rooms?.room_number,
      tenant_name: inv.leases?.tenants?.full_name,
      tenant_phone: inv.leases?.tenants?.phone_number,
      payments: (inv.payments || []).map((p: any) => ({
        id: p.id,
        invoice_id: p.invoice_id,
        amount_paid: Number(p.amount_paid),
        payment_method: p.payment_method,
        wallet_id: p.wallet_id || null,
        proof_url: p.proof_url,
        verified_by: p.verified_by,
        paid_at: p.paid_at,
        notes: p.notes,
        created_at: p.created_at,
      })),
    }));
  },

  async createInvoice(propertyId: string, payload: any) {
    const admin = getSupabaseAdmin();
    if (!isValidUuid(payload.lease_id)) {
      throw new ApiError(422, "Kontrak sewa wajib dipilih.");
    }
    const { data: lease } = await admin
      .from("leases")
      .select("id")
      .eq("id", payload.lease_id)
      .eq("property_id", propertyId)
      .maybeSingle();
    if (!lease) throw new ApiError(422, "Kontrak sewa bukan milik Kost Room ini.");

    const subtotal = Number(payload.subtotal_rent);
    const fees = Number(payload.additional_fees || 0);
    const { data, error } = await admin
      .from("invoices")
      .insert({
        property_id: propertyId,
        lease_id: payload.lease_id,
        invoice_number: payload.invoice_number || `INV-${propertyId.slice(0, 4).toUpperCase()}-${Date.now().toString().slice(-6)}`,
        billing_period: payload.billing_period,
        subtotal_rent: subtotal,
        additional_fees: fees,
        notes: payload.notes || null,
        total_amount: Number(payload.total_amount || subtotal + fees),
        due_date: payload.due_date,
        status: payload.status || "unpaid",
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async updateInvoice(propertyId: string, id: string, payload: any) {
    const admin = getSupabaseAdmin();
    const { property_id: _p, id: _id, ...fields } = payload;
    const { data, error } = await admin
      .from("invoices")
      .update({ ...fields, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("property_id", propertyId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return assertFound(data, "Invoice");
  },

  async deleteInvoice(propertyId: string, id: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("invoices")
      .delete()
      .eq("id", id)
      .eq("property_id", propertyId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    assertFound(data, "Invoice");
    return { success: true };
  },

  async recordPayment(propertyId: string, actorName: string, payload: any) {
    const admin = getSupabaseAdmin();
    const amountPaid = Number(payload.amount_paid);
    if (!Number.isFinite(amountPaid) || amountPaid <= 0 || !isValidUuid(payload.invoice_id) || !isValidUuid(payload.wallet_id)) {
      throw new ApiError(422, "Pilih invoice, wallet kas, dan nominal pembayaran yang valid.");
    }

    const [{ data: invoice }, { data: wallet }] = await Promise.all([
      admin
        .from("invoices")
        .select("id, property_id, total_amount, due_date, payments(amount_paid)")
        .eq("id", payload.invoice_id)
        .eq("property_id", propertyId)
        .maybeSingle(),
      admin
        .from("finance_wallets")
        .select("id, property_id, name, wallet_kind")
        .eq("id", payload.wallet_id)
        .eq("property_id", propertyId)
        .maybeSingle(),
    ]);

    if (!invoice) throw new ApiError(404, "Invoice tidak ditemukan di Kost Room ini.");
    if (!wallet || wallet.wallet_kind === "liability") {
      throw new ApiError(422, "Pilih rekening kas aset milik Kost Room ini.");
    }

    const alreadyPaid = (invoice.payments || []).reduce(
      (sum: number, row: any) => sum + Number(row.amount_paid || 0),
      0
    );
    const outstanding = Number(invoice.total_amount) - alreadyPaid;
    if (amountPaid > outstanding) {
      throw new ApiError(422, "Nominal pembayaran melebihi sisa tagihan.");
    }

    const { data: payment, error } = await admin
      .from("payments")
      .insert({
        invoice_id: invoice.id,
        amount_paid: amountPaid,
        wallet_id: wallet.id,
        payment_method: wallet.name,
        proof_url: payload.proof_url || null,
        verified_by: payload.verified_by || actorName || "Admin",
        notes: payload.notes || null,
      })
      .select()
      .single();
    if (error) throw error;

    const nextTotalPaid = alreadyPaid + amountPaid;
    const today = new Date().toISOString().slice(0, 10);
    const nextStatus =
      nextTotalPaid >= Number(invoice.total_amount)
        ? "paid"
        : invoice.due_date < today
        ? "overdue"
        : "unpaid";

    await admin
      .from("invoices")
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq("id", invoice.id)
      .eq("property_id", propertyId);

    return { ...payment, amount_paid: Number(payment.amount_paid) };
  },

  // =================== ELECTRICITY ===================
  async getElectricity(propertyId: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("electricity_transactions")
      .select(`*, rooms (room_number), tenants (full_name, phone_number)`)
      .eq("property_id", propertyId)
      .order("created_at", { ascending: false });
    if (error) throw error;

    return (data || []).map((el: any) => ({
      id: el.id,
      property_id: el.property_id,
      lease_id: el.lease_id,
      room_id: el.room_id,
      tenant_id: el.tenant_id,
      token_code: el.token_code,
      nominal_amount: Number(el.nominal_amount),
      kwh_units: el.kwh_units ? Number(el.kwh_units) : undefined,
      cost_price: Number(el.cost_price),
      selling_price: Number(el.selling_price),
      profit_margin: Number(el.profit_margin || Number(el.selling_price) - Number(el.cost_price)),
      payment_status: el.payment_status,
      invoice_id: el.invoice_id,
      sent_at: el.sent_at,
      created_at: el.created_at,
      room_number: el.rooms?.room_number,
      tenant_name: el.tenants?.full_name,
      tenant_phone: el.tenants?.phone_number,
    }));
  },

  async createElectricity(propertyId: string, payload: any) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("electricity_transactions")
      .insert({
        property_id: propertyId,
        lease_id: isValidUuid(payload.lease_id) ? payload.lease_id : null,
        room_id: payload.room_id,
        tenant_id: payload.tenant_id,
        token_code: payload.token_code,
        nominal_amount: Number(payload.nominal_amount),
        kwh_units: payload.kwh_units ? Number(payload.kwh_units) : null,
        cost_price: Number(payload.cost_price),
        selling_price: Number(payload.selling_price),
        payment_status: payload.payment_status || "paid_cash",
        invoice_id: isValidUuid(payload.invoice_id) ? payload.invoice_id : null,
        sent_at: payload.sent_at || null,
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async updateElectricity(propertyId: string, id: string, payload: any) {
    const admin = getSupabaseAdmin();
    const { property_id: _p, id: _id, ...fields } = payload;
    const { data, error } = await admin
      .from("electricity_transactions")
      .update(fields)
      .eq("id", id)
      .eq("property_id", propertyId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return assertFound(data, "Transaksi listrik");
  },

  // =================== COMPLAINTS ===================
  async getComplaints(propertyId: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("room_complaints")
      .select("*")
      .eq("property_id", propertyId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
  },

  async createComplaint(propertyId: string, payload: any) {
    const admin = getSupabaseAdmin();
    const { property_id: _p, ...rest } = payload;
    const { data, error } = await admin
      .from("room_complaints")
      .insert({ ...rest, property_id: propertyId })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async updateComplaint(propertyId: string, id: string, payload: any) {
    const admin = getSupabaseAdmin();
    const { property_id: _p, id: _id, ...fields } = payload;
    const { data, error } = await admin
      .from("room_complaints")
      .update({ ...fields, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("property_id", propertyId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return assertFound(data, "Tiket komplain");
  },

  async deleteComplaint(propertyId: string, id: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("room_complaints")
      .delete()
      .eq("id", id)
      .eq("property_id", propertyId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    assertFound(data, "Tiket komplain");
    return { success: true };
  },

  // =================== PAYMENT METHODS ===================
  async getPaymentMethods(propertyId: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("payment_methods_config")
      .select("*")
      .eq("property_id", propertyId)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return data || [];
  },

  async createPaymentMethod(propertyId: string, payload: any) {
    const admin = getSupabaseAdmin();
    const { property_id: _p, id: _id, ...rest } = payload;
    const { data, error } = await admin
      .from("payment_methods_config")
      .insert({ ...rest, property_id: propertyId })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async updatePaymentMethod(propertyId: string, id: string, payload: any) {
    const admin = getSupabaseAdmin();
    const { property_id: _p, id: _id, ...fields } = payload;
    const { data, error } = await admin
      .from("payment_methods_config")
      .update(fields)
      .eq("id", id)
      .eq("property_id", propertyId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return assertFound(data, "Metode pembayaran");
  },

  async deletePaymentMethod(propertyId: string, id: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("payment_methods_config")
      .delete()
      .eq("id", id)
      .eq("property_id", propertyId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    assertFound(data, "Metode pembayaran");
    return { success: true };
  },

  // =================== FINANCE ===================
  async getWallets(propertyId: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("finance_wallets")
      .select("*")
      .eq("property_id", propertyId)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return (data || []).map((w: any) => ({ ...w, initial_balance: Number(w.initial_balance) }));
  },

  async createWallet(propertyId: string, payload: any) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("finance_wallets")
      .insert({
        property_id: propertyId,
        name: String(payload.name || "").trim(),
        type: payload.type || "cash",
        wallet_kind: payload.wallet_kind || "asset",
        category_name: payload.category_name || null,
        account_number: payload.account_number || null,
        account_holder: payload.account_holder || null,
        initial_balance: Number(payload.initial_balance || 0),
        color: payload.color || null,
        icon: payload.icon || null,
        is_default: Boolean(payload.is_default),
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async updateWallet(propertyId: string, id: string, payload: any) {
    const admin = getSupabaseAdmin();
    const { property_id: _p, id: _id, ...fields } = payload;
    const { data, error } = await admin
      .from("finance_wallets")
      .update(fields)
      .eq("id", id)
      .eq("property_id", propertyId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return assertFound(data, "Wallet");
  },

  async deleteWallet(propertyId: string, id: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("finance_wallets")
      .delete()
      .eq("id", id)
      .eq("property_id", propertyId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    assertFound(data, "Wallet");
    return { success: true };
  },

  async getFinanceCategories(businessId: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("finance_categories")
      .select("*")
      .or(`business_id.is.null,business_id.eq.${businessId}`)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return data || [];
  },

  async createFinanceCategory(businessId: string, payload: any) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("finance_categories")
      .insert({
        business_id: businessId,
        name: String(payload.name || "").trim(),
        type: payload.type || "expense",
        category_kind: payload.category_kind || payload.type || "expense",
        icon: payload.icon || null,
        is_default: false,
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async updateFinanceCategory(businessId: string, id: string, payload: any) {
    const admin = getSupabaseAdmin();
    const { business_id: _b, id: _id, ...fields } = payload;
    const { data, error } = await admin
      .from("finance_categories")
      .update(fields)
      .eq("id", id)
      .eq("business_id", businessId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return assertFound(data, "Kategori keuangan");
  },

  async deleteFinanceCategory(businessId: string, id: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("finance_categories")
      .delete()
      .eq("id", id)
      .eq("business_id", businessId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    assertFound(data, "Kategori keuangan");
    return { success: true };
  },

  async getCashTransactions(propertyId: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("cash_transactions")
      .select("*")
      .eq("property_id", propertyId)
      .order("date", { ascending: false });
    if (error) throw error;
    return (data || []).map((t: any) => ({ ...t, amount: Number(t.amount) }));
  },

  async createCashTransaction(propertyId: string, actorName: string, payload: any) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("cash_transactions")
      .insert({
        property_id: propertyId,
        room_id: isValidUuid(payload.room_id) ? payload.room_id : null,
        type: payload.type,
        category: payload.category,
        category_name: payload.category_name || payload.category,
        category_id: isValidUuid(payload.category_id) ? payload.category_id : null,
        wallet_id: isValidUuid(payload.wallet_id) ? payload.wallet_id : null,
        wallet_name: payload.wallet_name || null,
        title: String(payload.title || "").trim(),
        amount: Number(payload.amount),
        date: payload.date || new Date().toISOString().slice(0, 10),
        payment_method: payload.payment_method || "Kas Tunai",
        receipt_url: payload.receipt_url || null,
        notes: payload.notes || null,
        recorded_by: payload.recorded_by || actorName || "Admin",
      })
      .select()
      .single();
    if (error) throw error;
    return { ...data, amount: Number(data.amount) };
  },

  async updateCashTransaction(propertyId: string, id: string, payload: any) {
    const admin = getSupabaseAdmin();
    const { property_id: _p, id: _id, ...fields } = payload;
    const { data, error } = await admin
      .from("cash_transactions")
      .update(fields)
      .eq("id", id)
      .eq("property_id", propertyId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return assertFound(data, "Transaksi kas");
  },

  async deleteCashTransaction(propertyId: string, id: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("cash_transactions")
      .delete()
      .eq("id", id)
      .eq("property_id", propertyId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    assertFound(data, "Transaksi kas");
    return { success: true };
  },

  // =================== LEADS & SURVEYS ===================
  async getLeads(propertyId: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("leads")
      .select(`
        *,
        user_profiles!leads_assigned_staff_id_fkey(full_name),
        survey_schedules(id, scheduled_at, status, room_id, rooms(room_number))
      `)
      .eq("property_id", propertyId)
      .order("created_at", { ascending: false });
    if (error) throw error;

    return (data || []).map((lead: any) => ({
      ...lead,
      budget_min: lead.budget_min !== null && lead.budget_min !== undefined ? Number(lead.budget_min) : undefined,
      budget_max: lead.budget_max !== null && lead.budget_max !== undefined ? Number(lead.budget_max) : undefined,
      is_warm: Boolean(lead.is_warm),
      assigned_staff_name: lead.user_profiles?.full_name || "",
      surveys: (lead.survey_schedules || []).map((s: any) => ({
        id: s.id,
        property_id: lead.property_id,
        lead_id: lead.id,
        scheduled_at: s.scheduled_at,
        status: s.status,
        room_id: s.room_id || undefined,
        room_number: s.rooms?.room_number || undefined,
      })),
    }));
  },

  async createLead(propertyId: string, payload: any) {
    const admin = getSupabaseAdmin();
    const normalizedPhone = normalizeIndoPhone(payload.phone);
    if (!String(payload.name || "").trim() || !normalizedPhone) {
      throw new ApiError(422, "Nama dan nomor WhatsApp calon penghuni wajib diisi.");
    }

    const { data, error } = await admin
      .from("leads")
      .upsert(
        {
          property_id: propertyId,
          name: String(payload.name).trim(),
          phone: normalizedPhone,
          channel: payload.channel || "whatsapp",
          landing_page_campaign: payload.landing_page_campaign || null,
          preferred_room_type: payload.preferred_room_type || null,
          budget_min: payload.budget_min ? Number(payload.budget_min) : null,
          budget_max: payload.budget_max ? Number(payload.budget_max) : null,
          preferred_move_in_date: payload.preferred_move_in_date || null,
          is_warm: Boolean(payload.is_warm),
          status: payload.status || "new",
          assigned_staff_id: isValidUuid(payload.assigned_staff_id) ? payload.assigned_staff_id : null,
          follow_up_at: payload.follow_up_at || null,
          notes: payload.notes || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "property_id,phone" }
      )
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async updateLead(propertyId: string, id: string, payload: any) {
    const admin = getSupabaseAdmin();
    const updateObj: Record<string, any> = { updated_at: new Date().toISOString() };
    if (payload.name !== undefined) updateObj.name = String(payload.name).trim();
    if (payload.phone !== undefined) updateObj.phone = normalizeIndoPhone(payload.phone);
    if (payload.channel !== undefined) updateObj.channel = payload.channel;
    if (payload.landing_page_campaign !== undefined) updateObj.landing_page_campaign = payload.landing_page_campaign;
    if (payload.preferred_room_type !== undefined) updateObj.preferred_room_type = payload.preferred_room_type;
    if (payload.budget_min !== undefined) updateObj.budget_min = payload.budget_min ? Number(payload.budget_min) : null;
    if (payload.budget_max !== undefined) updateObj.budget_max = payload.budget_max ? Number(payload.budget_max) : null;
    if (payload.preferred_move_in_date !== undefined) updateObj.preferred_move_in_date = payload.preferred_move_in_date;
    if (payload.is_warm !== undefined) updateObj.is_warm = Boolean(payload.is_warm);
    if (payload.status !== undefined) updateObj.status = payload.status;
    if (payload.assigned_staff_id !== undefined) updateObj.assigned_staff_id = isValidUuid(payload.assigned_staff_id) ? payload.assigned_staff_id : null;
    if (payload.follow_up_at !== undefined) updateObj.follow_up_at = payload.follow_up_at;
    if (payload.notes !== undefined) updateObj.notes = payload.notes;

    const { data, error } = await admin
      .from("leads")
      .update(updateObj)
      .eq("id", id)
      .eq("property_id", propertyId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return assertFound(data, "Lead");
  },

  async deleteLead(propertyId: string, id: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("leads")
      .delete()
      .eq("id", id)
      .eq("property_id", propertyId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    assertFound(data, "Lead");
    return { success: true };
  },

  async getSurveys(propertyId: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("survey_schedules")
      .select(`
        *,
        leads!survey_schedules_lead_id_fkey(name, phone),
        rooms!survey_schedules_room_id_fkey(room_number),
        user_profiles!survey_schedules_assigned_staff_id_fkey(full_name)
      `)
      .eq("property_id", propertyId)
      .order("scheduled_at", { ascending: true });
    if (error) throw error;

    return (data || []).map((s: any) => ({
      ...s,
      lead_name: s.leads?.name || "",
      lead_phone: s.leads?.phone || "",
      room_number: s.rooms?.room_number || undefined,
      assigned_staff_name: s.user_profiles?.full_name || "",
    }));
  },

  async createSurvey(propertyId: string, payload: any) {
    const admin = getSupabaseAdmin();
    if (!isValidUuid(payload.lead_id)) throw new ApiError(422, "lead_id wajib valid UUID.");

    const { data: lead } = await admin
      .from("leads")
      .select("id")
      .eq("id", payload.lead_id)
      .eq("property_id", propertyId)
      .maybeSingle();
    if (!lead) throw new ApiError(404, "Lead bukan milik Kost Room ini.");

    const { data, error } = await admin
      .from("survey_schedules")
      .insert({
        property_id: propertyId,
        lead_id: payload.lead_id,
        room_id: isValidUuid(payload.room_id) ? payload.room_id : null,
        scheduled_at: payload.scheduled_at,
        status: payload.status || "scheduled",
        assigned_staff_id: isValidUuid(payload.assigned_staff_id) ? payload.assigned_staff_id : null,
        result_notes: payload.result_notes || null,
      })
      .select()
      .single();
    if (error) throw error;

    await admin
      .from("leads")
      .update({
        status: "survey_scheduled",
        follow_up_at: payload.scheduled_at,
        updated_at: new Date().toISOString(),
      })
      .eq("id", payload.lead_id)
      .eq("property_id", propertyId)
      .in("status", ["new", "contacted", "follow_up"]);

    return data;
  },

  async updateSurvey(propertyId: string, id: string, payload: any) {
    const admin = getSupabaseAdmin();
    const updateObj: Record<string, any> = { updated_at: new Date().toISOString() };
    if (payload.room_id !== undefined) updateObj.room_id = isValidUuid(payload.room_id) ? payload.room_id : null;
    if (payload.scheduled_at !== undefined) updateObj.scheduled_at = payload.scheduled_at;
    if (payload.status !== undefined) updateObj.status = payload.status;
    if (payload.assigned_staff_id !== undefined) updateObj.assigned_staff_id = isValidUuid(payload.assigned_staff_id) ? payload.assigned_staff_id : null;
    if (payload.result_notes !== undefined) updateObj.result_notes = payload.result_notes;

    const { data, error } = await admin
      .from("survey_schedules")
      .update(updateObj)
      .eq("id", id)
      .eq("property_id", propertyId)
      .select()
      .maybeSingle();
    if (error) throw error;
    const updated = assertFound(data, "Jadwal survey");

    if (payload.status && updated.lead_id) {
      const nextLeadStatus =
        payload.status === "scheduled" || payload.status === "confirmed"
          ? "survey_scheduled"
          : payload.status === "completed"
          ? "survey_done"
          : payload.status === "no_show" || payload.status === "cancelled"
          ? "follow_up"
          : null;
      if (nextLeadStatus) {
        await admin
          .from("leads")
          .update({ status: nextLeadStatus, updated_at: new Date().toISOString() })
          .eq("id", updated.lead_id)
          .eq("property_id", propertyId);
      }
    }

    return updated;
  },

  async deleteSurvey(propertyId: string, id: string) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("survey_schedules")
      .delete()
      .eq("id", id)
      .eq("property_id", propertyId)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    assertFound(data, "Jadwal survey");
    return { success: true };
  },

  // =================== DASHBOARD SUMMARY ===================
  async getDashboardSummary(propertyId: string) {
    const [rooms, invoices, electricity] = await Promise.all([
      this.getRooms(propertyId),
      this.getInvoices(propertyId),
      this.getElectricity(propertyId),
    ]);

    const totalRooms = rooms.length;
    const occupiedRooms = rooms.filter((r: any) => r.status === "occupied").length;
    const availableRooms = rooms.filter((r: any) => r.status === "available").length;
    const maintenanceRooms = rooms.filter((r: any) => r.status === "maintenance").length;
    const occupancyRate = totalRooms > 0 ? Math.round((occupiedRooms / totalRooms) * 100) : 0;

    const paidInvoices = invoices.filter((i: any) => i.status === "paid");
    const currentMonthRevenue = paidInvoices.reduce((sum: number, i: any) => sum + (Number(i.total_amount) || 0), 0);
    const targetMonthlyRevenue = rooms.reduce((sum: number, r: any) => sum + (Number(r.base_price) || 0), 0);

    const unpaidInvoices = invoices.filter((i: any) => i.status === "unpaid" || i.status === "overdue");
    const totalUnpaidAmount = unpaidInvoices.reduce((sum: number, i: any) => sum + (Number(i.total_amount) || 0), 0);
    const unpaidInvoicesCount = unpaidInvoices.length;

    const electricityProfitTotal = electricity.reduce((sum: number, e: any) => sum + (Number(e.profit_margin) || 0), 0);
    const electricityTransactionsCount = electricity.length;

    const recentPayments: any[] = [];
    for (const inv of paidInvoices) {
      for (const p of inv.payments || []) {
        recentPayments.push({
          id: p.id,
          invoice_number: inv.invoice_number,
          room_number: inv.room_number || "-",
          tenant_name: inv.tenant_name || "-",
          amount: Number(p.amount_paid) || 0,
          payment_method: p.payment_method,
          paid_at: p.paid_at,
        });
      }
    }
    recentPayments.sort((a, b) => new Date(b.paid_at).getTime() - new Date(a.paid_at).getTime());

    return {
      totalRooms,
      occupiedRooms,
      availableRooms,
      maintenanceRooms,
      occupancyRate,
      currentMonthRevenue,
      targetMonthlyRevenue,
      totalUnpaidAmount,
      unpaidInvoicesCount,
      electricityProfitTotal,
      electricityTransactionsCount,
      recentPayments: recentPayments.slice(0, 10),
    };
  },
};
