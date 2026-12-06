import { CloudErpService } from "@/lib/server/erp-service";
import { readJson, withCloudContext } from "@/lib/server/crud-factory";

export const dynamic = "force-dynamic";

export const POST = withCloudContext(
  async (ctx, req) => ({
    status: 201,
    data: await CloudErpService.recordPayment(
      ctx.activeProperty!.id,
      ctx.profile?.full_name || "Admin",
      await readJson(req)
    ),
  }),
  { allowedRoles: ["owner", "admin"] }
);
