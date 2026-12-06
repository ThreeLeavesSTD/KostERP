import { requireCloudContext } from "@/lib/server/auth-guard";
import { CloudErpService } from "@/lib/server/erp-service";
import { ApiError, isValidUuid, jsonError, jsonOk, parseJsonBody } from "@/lib/server/http";

export const dynamic = "force-dynamic";

function assertAccessibleProperty(accessibleIds: string[], targetId: string) {
  if (!isValidUuid(targetId) || !accessibleIds.includes(targetId)) {
    throw new ApiError(403, "Kost Room tidak dapat diakses oleh akun ini.", "PROPERTY_FORBIDDEN");
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireCloudContext(request, { requireProperty: false });
    const { id } = await context.params;
    assertAccessibleProperty(
      ctx.accessibleProperties.map((p) => p.id),
      id
    );
    const prop = ctx.accessibleProperties.find((p) => p.id === id);
    return jsonOk(prop);
  } catch (err) {
    return jsonError(err);
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireCloudContext(request, {
      requireProperty: false,
      allowedRoles: ["owner", "admin"],
    });
    const { id } = await context.params;
    assertAccessibleProperty(
      ctx.accessibleProperties.map((p) => p.id),
      id
    );
    const body = await parseJsonBody<Record<string, any>>(request);
    const payload: Record<string, any> = {};
    for (const field of ["name", "address", "city", "phone", "description", "cover_image", "public_slug", "timezone"] as const) {
      if (typeof body[field] === "string") payload[field] = body[field].trim();
    }
    if (typeof body.public_showcase_enabled === "boolean") {
      payload.public_showcase_enabled = body.public_showcase_enabled;
    }
    if (Object.keys(payload).length === 0) {
      throw new ApiError(422, "Tidak ada perubahan Kost Room yang valid.");
    }
    const updated = await CloudErpService.updateProperty(ctx.activeBusiness!.id, id, payload);
    return jsonOk(updated);
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireCloudContext(request, {
      requireProperty: false,
      allowedRoles: ["owner"],
    });
    const { id } = await context.params;
    assertAccessibleProperty(
      ctx.accessibleProperties.map((p) => p.id),
      id
    );
    const res = await CloudErpService.deleteProperty(ctx.activeBusiness!.id, id);
    return jsonOk(res);
  } catch (err) {
    return jsonError(err);
  }
}
