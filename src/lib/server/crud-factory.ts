import { requireCloudContext, type AuthenticatedContext, type GuardOptions } from "./auth-guard";
import { jsonError, jsonOk, parseJsonBody } from "./http";

export function withCloudContext(
  handler: (ctx: AuthenticatedContext, request: Request) => Promise<{ status?: number; data: unknown }>,
  options: GuardOptions = {}
) {
  return async (request: Request) => {
    try {
      const ctx = await requireCloudContext(request, options);
      const res = await handler(ctx, request);
      return jsonOk(res.data, res.status ?? 200);
    } catch (err) {
      return jsonError(err);
    }
  };
}

export function withCloudItemContext(
  handler: (
    ctx: AuthenticatedContext,
    id: string,
    request: Request
  ) => Promise<{ status?: number; data: unknown }>,
  options: GuardOptions = {}
) {
  return async (request: Request, context: { params: Promise<{ id: string }> }) => {
    try {
      const ctx = await requireCloudContext(request, options);
      const { id } = await context.params;
      const res = await handler(ctx, id, request);
      return jsonOk(res.data, res.status ?? 200);
    } catch (err) {
      return jsonError(err);
    }
  };
}

export async function readJson(request: Request) {
  return parseJsonBody<Record<string, any>>(request);
}
