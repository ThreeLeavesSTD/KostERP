import { CloudErpService } from "@/lib/server/erp-service";
import { readJson, withCloudItemContext } from "@/lib/server/crud-factory";

export const dynamic = "force-dynamic";

export const PUT = withCloudItemContext(
  async (ctx, id, req) => ({
    data: await CloudErpService.updateFinanceCategory(ctx.activeBusiness!.id, id, await readJson(req)),
  }),
  { requireProperty: false, allowedRoles: ["owner", "admin"] }
);

export const DELETE = withCloudItemContext(
  async (ctx, id) => ({
    data: await CloudErpService.deleteFinanceCategory(ctx.activeBusiness!.id, id),
  }),
  { requireProperty: false, allowedRoles: ["owner", "admin"] }
);
