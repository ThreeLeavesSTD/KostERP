import { CloudErpService } from "@/lib/server/erp-service";
import { readJson, withCloudItemContext } from "@/lib/server/crud-factory";

export const dynamic = "force-dynamic";

export const PUT = withCloudItemContext(
  async (ctx, id, req) => ({
    data: await CloudErpService.updateElectricity(ctx.activeProperty!.id, id, await readJson(req)),
  }),
  { allowedRoles: ["owner", "admin"] }
);
