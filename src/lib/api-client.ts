import {
  Business,
  BusinessInvitation,
  BusinessMember,
  CashTransaction,
  ElectricityTransaction,
  FinanceCategory,
  FinanceWallet,
  Invoice,
  Lead,
  Lease,
  OwnerDashboardMetrics,
  Payment,
  PaymentMethodConfig,
  Property,
  RolePermissionConfig,
  Room,
  RoomComplaint,
  RoomType,
  SurveySchedule,
  Tenant,
  TransactionType,
  UserProfile,
} from "@/types";
import { createClient } from "./supabase/client";
import { getActiveWorkspaceScope } from "./workspace-session";

export class CloudApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = "API_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface SessionContextPayload {
  profile: UserProfile | null;
  memberships: BusinessMember[];
  businesses: Business[];
  roles: RolePermissionConfig[];
  properties: Property[];
  allPropertiesCount: number;
  activeBusiness: Business | null;
  activeMembership: BusinessMember | null;
  activeProperty: Property | null;
  role: string;
  permissions: string[];
  mustChangePassword: boolean;
  needsOnboarding: boolean;
}

const API_BASE = "/api";
const inFlightGetRequests = new Map<string, Promise<any>>();

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  const scope = getActiveWorkspaceScope();
  if (scope.businessId) headers["X-Business-Id"] = scope.businessId;
  if (scope.propertyId) headers["X-Property-Id"] = scope.propertyId;

  if (typeof window === "undefined") return headers;
  try {
    const supabase = createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token) {
      headers.Authorization = `Bearer ${session.access_token}`;
    }
  } catch {
    // Ignore SSR context error
  }
  return headers;
}

