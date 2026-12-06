import { CloudErpService } from "@/lib/server/erp-service";
import { readJson, withCloudContext } from "@/lib/server/crud-factory";

export const dynamic = "force-dynamic";

export const GET = withCloudContext(
  async (ctx) => ({ data: await CloudErpService.getFinanceCategories(ctx.activeBusiness!.id) }),
  { requireProperty: false, allowedRoles: ["owner", "admin"] }
);

export const POST = withCloudContext(
  async (ctx, req) => ({
    status: 201,
    data: await CloudErpService.createFinanceCategory(ctx.activeBusiness!.id, await readJson(req)),
  }),
  { requireProperty: false, allowedRoles: ["owner", "admin"] }
);
