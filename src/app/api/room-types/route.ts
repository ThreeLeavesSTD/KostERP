import { requireCloudContext } from "@/lib/server/auth-guard";
import { CloudErpService } from "@/lib/server/erp-service";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const ctx = await requireCloudContext(request);
    const data = await CloudErpService.getRoomTypes(ctx.activeProperty!.id);
    return jsonOk(data);
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireCloudContext(request, { allowedRoles: ["owner", "admin"] });
    const body = await parseJsonBody(request);
    const data = await CloudErpService.createRoomType(ctx.activeProperty!.id, body);
    return jsonOk(data, 201);
  } catch (err) {
    return jsonError(err);
  }
}
