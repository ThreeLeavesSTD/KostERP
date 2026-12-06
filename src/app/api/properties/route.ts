import { requireCloudContext } from "@/lib/server/auth-guard";
import { provisionKostRoomForBusiness } from "@/lib/server/onboarding-seed";
import { ApiError, jsonError, jsonOk, parseJsonBody } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const ctx = await requireCloudContext(request, { requireProperty: false });
    return jsonOk(ctx.accessibleProperties);
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireCloudContext(request, {
      requireProperty: false,
      allowedRoles: ["owner"],
    });
    if (!ctx.activeBusiness) {
      throw new ApiError(409, "Bisnis aktif tidak ditemukan.");
    }

    const body = await parseJsonBody<{
      name?: string;
      address?: string;
      city?: string;
      phone?: string;
      description?: string;
      initialRooms?: {
        roomCount?: number;
        floors?: number;
        roomTypeName?: string;
        basePrice?: number;
      };
    }>(request);

    if (!body.name?.trim() || !body.address?.trim()) {
      throw new ApiError(422, "Nama dan alamat Kost Room wajib diisi.");
    }

    const created = await provisionKostRoomForBusiness({
      businessId: ctx.activeBusiness.id,
      actorUserId: ctx.user.id,
      name: body.name,
      address: body.address,
      city: body.city,
      phone: body.phone,
      description: body.description,
      initialRooms: body.initialRooms?.roomCount
        ? {
            roomCount: Number(body.initialRooms.roomCount),
            floors: Number(body.initialRooms.floors || 1),
            roomTypeName: String(body.initialRooms.roomTypeName || "Standard AC"),
            basePrice: Number(body.initialRooms.basePrice || 1500000),
          }
        : undefined,
    });

    return jsonOk(created, 201);
  } catch (err) {
    return jsonError(err);
  }
}
