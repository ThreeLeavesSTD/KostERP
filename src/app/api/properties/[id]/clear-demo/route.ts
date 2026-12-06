import { requireCloudContext } from "@/lib/server/auth-guard";
import { CloudErpService } from "@/lib/server/erp-service";
import { ApiError, isValidUuid, jsonError, jsonOk } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireCloudContext(request, {
      requireProperty: false,
      allowedRoles: ["owner"],
    });
    const { id } = await context.params;
    if (!isValidUuid(id) || !ctx.accessibleProperties.some((p) => p.id === id)) {
      throw new ApiError(403, "Kost Room tidak dapat diakses oleh akun ini.");
    }
    const updated = await CloudErpService.clearDemoData(ctx.activeBusiness!.id, id);
    return jsonOk(updated);
  } catch (err) {
    return jsonError(err);
  }
}
