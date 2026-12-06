import { CloudErpService } from "@/lib/server/erp-service";
import { readJson, withCloudItemContext } from "@/lib/server/crud-factory";

export const dynamic = "force-dynamic";

export const PUT = withCloudItemContext(async (ctx, id, req) => ({
  data: await CloudErpService.updateComplaint(ctx.activeProperty!.id, id, await readJson(req)),
}));

export const DELETE = withCloudItemContext(
  async (ctx, id) => ({
    data: await CloudErpService.deleteComplaint(ctx.activeProperty!.id, id),
  }),
  { allowedRoles: ["owner", "admin"] }
);
