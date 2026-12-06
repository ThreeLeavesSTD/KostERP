import { CloudErpService } from "@/lib/server/erp-service";
import { readJson, withCloudItemContext } from "@/lib/server/crud-factory";

export const dynamic = "force-dynamic";

export const PUT = withCloudItemContext(
  async (ctx, id, req) => ({
    data: await CloudErpService.updateLead(ctx.activeProperty!.id, id, await readJson(req)),
  }),
  { allowedRoles: ["owner", "admin"] }
);

export const DELETE = withCloudItemContext(
  async (ctx, id) => ({
    data: await CloudErpService.deleteLead(ctx.activeProperty!.id, id),
  }),
  { allowedRoles: ["owner", "admin"] }
);
