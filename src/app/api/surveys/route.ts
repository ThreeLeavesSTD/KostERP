import { CloudErpService } from "@/lib/server/erp-service";
import { readJson, withCloudContext } from "@/lib/server/crud-factory";

export const dynamic = "force-dynamic";

export const GET = withCloudContext(
  async (ctx) => ({ data: await CloudErpService.getSurveys(ctx.activeProperty!.id) }),
  { allowedRoles: ["owner", "admin"] }
);

export const POST = withCloudContext(
  async (ctx, req) => ({
    status: 201,
    data: await CloudErpService.createSurvey(ctx.activeProperty!.id, await readJson(req)),
  }),
  { allowedRoles: ["owner", "admin"] }
);
