import { loadAuthenticatedContext } from "@/lib/server/auth-guard";
import { jsonError, jsonOk } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const ctx = await loadAuthenticatedContext(request);
    return jsonOk({
      profile: ctx.profile,
      memberships: ctx.memberships,
      businesses: ctx.businesses,
      roles: ctx.roles,
      properties: ctx.accessibleProperties,
      allPropertiesCount: ctx.properties.length,
      activeBusiness: ctx.activeBusiness,
      activeMembership: ctx.activeMembership,
      activeProperty: ctx.activeProperty,
      role: ctx.role,
      permissions: ctx.permissions,
      mustChangePassword: ctx.mustChangePassword,
      needsOnboarding: ctx.needsOnboarding,
    });
  } catch (err) {
    return jsonError(err);
  }
}
