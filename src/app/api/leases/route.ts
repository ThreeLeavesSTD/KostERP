import { CloudErpService } from "@/lib/server/erp-service";
import { readJson, withCloudContext } from "@/lib/server/crud-factory";

export const dynamic = "force-dynamic";

export const GET = withCloudContext(async (ctx) => ({
  data: await CloudErpService.getLeases(ctx.activeProperty!.id),
}));

export const POST = withCloudContext(
  async (ctx, req) => ({
    status: 201,
    data: await CloudErpService.createLease(ctx.activeProperty!.id, await readJson(req)),
  }),
  { allowedRoles: ["owner", "admin"] }
);
