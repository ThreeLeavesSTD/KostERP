-- ==============================================================================
-- SCHEMA MIGRATION: 017_hardened_multitenant_rls.sql
-- Isolasi Data Multi-Tenant Ketat (Private Schema Security Helpers + Hardened RLS)
-- ==============================================================================

-- 1. Non-exposed schema untuk helper SECURITY DEFINER agar tidak terekspos via PostgREST RPC
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- Helper: apakah auth.uid() merupakan member aktif di business target dengan role diizinkan
CREATE OR REPLACE FUNCTION private.can_access_business(
    target_business_id UUID,
    allowed_roles TEXT[] DEFAULT ARRAY['owner', 'admin', 'cleaning_staff']
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT (SELECT auth.uid()) IS NOT NULL
      AND target_business_id IS NOT NULL
      AND EXISTS (
          SELECT 1
          FROM public.business_members m
          WHERE m.business_id = target_business_id
            AND m.user_id = (SELECT auth.uid())
            AND m.status = 'active'
            AND m.must_change_password = FALSE
            AND m.role::text = ANY(allowed_roles)
      );
$$;

-- Helper: apakah auth.uid() merupakan member aktif yang berhak atas property (Kost Room) target
CREATE OR REPLACE FUNCTION private.can_access_property(
    target_property_id UUID,
    allowed_roles TEXT[] DEFAULT ARRAY['owner', 'admin', 'cleaning_staff']
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT (SELECT auth.uid()) IS NOT NULL
      AND target_property_id IS NOT NULL
      AND EXISTS (
          SELECT 1
          FROM public.properties p
          JOIN public.business_members m ON m.business_id = p.business_id
          WHERE p.id = target_property_id
            AND m.user_id = (SELECT auth.uid())
            AND m.status = 'active'
            AND m.must_change_password = FALSE
            AND m.role::text = ANY(allowed_roles)
            AND (
                m.role = 'owner'
                OR m.property_scope IS NULL
                OR target_property_id = ANY(m.property_scope)
            )
      );
$$;

REVOKE EXECUTE ON FUNCTION private.can_access_business(UUID, TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_access_business(UUID, TEXT[]) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION private.can_access_property(UUID, TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_access_property(UUID, TEXT[]) TO authenticated, service_role;

-- Pertahankan kompatibilitas fungsi public.owner_can_access_property(uuid)
CREATE OR REPLACE FUNCTION public.owner_can_access_property(target_property_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT private.can_access_property(target_property_id, ARRAY['owner']);
$$;

REVOKE EXECUTE ON FUNCTION public.owner_can_access_property(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_can_access_property(UUID) TO authenticated, service_role;

-- 2. Aktifkan RLS pada semua tabel baru & lama
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_audit_events ENABLE ROW LEVEL SECURITY;

-- Cabut seluruh akses anon pada tabel sensitif & tenant data (Public Showcase dilayani endpoint /api/public/showcase/[slug])
REVOKE ALL ON public.businesses, public.business_roles, public.business_members, public.business_invitations, public.account_audit_events FROM anon;
REVOKE ALL ON public.properties, public.rooms, public.room_types, public.tenants, public.leases, public.invoices, public.payments, public.electricity_transactions, public.payment_methods_config, public.room_complaints, public.leads, public.survey_schedules, public.finance_wallets, public.finance_categories, public.cash_transactions, public.expenses, public.finance_budgets, public.room_investments, public.user_profiles, public.custom_roles, public.property_memberships, public.property_facilities FROM anon;

GRANT SELECT ON public.businesses, public.business_roles, public.business_members TO authenticated;
GRANT ALL ON public.businesses, public.business_roles, public.business_members, public.business_invitations, public.account_audit_events TO service_role;

-- 3. Drop seluruh policy lama yang rawan lintas-tenant atau single-property
DROP POLICY IF EXISTS "properties_owner_full" ON public.properties;
DROP POLICY IF EXISTS "properties_admin_select" ON public.properties;
DROP POLICY IF EXISTS "properties_admin_update" ON public.properties;
DROP POLICY IF EXISTS "properties_staff_read" ON public.properties;
DROP POLICY IF EXISTS "properties_anon_select" ON public.properties;
DROP POLICY IF EXISTS "owner_membership_properties_read" ON public.properties;

DROP POLICY IF EXISTS "rooms_owner_full" ON public.rooms;
DROP POLICY IF EXISTS "rooms_staff_read" ON public.rooms;
DROP POLICY IF EXISTS "rooms_anon_select" ON public.rooms;
DROP POLICY IF EXISTS "owner_membership_access" ON public.rooms;

DROP POLICY IF EXISTS "room_types_anon_select" ON public.room_types;
DROP POLICY IF EXISTS "room_types_auth_select" ON public.room_types;
DROP POLICY IF EXISTS "room_types_auth_manage" ON public.room_types;
DROP POLICY IF EXISTS "owner_membership_access" ON public.room_types;

DROP POLICY IF EXISTS "Allow read custom_roles for authenticated users" ON public.custom_roles;
DROP POLICY IF EXISTS "Allow write custom_roles for owner" ON public.custom_roles;

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'properties', 'rooms', 'room_types', 'custom_roles', 'property_facilities', 'user_profiles',
        'tenants', 'leases', 'invoices', 'payments', 'electricity_transactions',
        'payment_methods_config', 'room_complaints', 'leads', 'survey_schedules',
        'finance_wallets', 'finance_categories', 'cash_transactions', 'expenses', 'finance_budgets',
        'room_investments'
    ] LOOP
        EXECUTE format('DROP POLICY IF EXISTS "anon_select_demo" ON public.%I;', tbl);
        EXECUTE format('DROP POLICY IF EXISTS "owner_membership_access" ON public.%I;', tbl);
        EXECUTE format('DROP POLICY IF EXISTS "finance_property_access" ON public.%I;', tbl);
    END LOOP;
END $$;

DROP POLICY IF EXISTS "tenants_owner_admin_full" ON public.tenants;
DROP POLICY IF EXISTS "tenants_owner_full" ON public.tenants;
DROP POLICY IF EXISTS "leases_owner_admin_full" ON public.leases;
DROP POLICY IF EXISTS "leases_owner_full" ON public.leases;
DROP POLICY IF EXISTS "leases_staff_read" ON public.leases;
DROP POLICY IF EXISTS "invoices_owner_admin_full" ON public.invoices;
DROP POLICY IF EXISTS "invoices_owner_full" ON public.invoices;
DROP POLICY IF EXISTS "payments_owner_admin_full" ON public.payments;
DROP POLICY IF EXISTS "payments_owner_full" ON public.payments;
DROP POLICY IF EXISTS "owner_membership_payments_access" ON public.payments;
DROP POLICY IF EXISTS "electricity_owner_admin_full" ON public.electricity_transactions;
DROP POLICY IF EXISTS "electricity_owner_full" ON public.electricity_transactions;
DROP POLICY IF EXISTS "electricity_staff_read" ON public.electricity_transactions;
DROP POLICY IF EXISTS "payment_methods_owner_admin_full" ON public.payment_methods_config;
DROP POLICY IF EXISTS "payment_methods_owner_full" ON public.payment_methods_config;
DROP POLICY IF EXISTS "payment_methods_staff_read" ON public.payment_methods_config;
DROP POLICY IF EXISTS "user_profiles_owner_full" ON public.user_profiles;
DROP POLICY IF EXISTS "user_profiles_staff_select" ON public.user_profiles;
DROP POLICY IF EXISTS "complaints_owner_admin_staff" ON public.room_complaints;
DROP POLICY IF EXISTS "room_complaints_all_staff_full" ON public.room_complaints;
DROP POLICY IF EXISTS "finance_categories_owner_admin" ON public.finance_categories;
DROP POLICY IF EXISTS "finance_categories_owner_full" ON public.finance_categories;
DROP POLICY IF EXISTS "finance_wallets_owner_admin" ON public.finance_wallets;
DROP POLICY IF EXISTS "finance_wallets_owner_full" ON public.finance_wallets;
DROP POLICY IF EXISTS "cash_transactions_owner_admin" ON public.cash_transactions;
DROP POLICY IF EXISTS "cash_transactions_owner_full" ON public.cash_transactions;
DROP POLICY IF EXISTS "leads_owner_admin_full" ON public.leads;
DROP POLICY IF EXISTS "survey_schedules_owner_admin_full" ON public.survey_schedules;
DROP POLICY IF EXISTS "property_facilities_anon_select" ON public.property_facilities;
DROP POLICY IF EXISTS "property_facilities_auth_all" ON public.property_facilities;

-- 4. Policies Tabel Multi-Tenant Baru
-- 4.1 businesses
DROP POLICY IF EXISTS "businesses_member_select" ON public.businesses;
CREATE POLICY "businesses_member_select" ON public.businesses
    FOR SELECT TO authenticated
    USING ((SELECT private.can_access_business(id)));

DROP POLICY IF EXISTS "businesses_owner_update" ON public.businesses;
CREATE POLICY "businesses_owner_update" ON public.businesses
    FOR UPDATE TO authenticated
    USING ((SELECT private.can_access_business(id, ARRAY['owner'])))
    WITH CHECK ((SELECT private.can_access_business(id, ARRAY['owner'])));

-- 4.2 business_members (User melihat keanggotaan miliknya sendiri atau rekan sesama bisnisnya)
DROP POLICY IF EXISTS "business_members_read" ON public.business_members;
CREATE POLICY "business_members_read" ON public.business_members
    FOR SELECT TO authenticated
    USING (
        user_id = (SELECT auth.uid())
        OR (SELECT private.can_access_business(business_id, ARRAY['owner', 'admin']))
    );

-- 4.3 business_roles
DROP POLICY IF EXISTS "business_roles_member_select" ON public.business_roles;
CREATE POLICY "business_roles_member_select" ON public.business_roles
    FOR SELECT TO authenticated
    USING ((SELECT private.can_access_business(business_id)));

DROP POLICY IF EXISTS "business_roles_owner_write" ON public.business_roles;
CREATE POLICY "business_roles_owner_write" ON public.business_roles
    FOR ALL TO authenticated
    USING ((SELECT private.can_access_business(business_id, ARRAY['owner'])))
    WITH CHECK ((SELECT private.can_access_business(business_id, ARRAY['owner'])));

-- 4.4 properties (Kost Rooms)
CREATE POLICY "mt_properties_select" ON public.properties
    FOR SELECT TO authenticated
    USING ((SELECT private.can_access_property(id)));

CREATE POLICY "mt_properties_insert_owner" ON public.properties
    FOR INSERT TO authenticated
    WITH CHECK ((SELECT private.can_access_business(business_id, ARRAY['owner'])));

CREATE POLICY "mt_properties_update_admin" ON public.properties
    FOR UPDATE TO authenticated
    USING ((SELECT private.can_access_property(id, ARRAY['owner', 'admin'])))
    WITH CHECK (
        (SELECT private.can_access_property(id, ARRAY['owner', 'admin']))
        AND (SELECT private.can_access_business(business_id, ARRAY['owner', 'admin']))
    );

CREATE POLICY "mt_properties_delete_owner" ON public.properties
    FOR DELETE TO authenticated
    USING ((SELECT private.can_access_property(id, ARRAY['owner'])));

-- 4.5 user_profiles (Hanya akun sendiri)
CREATE POLICY "mt_user_profiles_own_select" ON public.user_profiles
    FOR SELECT TO authenticated
    USING (id = (SELECT auth.uid()));

CREATE POLICY "mt_user_profiles_own_update" ON public.user_profiles
    FOR UPDATE TO authenticated
    USING (id = (SELECT auth.uid()))
    WITH CHECK (id = (SELECT auth.uid()));

-- 4.6 custom_roles lama (dibatasi agar tidak bocor lintas bisnis)
CREATE POLICY "mt_legacy_custom_roles_select" ON public.custom_roles
    FOR SELECT TO authenticated
    USING (
        is_system = TRUE
        OR (property_id IS NOT NULL AND (SELECT private.can_access_property(property_id)))
    );

-- 4.7 Tabel Operasional & Finansial berbasis property_id
-- rooms & room_types & leases & electricity & payment_methods_config: owner/admin full, cleaning_staff SELECT
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'rooms', 'room_types', 'leases', 'electricity_transactions', 'payment_methods_config', 'property_facilities'
    ] LOOP
        EXECUTE format(
            'CREATE POLICY "mt_%s_admin_all" ON public.%I FOR ALL TO authenticated ' ||
            'USING ((SELECT private.can_access_property(property_id, ARRAY[''owner'', ''admin'']))) ' ||
            'WITH CHECK ((SELECT private.can_access_property(property_id, ARRAY[''owner'', ''admin''])));',
            tbl, tbl
        );
        EXECUTE format(
            'CREATE POLICY "mt_%s_staff_select" ON public.%I FOR SELECT TO authenticated ' ||
            'USING ((SELECT private.can_access_property(property_id, ARRAY[''cleaning_staff''])));',
            tbl, tbl
        );
    END LOOP;
END $$;

-- room_complaints: owner, admin, cleaning_staff
CREATE POLICY "mt_complaints_all" ON public.room_complaints
    FOR ALL TO authenticated
    USING ((SELECT private.can_access_property(property_id)))
    WITH CHECK ((SELECT private.can_access_property(property_id)));

-- Tabel sensitif (owner & admin only — cleaning_staff tidak dapat baca data NIK/finansial langsung)
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'tenants', 'invoices', 'leads', 'survey_schedules',
        'finance_wallets', 'cash_transactions', 'expenses', 'finance_budgets', 'room_investments'
    ] LOOP
        EXECUTE format(
            'CREATE POLICY "mt_%s_admin_all" ON public.%I FOR ALL TO authenticated ' ||
            'USING ((SELECT private.can_access_property(property_id, ARRAY[''owner'', ''admin'']))) ' ||
            'WITH CHECK ((SELECT private.can_access_property(property_id, ARRAY[''owner'', ''admin''])));',
            tbl, tbl
        );
    END LOOP;
END $$;

-- payments (melalui parent invoices.property_id)
CREATE POLICY "mt_payments_admin_all" ON public.payments
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.invoices inv
            WHERE inv.id = payments.invoice_id
              AND (SELECT private.can_access_property(inv.property_id, ARRAY['owner', 'admin']))
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.invoices inv
            WHERE inv.id = payments.invoice_id
              AND (SELECT private.can_access_property(inv.property_id, ARRAY['owner', 'admin']))
        )
    );

-- finance_categories (global read-only jika business_id IS NULL, atau milik business sendiri)
CREATE POLICY "mt_finance_categories_select" ON public.finance_categories
    FOR SELECT TO authenticated
    USING (
        business_id IS NULL
        OR (SELECT private.can_access_business(business_id, ARRAY['owner', 'admin']))
    );

CREATE POLICY "mt_finance_categories_manage" ON public.finance_categories
    FOR ALL TO authenticated
    USING (
        business_id IS NOT NULL
        AND (SELECT private.can_access_business(business_id, ARRAY['owner', 'admin']))
    )
    WITH CHECK (
        business_id IS NOT NULL
        AND (SELECT private.can_access_business(business_id, ARRAY['owner', 'admin']))
    );

-- 5. Security Invoker Views agar tunduk pada RLS multi-tenant
DROP VIEW IF EXISTS public.tenant_directory;
CREATE VIEW public.tenant_directory
WITH (security_invoker = true)
AS
SELECT
    t.id,
    t.property_id,
    t.full_name,
    t.phone_number,
    r.room_number,
    r.floor,
    l.status AS lease_status
FROM public.tenants t
LEFT JOIN public.leases l ON l.tenant_id = t.id AND l.status = 'active'
LEFT JOIN public.rooms r ON r.id = l.room_id
WHERE (SELECT private.can_access_property(t.property_id));

REVOKE ALL ON public.tenant_directory FROM PUBLIC, anon;
GRANT SELECT ON public.tenant_directory TO authenticated;

DROP VIEW IF EXISTS public.staff_electricity_transactions;
CREATE VIEW public.staff_electricity_transactions
WITH (security_invoker = true)
AS
SELECT
    id,
    property_id,
    lease_id,
    room_id,
    tenant_id,
    token_code,
    nominal_amount,
    kwh_units,
    selling_price,
    payment_status,
    invoice_id,
    sent_at,
    created_at
FROM public.electricity_transactions
WHERE (SELECT private.can_access_property(property_id));

REVOKE ALL ON public.staff_electricity_transactions FROM PUBLIC, anon;
GRANT SELECT ON public.staff_electricity_transactions TO authenticated;

CREATE OR REPLACE VIEW public.active_leases_view
WITH (security_invoker = true)
AS
SELECT
    id,
    property_id,
    room_id,
    tenant_id,
    start_date,
    end_date,
    billing_cycle_day,
    status
FROM public.leases
WHERE status = 'active'
  AND (SELECT private.can_access_property(property_id));

REVOKE ALL ON public.active_leases_view FROM PUBLIC, anon;
GRANT SELECT ON public.active_leases_view TO authenticated;

-- 6. Storage Bucket RLS (Wajib prefix path business_id/property_id/...)
DROP POLICY IF EXISTS "room_photos_public_read" ON storage.objects;
DROP POLICY IF EXISTS "room_photos_auth_insert" ON storage.objects;
DROP POLICY IF EXISTS "room_photos_auth_delete" ON storage.objects;

CREATE POLICY "room_photos_public_read" ON storage.objects
    FOR SELECT
    USING (bucket_id = 'room-photos');

CREATE POLICY "room_photos_tenant_insert" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'room-photos'
        AND split_part(name, '/', 2) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND (SELECT private.can_access_property(split_part(name, '/', 2)::uuid, ARRAY['owner', 'admin']))
    );

CREATE POLICY "room_photos_tenant_delete" ON storage.objects
    FOR DELETE TO authenticated
    USING (
        bucket_id = 'room-photos'
        AND split_part(name, '/', 2) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND (SELECT private.can_access_property(split_part(name, '/', 2)::uuid, ARRAY['owner', 'admin']))
    );
