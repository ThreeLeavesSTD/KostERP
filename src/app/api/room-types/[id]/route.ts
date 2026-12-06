import { requireCloudContext } from "@/lib/server/auth-guard";
import { CloudErpService } from "@/lib/server/erp-service";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireCloudContext(request, { allowedRoles: ["owner", "admin"] });
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const data = await CloudErpService.updateRoomType(ctx.activeProperty!.id, id, body);
    return jsonOk(data);
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireCloudContext(request, { allowedRoles: ["owner", "admin"] });
    const { id } = await context.params;
    const data = await CloudErpService.deleteRoomType(ctx.activeProperty!.id, id);
    return jsonOk(data);
  } catch (err) {
    return jsonError(err);
  }
}
