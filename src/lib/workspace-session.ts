/**
 * Active multi-tenant Business & Kost Room scope headers shared between
 * AuthProvider and KostApiClient (browser-only state, per authenticated user).
 */

let currentBusinessId: string | null = null;
let currentPropertyId: string | null = null;

export function getActiveWorkspaceScope() {
  return {
    businessId: currentBusinessId,
    propertyId: currentPropertyId,
  };
}

export function setActiveWorkspaceScope(businessId: string | null, propertyId: string | null) {
  currentBusinessId = businessId;
  currentPropertyId = propertyId;
}

export function businessStorageKey(userId: string) {
  return `kost_cloud_active_business:${userId}`;
}

export function propertyStorageKey(userId: string, businessId: string) {
  return `kost_cloud_active_property:${userId}:${businessId}`;
}

export function savePreferredBusiness(userId: string, businessId: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(businessStorageKey(userId), businessId);
  } catch {}
}

export function loadPreferredBusiness(userId: string): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(businessStorageKey(userId)) || "";
  } catch {
    return "";
  }
}

export function savePreferredProperty(userId: string, businessId: string, propertyId: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(propertyStorageKey(userId, businessId), propertyId);
  } catch {}
}

export function loadPreferredProperty(userId: string, businessId: string): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(propertyStorageKey(userId, businessId)) || "";
  } catch {
    return "";
  }
}
