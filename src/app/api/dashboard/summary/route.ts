import { requireCloudContext } from "@/lib/server/auth-guard";
import { CloudErpService } from "@/lib/server/erp-service";
import { jsonError, jsonOk } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const ctx = await requireCloudContext(request, {
      requiredPermission: "owner-dashboard",
    });
    const data = await CloudErpService.getDashboardSummary(ctx.activeProperty!.id);
    return jsonOk(data);
  } catch (err) {
    return jsonError(err);
  }
}
