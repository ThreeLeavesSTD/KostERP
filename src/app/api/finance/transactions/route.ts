import { CloudErpService } from "@/lib/server/erp-service";
import { readJson, withCloudContext } from "@/lib/server/crud-factory";

export const dynamic = "force-dynamic";

export const GET = withCloudContext(
  async (ctx) => ({ data: await CloudErpService.getCashTransactions(ctx.activeProperty!.id) }),
  { allowedRoles: ["owner", "admin"] }
);

export const POST = withCloudContext(
  async (ctx, req) => ({
    status: 201,
    data: await CloudErpService.createCashTransaction(
      ctx.activeProperty!.id,
      ctx.profile?.full_name || "Admin",
      await readJson(req)
    ),
  }),
  { allowedRoles: ["owner", "admin"] }
);
