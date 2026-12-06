-- ==============================================================================
-- SCHEMA MIGRATION: 016_b2b_cloud_erp_multitenant.sql
-- B2B Multi-Tenant Cloud ERP: Businesses -> Kost Rooms -> Units & Memberships
-- ==============================================================================

-- 1. Organisasi Bisnis (Tenant Level 1)
CREATE TABLE IF NOT EXISTS public.businesses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL CHECK (length(trim(name)) > 0),
    slug VARCHAR(120) UNIQUE,
    owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    timezone VARCHAR(60) NOT NULL DEFAULT 'Asia/Jakarta',
    plan_tier VARCHAR(30) NOT NULL DEFAULT 'cloud_starter',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_businesses_owner_user ON public.businesses(owner_user_id);

-- 2. Perluasan Tabel properties (Kost Room / Cabang di bawah Business)
ALTER TABLE public.properties
    ADD COLUMN IF NOT EXISTS business_id UUID REFERENCES public.businesses(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS demo_mode BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS initialized BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS public_showcase_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS public_slug VARCHAR(120),
    ADD COLUMN IF NOT EXISTS timezone VARCHAR(60) NOT NULL DEFAULT 'Asia/Jakarta';

CREATE UNIQUE INDEX IF NOT EXISTS idx_properties_public_slug
    ON public.properties(public_slug)
    WHERE public_slug IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_properties_business_id
    ON public.properties(business_id, created_at);

-- 3. Custom & System Roles per Business (mengisolasi permissions per tenant)
CREATE TABLE IF NOT EXISTS public.business_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    slug VARCHAR(60) NOT NULL,
    name VARCHAR(100) NOT NULL CHECK (length(trim(name)) > 0),
    description TEXT,
    badge_color VARCHAR(30) NOT NULL DEFAULT 'info',
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    permissions TEXT[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT business_roles_business_slug_unique UNIQUE (business_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_business_roles_business ON public.business_roles(business_id);

-- 4. Multi-Workspace / Business Memberships (1 user auth -> banyak bisnis)
CREATE TABLE IF NOT EXISTS public.business_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    email TEXT NOT NULL CHECK (email = lower(trim(email))),
    login_id VARCHAR(20),
    display_name VARCHAR(150) NOT NULL CHECK (length(trim(display_name)) > 0),
    phone_number VARCHAR(30),
    role user_role NOT NULL DEFAULT 'admin',
    business_role_id UUID REFERENCES public.business_roles(id) ON DELETE SET NULL,
    property_scope UUID[] DEFAULT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('invited', 'active', 'revoked')),
    must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
    version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
    invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    invited_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    joined_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT business_members_business_email_unique UNIQUE (business_id, email)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_business_members_business_user
    ON public.business_members(business_id, user_id)
    WHERE user_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_business_members_login_id
    ON public.business_members(login_id)
    WHERE login_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_business_members_user_status
    ON public.business_members(user_id, status)
    WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_business_members_business_status
    ON public.business_members(business_id, status);

CREATE INDEX IF NOT EXISTS idx_business_members_role_id
    ON public.business_members(business_role_id)
    WHERE business_role_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_business_members_invited_by
    ON public.business_members(invited_by)
    WHERE invited_by IS NOT NULL;

CREATE OR REPLACE FUNCTION public.validate_business_member_role_scope()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF NEW.business_role_id IS NOT NULL AND NOT EXISTS (
        SELECT 1
        FROM public.business_roles r
        WHERE r.id = NEW.business_role_id
          AND r.business_id = NEW.business_id
    ) THEN
        RAISE EXCEPTION 'business_role_id must belong to the member business';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_business_member_role ON public.business_members;
CREATE TRIGGER trg_validate_business_member_role
    BEFORE INSERT OR UPDATE ON public.business_members
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_business_member_role_scope();

-- 5. Kode Undangan / Join Links untuk Admin & Staff (token hash SHA-256)
CREATE TABLE IF NOT EXISTS public.business_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    role user_role NOT NULL CHECK (role IN ('admin', 'cleaning_staff')),
    business_role_id UUID REFERENCES public.business_roles(id) ON DELETE SET NULL,
    property_scope UUID[] DEFAULT NULL,
    invited_email TEXT CHECK (invited_email IS NULL OR invited_email = lower(trim(invited_email))),
    token_digest TEXT NOT NULL UNIQUE CHECK (length(token_digest) = 64),
    code_hint VARCHAR(24),
    max_uses INTEGER NOT NULL DEFAULT 1 CHECK (max_uses > 0),
    uses_count INTEGER NOT NULL DEFAULT 0 CHECK (uses_count >= 0),
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_business_invitations_business
    ON public.business_invitations(business_id, expires_at);

CREATE INDEX IF NOT EXISTS idx_business_invitations_created_by
    ON public.business_invitations(created_by)
    WHERE created_by IS NOT NULL;

-- 6. Audit Events Keanggotaan & Workspace
CREATE TABLE IF NOT EXISTS public.account_audit_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID REFERENCES public.businesses(id) ON DELETE CASCADE,
    property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
    actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    target_member_id UUID REFERENCES public.business_members(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_account_audit_business
    ON public.account_audit_events(business_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_account_audit_actor
    ON public.account_audit_events(actor_user_id)
    WHERE actor_user_id IS NOT NULL;

-- 7. Isolasi Finance Categories per Business (NULL = default global read-only)
ALTER TABLE public.finance_categories
    ADD COLUMN IF NOT EXISTS business_id UUID REFERENCES public.businesses(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_finance_categories_business
    ON public.finance_categories(business_id);

-- 8. Lengkapi Index Foreign Key (Postgres Best Practice untuk JOIN & CASCADE)
CREATE INDEX IF NOT EXISTS idx_leases_property ON public.leases(property_id);
CREATE INDEX IF NOT EXISTS idx_leases_room ON public.leases(room_id);
CREATE INDEX IF NOT EXISTS idx_leases_tenant ON public.leases(tenant_id);
CREATE INDEX IF NOT EXISTS idx_invoices_property ON public.invoices(property_id);
CREATE INDEX IF NOT EXISTS idx_invoices_lease ON public.invoices(lease_id);
CREATE INDEX IF NOT EXISTS idx_payments_invoice ON public.payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_tenants_property ON public.tenants(property_id);
CREATE INDEX IF NOT EXISTS idx_room_types_property ON public.room_types(property_id);
CREATE INDEX IF NOT EXISTS idx_payment_methods_property ON public.payment_methods_config(property_id);
CREATE INDEX IF NOT EXISTS idx_electricity_room ON public.electricity_transactions(room_id);
CREATE INDEX IF NOT EXISTS idx_electricity_tenant ON public.electricity_transactions(tenant_id);
CREATE INDEX IF NOT EXISTS idx_complaints_room ON public.room_complaints(room_id) WHERE room_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_complaints_tenant ON public.room_complaints(tenant_id) WHERE tenant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_cash_tx_wallet ON public.cash_transactions(wallet_id) WHERE wallet_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_cash_tx_cat ON public.cash_transactions(category_id) WHERE category_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_assigned_staff ON public.leads(assigned_staff_id) WHERE assigned_staff_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_surveys_room ON public.survey_schedules(room_id) WHERE room_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_surveys_staff ON public.survey_schedules(assigned_staff_id) WHERE assigned_staff_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_property_memberships_prop ON public.property_memberships(property_id);

-- 9. Helper Seed System Roles per Business
CREATE OR REPLACE FUNCTION public.seed_business_default_roles(target_business_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.business_roles (business_id, slug, name, description, badge_color, is_system, permissions)
    VALUES
        (
            target_business_id,
            'owner',
            'Owner',
            'Pemilik bisnis dengan akses penuh ke seluruh Kost Room, keuangan, dan manajemen tim',
            'lime',
            TRUE,
            ARRAY[
                'owner-dashboard', 'finance', 'expenses', 'pnl', 'unit-ekonomi',
                'budget', 'reports', 'cashflow', 'ai-assistant', 'rooms', 'room-types',
                'tenants', 'leads', 'electricity', 'billing', 'owner-audit',
                'staff-management', 'property-settings', 'profile'
            ]
        ),
        (
            target_business_id,
            'admin',
            'Admin Pengelola',
            'Mengelola kamar, penghuni, leads, tagihan, listrik, dan transaksi kas',
            'info',
            TRUE,
            ARRAY[
                'owner-dashboard', 'finance', 'expenses', 'pnl', 'unit-ekonomi',
                'budget', 'reports', 'cashflow', 'ai-assistant', 'rooms', 'room-types',
                'tenants', 'leads', 'electricity', 'billing', 'profile'
            ]
        ),
        (
            target_business_id,
            'cleaning_staff',
            'Cleaning & Maintenance Staff',
            'Monitoring status kebersihan kamar, komplain penghuni, dan profil akun',
            'warning',
            TRUE,
            ARRAY['rooms', 'room-types', 'ai-assistant', 'profile']
        )
    ON CONFLICT (business_id, slug) DO NOTHING;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.seed_business_default_roles(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_business_default_roles(UUID) TO service_role;

-- 10. Perbaikan Trigger handle_new_user(): JANGAN masukkan user baru ke properti bisnis lain!
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_full_name TEXT;
    v_login_id VARCHAR(20);
    v_email VARCHAR(255);
BEGIN
    v_full_name := COALESCE(
        NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
        NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''),
        NEW.email,
        'Pengguna Baru'
    );

    v_login_id := NULLIF(trim(NEW.raw_user_meta_data->>'login_id'), '');
    v_email := lower(trim(COALESCE(NULLIF(NEW.raw_user_meta_data->>'email', ''), NEW.email, '')));

    -- Simpan profil dasar TANPA property_id dan TANPA membership bisnis lain.
    -- Penetapan Bisnis, Kost Room, dan Role dilakukan eksplisit saat Onboarding atau oleh Owner.
    INSERT INTO public.user_profiles (
        id,
        property_id,
        role,
        full_name,
        phone_number,
        is_active,
        login_id,
        email,
        created_at,
        updated_at
    ) VALUES (
        NEW.id,
        NULL,
        'admin'::user_role,
        v_full_name,
        NEW.phone,
        TRUE,
        v_login_id,
        NULLIF(v_email, ''),
        NOW(),
        NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
        full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), user_profiles.full_name),
        login_id = COALESCE(EXCLUDED.login_id, user_profiles.login_id),
        email = COALESCE(EXCLUDED.email, user_profiles.email),
        updated_at = NOW();

    RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;

-- 11. Idempotent Backfill untuk Data Properti & Akun Eksisting (jika ada)
DO $$
DECLARE
    v_owner_user_id UUID;
    v_owner_name TEXT;
    v_default_biz_id UUID;
    v_prop RECORD;
    v_prof RECORD;
    v_role_row_id UUID;
BEGIN
    -- Cari apakah masih ada properties yang belum memiliki business_id
    IF EXISTS (SELECT 1 FROM public.properties WHERE business_id IS NULL) THEN
        -- Cari owner eksisting pertama bila ada
        SELECT p.id, p.full_name
        INTO v_owner_user_id, v_owner_name
        FROM public.user_profiles p
        WHERE p.role = 'owner'
        ORDER BY p.created_at ASC
        LIMIT 1;

        SELECT id INTO v_default_biz_id
        FROM public.businesses
        ORDER BY created_at ASC
        LIMIT 1;

        IF v_default_biz_id IS NULL THEN
            SELECT COALESCE(NULLIF(trim(name), ''), 'Grup Kost Utama')
            INTO v_owner_name
            FROM public.properties
            ORDER BY created_at ASC
            LIMIT 1;

            INSERT INTO public.businesses (name, slug, owner_user_id)
            VALUES (
                COALESCE(v_owner_name, 'Grup Kost Utama'),
                'biz-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
                v_owner_user_id
            )
            RETURNING id INTO v_default_biz_id;
        END IF;

        PERFORM public.seed_business_default_roles(v_default_biz_id);

        -- Kaitkan semua properties yatim ke bisnis default ini
        UPDATE public.properties
        SET business_id = v_default_biz_id,
            initialized = TRUE
        WHERE business_id IS NULL;

        -- Migrasikan seluruh user_profiles yang memiliki property_id atau role = 'owner'
        FOR v_prof IN
            SELECT p.*, au.email AS auth_email
            FROM public.user_profiles p
            LEFT JOIN auth.users au ON au.id = p.id
            WHERE p.role = 'owner' OR p.property_id IS NOT NULL
        LOOP
            SELECT br.id INTO v_role_row_id
            FROM public.business_roles br
            WHERE br.business_id = v_default_biz_id
              AND br.slug = COALESCE(NULLIF(v_prof.custom_role_id, ''), v_prof.role::text)
            LIMIT 1;

            IF v_role_row_id IS NULL THEN
                SELECT br.id INTO v_role_row_id
                FROM public.business_roles br
                WHERE br.business_id = v_default_biz_id
                  AND br.slug = v_prof.role::text
                LIMIT 1;
            END IF;

            INSERT INTO public.business_members (
                business_id,
                user_id,
                email,
                login_id,
                display_name,
                phone_number,
                role,
                business_role_id,
                property_scope,
                status,
                must_change_password,
                joined_at
            ) VALUES (
                v_default_biz_id,
                v_prof.id,
                lower(trim(COALESCE(NULLIF(v_prof.email, ''), v_prof.auth_email, v_prof.id::text || '@legacy.local'))),
                v_prof.login_id,
                COALESCE(NULLIF(trim(v_prof.full_name), ''), 'Pengguna'),
                v_prof.phone_number,
                v_prof.role,
                v_role_row_id,
                CASE
                    WHEN v_prof.role = 'owner' OR v_prof.property_id IS NULL THEN NULL
                    ELSE ARRAY[v_prof.property_id]
                END,
                CASE WHEN v_prof.is_active THEN 'active' ELSE 'revoked' END,
                FALSE,
                v_prof.created_at
            )
            ON CONFLICT (business_id, email) DO NOTHING;
        END LOOP;
    END IF;
END $$;
