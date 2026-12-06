import { requireCloudContext, resolveAuthenticatedUser } from "@/lib/server/auth-guard";
import { provisionOwnerBusiness } from "@/lib/server/onboarding-seed";
import { ApiError, jsonError, jsonOk, parseJsonBody } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const ctx = await requireCloudContext(request, {
      allowWithoutWorkspace: true,
      requireProperty: false,
    });
    return jsonOk({
      businesses: ctx.businesses,
      memberships: ctx.memberships,
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await resolveAuthenticatedUser(request);
    const body = await parseJsonBody<{
      businessName?: string;
      roomName?: string;
      address?: string;
      city?: string;
      phone?: string;
      description?: string;
      useDemoData?: boolean;
      initialRooms?: {
        roomCount?: number;
        floors?: number;
        roomTypeName?: string;
        basePrice?: number;
      };
    }>(request);

    if (!body.businessName?.trim() || !body.roomName?.trim() || !body.address?.trim()) {
      throw new ApiError(422, "Nama bisnis, nama Kost Room pertama, dan alamat wajib diisi.");
    }

    const created = await provisionOwnerBusiness(user, {
      businessName: body.businessName,
      roomName: body.roomName,
      address: body.address,
      city: body.city,
      phone: body.phone,
      description: body.description,
      useDemoData: Boolean(body.useDemoData),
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