async function requestCloud<T>(
  endpoint: string,
  options?: RequestInit & { timeoutMs?: number; overrideScope?: { businessId?: string; propertyId?: string } }
): Promise<T> {
  const method = (options?.method || "GET").toUpperCase();
  const scope = getActiveWorkspaceScope();
  const scopeKey = `${options?.overrideScope?.businessId ?? scope.businessId ?? ""}:${
    options?.overrideScope?.propertyId ?? scope.propertyId ?? ""
  }`;
  const dedupeKey = `${method}:${scopeKey}:${endpoint}`;

  if (method === "GET") {
    const existing = inFlightGetRequests.get(dedupeKey);
    if (existing) return existing as Promise<T>;
  }

  const execute = async (): Promise<T> => {
    const authHeaders = await getAuthHeaders();
    if (options?.overrideScope?.businessId) {
      authHeaders["X-Business-Id"] = options.overrideScope.businessId;
    }
    if (options?.overrideScope?.propertyId) {
      authHeaders["X-Property-Id"] = options.overrideScope.propertyId;
    }

    const timeoutMs = options?.timeoutMs ?? 15000;
    const { timeoutMs: _t, overrideScope: _s, ...fetchOptions } = options || {};

    const res = await fetch(`${API_BASE}${endpoint}`, {
      ...fetchOptions,
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
        ...(fetchOptions.headers || {}),
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    const rawText = await res.text();
    let parsed: any = null;
    try {
      parsed = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsed = null;
    }

    if (!res.ok || parsed?.success === false) {
      const message =
        parsed?.error ||
        parsed?.message ||
        `Permintaan server gagal (${res.status}).`;
      throw new CloudApiError(res.status, message, parsed?.code || "API_ERROR");
    }

    return (parsed?.data !== undefined ? parsed.data : parsed) as T;
  };

  if (method === "GET") {
    const promise = execute().finally(() => {
      inFlightGetRequests.delete(dedupeKey);
    });
    inFlightGetRequests.set(dedupeKey, promise);
    return promise;
  }

  return execute();
}

export const KostApiClient = {
  // Cloud Session & Multi-Tenant Onboarding
  async getSessionContext(overrideScope?: { businessId?: string; propertyId?: string }): Promise<SessionContextPayload> {
    return requestCloud<SessionContextPayload>("/auth/session", { overrideScope });
  },

  async onboardOwner(payload: {
    businessName: string;
    roomName: string;
    address: string;
    city?: string;
    phone?: string;
    description?: string;
    useDemoData?: boolean;
    initialRooms?: {
      roomCount: number;
      floors: number;
      roomTypeName: string;
      basePrice: number;
    };
  }) {
    return requestCloud<{ business: Business; property: Property; member: BusinessMember }>(
      "/onboarding/owner",
      { method: "POST", body: JSON.stringify(payload) }
    );
  },

  async previewInvitation(code: string) {
    return requestCloud<{
      business: { id: string; name: string; timezone: string };
      role: string;
      role_name: string;
      properties: Array<{ id: string; name: string; city: string }>;
      expires_at: string;
    }>(`/onboarding/join?code=${encodeURIComponent(code)}`);
  },

  async joinByInvitation(code: string, displayName?: string) {
    return requestCloud<{ member: BusinessMember; business_id: string }>("/onboarding/join", {
      method: "POST",
      body: JSON.stringify({ code, displayName }),
    });
  },

  async createBusiness(payload: {
    businessName: string;
    roomName: string;
    address: string;
    city?: string;
    phone?: string;
    description?: string;
    useDemoData?: boolean;
    initialRooms?: {
      roomCount: number;
      floors: number;
      roomTypeName: string;
      basePrice: number;
    };
  }) {
    return requestCloud<{ business: Business; property: Property; member: BusinessMember }>(
      "/businesses",
      { method: "POST", body: JSON.stringify(payload) }
    );
  },

  async changeOwnPassword(password: string) {
    return requestCloud<{ changed: boolean }>("/members/change-password", {
      method: "POST",
      body: JSON.stringify({ password }),
    });
  },

  // Dashboard
  async getDashboardSummary(): Promise<OwnerDashboardMetrics> {
    return requestCloud<OwnerDashboardMetrics>("/dashboard/summary");
  },

  // Properties (Kost Rooms / Cabang)
  async getProperties(): Promise<Property[]> {
    return requestCloud<Property[]>("/properties");
  },

  async getPropertyById(id: string): Promise<Property> {
    return requestCloud<Property>(`/properties/${id}`);
  },

  async createProperty(property: Partial<Property> & {
    initialRooms?: { roomCount: number; floors: number; roomTypeName: string; basePrice: number };
  }): Promise<Property> {
    return requestCloud<Property>("/properties", {
      method: "POST",
      body: JSON.stringify(property),
    });
  },

  async updateProperty(id: string, property: Partial<Property>): Promise<Property> {
    return requestCloud<Property>(`/properties/${id}`, {
      method: "PUT",
      body: JSON.stringify(property),
    });
  },

  async deleteProperty(id: string): Promise<{ success: boolean }> {
    return requestCloud<{ success: boolean }>(`/properties/${id}`, {
      method: "DELETE",
    });
  },

  async clearPropertyDemoData(id: string): Promise<Property> {
    return requestCloud<Property>(`/properties/${id}/clear-demo`, {
      method: "POST",
    });
  },

  // Room Types
  async getRoomTypes(_propertyId?: string): Promise<RoomType[]> {
    return requestCloud<RoomType[]>("/room-types");
  },

  async createRoomType(roomType: Partial<RoomType>): Promise<RoomType> {
    return requestCloud<RoomType>("/room-types", {
      method: "POST",
      body: JSON.stringify(roomType),
    });
  },

  async updateRoomType(id: string, roomType: Partial<RoomType>): Promise<RoomType> {
    return requestCloud<RoomType>(`/room-types/${id}`, {
      method: "PUT",
      body: JSON.stringify(roomType),
    });
  },

  async deleteRoomType(id: string): Promise<{ success: boolean }> {
    return requestCloud<{ success: boolean }>(`/room-types/${id}`, {
      method: "DELETE",
    });
  },

  // Rooms
  async getRooms(_propertyId?: string): Promise<Room[]> {
    return requestCloud<Room[]>("/rooms");
  },

  async createRoom(room: Partial<Room>): Promise<Room> {
    return requestCloud<Room>("/rooms", {
      method: "POST",
      body: JSON.stringify(room),
    });
  },

  async updateRoom(id: string, room: Partial<Room>): Promise<Room> {
    return requestCloud<Room>(`/rooms/${id}`, {
      method: "PUT",
      body: JSON.stringify(room),
    });
  },

  async deleteRoom(id: string): Promise<{ success: boolean }> {
    return requestCloud<{ success: boolean }>(`/rooms/${id}`, {
      method: "DELETE",
    });
  },

  // Tenants
  async getTenants(_propertyId?: string): Promise<Tenant[]> {
    return requestCloud<Tenant[]>("/tenants");
  },

  async createTenant(tenant: Partial<Tenant>): Promise<Tenant> {
    return requestCloud<Tenant>("/tenants", {
      method: "POST",
      body: JSON.stringify(tenant),
    });
  },

  async updateTenant(id: string, tenant: Partial<Tenant>): Promise<Tenant> {
    return requestCloud<Tenant>(`/tenants/${id}`, {
      method: "PUT",
      body: JSON.stringify(tenant),
    });
  },

  async deleteTenant(id: string): Promise<{ success: boolean }> {
    return requestCloud<{ success: boolean }>(`/tenants/${id}`, {
      method: "DELETE",
    });
  },

  // Leases
  async getLeases(_propertyId?: string): Promise<Lease[]> {
    return requestCloud<Lease[]>("/leases");
  },

  async createLease(lease: Partial<Lease>): Promise<Lease> {
    return requestCloud<Lease>("/leases", {
      method: "POST",
      body: JSON.stringify(lease),
    });
  },

  async updateLease(id: string, lease: Partial<Lease>): Promise<Lease> {
    return requestCloud<Lease>(`/leases/${id}`, {
      method: "PUT",
      body: JSON.stringify(lease),
    });
  },

  async deleteLease(id: string): Promise<{ success: boolean }> {
    return requestCloud<{ success: boolean }>(`/leases/${id}`, {
      method: "DELETE",
    });
  },

  // Invoices
  async getInvoices(_propertyId?: string): Promise<Invoice[]> {
    return requestCloud<Invoice[]>("/invoices");
  },

  async createInvoice(invoice: Partial<Invoice>): Promise<Invoice> {
    return requestCloud<Invoice>("/invoices", {
      method: "POST",
      body: JSON.stringify(invoice),
    });
  },

  async updateInvoice(id: string, invoice: Partial<Invoice>): Promise<Invoice> {
    return requestCloud<Invoice>(`/invoices/${id}`, {
      method: "PUT",
      body: JSON.stringify(invoice),
    });
  },

  async deleteInvoice(id: string): Promise<{ success: boolean }> {
    return requestCloud<{ success: boolean }>(`/invoices/${id}`, {
      method: "DELETE",
    });
  },

  // Payments
  async recordPayment(payload: {
    invoice_id: string;
    amount_paid: number;
    wallet_id: string;
    proof_url?: string;
    verified_by?: string;
    notes?: string;
  }): Promise<Payment> {
    return requestCloud<Payment>("/payments", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  // Payment Methods Config
  async getPaymentMethods(_propertyId?: string): Promise<PaymentMethodConfig[]> {
    return requestCloud<PaymentMethodConfig[]>("/payment-methods");
  },

  async createPaymentMethod(payload: Partial<PaymentMethodConfig>): Promise<PaymentMethodConfig> {
    return requestCloud<PaymentMethodConfig>("/payment-methods", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updatePaymentMethod(id: string, payload: Partial<PaymentMethodConfig>): Promise<PaymentMethodConfig> {
    return requestCloud<PaymentMethodConfig>(`/payment-methods/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  async deletePaymentMethod(id: string): Promise<{ success: boolean }> {
    return requestCloud<{ success: boolean }>(`/payment-methods/${id}`, {
      method: "DELETE",
    });
  },

  // Electricity
  async getElectricityTransactions(_propertyId?: string): Promise<ElectricityTransaction[]> {
    return requestCloud<ElectricityTransaction[]>("/electricity");
  },

  async createElectricityTransaction(
    payload: Partial<ElectricityTransaction>
  ): Promise<ElectricityTransaction> {
    return requestCloud<ElectricityTransaction>("/electricity", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateElectricityTransaction(
    id: string,
    payload: Partial<ElectricityTransaction>
  ): Promise<ElectricityTransaction> {
    return requestCloud<ElectricityTransaction>(`/electricity/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  // Complaints
  async getComplaints(_propertyId?: string): Promise<RoomComplaint[]> {
    return requestCloud<RoomComplaint[]>("/complaints");
  },

  async createComplaint(payload: Partial<RoomComplaint>): Promise<RoomComplaint> {
    return requestCloud<RoomComplaint>("/complaints", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateComplaint(id: string, payload: Partial<RoomComplaint>): Promise<RoomComplaint> {
    return requestCloud<RoomComplaint>(`/complaints/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  async deleteComplaint(id: string): Promise<{ success: boolean }> {
    return requestCloud<{ success: boolean }>(`/complaints/${id}`, {
      method: "DELETE",
    });
  },

  // Finance Wallets
  async getWallets(_propertyId?: string): Promise<FinanceWallet[]> {
    return requestCloud<FinanceWallet[]>("/finance/wallets");
  },

  async createWallet(payload: Partial<FinanceWallet>): Promise<FinanceWallet> {
    return requestCloud<FinanceWallet>("/finance/wallets", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateWallet(id: string, payload: Partial<FinanceWallet>): Promise<FinanceWallet> {
    return requestCloud<FinanceWallet>(`/finance/wallets/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  async deleteWallet(id: string): Promise<{ success: boolean }> {
    return requestCloud<{ success: boolean }>(`/finance/wallets/${id}`, {
      method: "DELETE",
    });
  },

  // Finance Categories
  async getFinanceCategories(
    filter?: TransactionType | "asset" | "liability" | "wallet" | "transaction"
  ): Promise<FinanceCategory[]> {
    const categories = await requestCloud<FinanceCategory[]>("/finance/categories");
    if (!filter) return categories;
    if (filter === "income" || filter === "expense") {
      return categories.filter((c) => c.type === filter || c.category_kind === filter);
    }
    if (filter === "asset" || filter === "liability") {
      return categories.filter((c) => c.category_kind === filter);
    }
    return categories;
  },

  async createFinanceCategory(payload: Partial<FinanceCategory>): Promise<FinanceCategory> {
    return requestCloud<FinanceCategory>("/finance/categories", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateFinanceCategory(id: string, payload: Partial<FinanceCategory>): Promise<FinanceCategory> {
    return requestCloud<FinanceCategory>(`/finance/categories/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  async deleteFinanceCategory(id: string): Promise<{ success: boolean }> {
    return requestCloud<{ success: boolean }>(`/finance/categories/${id}`, {
      method: "DELETE",
    });
  },

  // Cash Transactions
  async getCashTransactions(_propertyId?: string): Promise<CashTransaction[]> {
    return requestCloud<CashTransaction[]>("/finance/transactions");
  },

  async createCashTransaction(payload: Partial<CashTransaction>): Promise<CashTransaction> {
    return requestCloud<CashTransaction>("/finance/transactions", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateCashTransaction(id: string, payload: Partial<CashTransaction>): Promise<CashTransaction> {
    return requestCloud<CashTransaction>(`/finance/transactions/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  async deleteCashTransaction(id: string): Promise<{ success: boolean }> {
    return requestCloud<{ success: boolean }>(`/finance/transactions/${id}`, {
      method: "DELETE",
    });
  },

  // Staff / Members Management
  async getStaff(_propertyId?: string): Promise<any[]> {
    return requestCloud<any[]>("/members");
  },

  async createStaff(payload: {
    full_name: string;
    role: string;
    email?: string;
    phone_number?: string;
    login_id?: string;
    password?: string;
    property_scope?: string[] | null;
  }): Promise<any> {
    return requestCloud<any>("/members", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async resetStaffPassword(id: string, password?: string): Promise<{ password: string }> {
    return requestCloud<{ password: string }>(`/members/${id}/reset-password`, {
      method: "POST",
      body: JSON.stringify({ password }),
    });
  },

  async updateStaff(
    id: string,
    payload: {
      role?: string;
      business_role_id?: string | null;
      property_scope?: string[] | null;
      is_active?: boolean;
      full_name?: string;
      phone_number?: string;
      email?: string;
      version?: number;
    }
  ): Promise<any> {
    return requestCloud<any>(`/members/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async revokeMember(id: string): Promise<{ success: boolean }> {
    return requestCloud<{ success: boolean }>(`/members/${id}`, {
      method: "DELETE",
    });
  },

  // Invitations
  async getInvitations(): Promise<BusinessInvitation[]> {
    return requestCloud<BusinessInvitation[]>("/invitations");
  },

  async createInvitation(payload: {
    role?: string;
    businessRoleId?: string;
    propertyScope?: string[] | null;
    invitedEmail?: string;
    maxUses?: number;
    expiresInDays?: number;
  }): Promise<BusinessInvitation & { code: string }> {
    return requestCloud<BusinessInvitation & { code: string }>("/invitations", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async revokeInvitation(id: string): Promise<{ success: boolean }> {
    return requestCloud<{ success: boolean }>(`/invitations/${id}`, {
      method: "DELETE",
    });
  },

  // Roles & Permissions Management
  async getRoles(_propertyId?: string): Promise<RolePermissionConfig[]> {
    return requestCloud<RolePermissionConfig[]>("/roles");
  },

  async createRole(payload: {
    name: string;
    description?: string;
    badge_color?: string;
    permissions: string[];
  }): Promise<RolePermissionConfig> {
    return requestCloud<RolePermissionConfig>("/roles", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateRole(
    id: string,
    payload: {
      name?: string;
      description?: string;
      badge_color?: string;
      permissions?: string[];
    }
  ): Promise<RolePermissionConfig> {
    return requestCloud<RolePermissionConfig>(`/roles/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  async deleteRole(id: string): Promise<{ success: boolean; message?: string }> {
    return requestCloud<{ success: boolean; message?: string }>(`/roles/${id}`, {
      method: "DELETE",
    });
  },

  // Leads & Surveys
  async getLeads(_propertyId?: string): Promise<Lead[]> {
    return requestCloud<Lead[]>("/leads");
  },

  async createLead(payload: Partial<Lead>): Promise<Lead> {
    return requestCloud<Lead>("/leads", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateLead(id: string, payload: Partial<Lead>): Promise<Lead> {
    return requestCloud<Lead>(`/leads/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  async deleteLead(id: string): Promise<{ success: boolean }> {
    return requestCloud<{ success: boolean }>(`/leads/${id}`, {
      method: "DELETE",
    });
  },

  async getSurveys(_propertyId?: string): Promise<SurveySchedule[]> {
    return requestCloud<SurveySchedule[]>("/surveys");
  },

  async createSurvey(payload: Partial<SurveySchedule>): Promise<SurveySchedule> {
    return requestCloud<SurveySchedule>("/surveys", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateSurvey(id: string, payload: Partial<SurveySchedule>): Promise<SurveySchedule> {
    return requestCloud<SurveySchedule>(`/surveys/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  async deleteSurvey(id: string): Promise<{ success: boolean }> {
    return requestCloud<{ success: boolean }>(`/surveys/${id}`, {
      method: "DELETE",
    });
  },
};
