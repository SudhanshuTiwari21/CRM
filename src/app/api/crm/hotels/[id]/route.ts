import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getHotelProfile } from "@/lib/services/hotel.service";
import { hotelProfileUpdateSchema, normalizeHotelEmails } from "@/lib/validators/hotel";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { getActiveDbBrand } from "@/lib/brand-context";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("hotels", "view");

    const { id } = await params;
    const hotel = await getHotelProfile(id);
    if (!hotel) return jsonError("Hotel not found", 404);
    return jsonOk(hotel);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("hotels", "edit");

    const { id } = await params;
    const brandId = await getActiveDbBrand();
    const existing = await prisma.hotelProfile.findFirst({ where: { id, brandId } });
    if (!existing) return jsonError("Hotel not found", 404);

    const body = await request.json();
    const input = hotelProfileUpdateSchema.parse(body);

    if (input.name && input.name.trim() !== existing.name) {
      const clash = await prisma.hotelProfile.findUnique({
        where: { brandId_name: { brandId, name: input.name.trim() } },
      });
      if (clash) return jsonError("Another hotel already uses this name", 400);
    }

    const emailFields =
      input.emails !== undefined || input.email !== undefined
        ? normalizeHotelEmails({ emails: input.emails, email: input.email })
        : null;

    const hotel = await prisma.hotelProfile.update({
      where: { id },
      data: {
        name: input.name?.trim(),
        address: input.address?.trim(),
        city: input.city?.trim() || null,
        country: input.country?.trim() || null,
        phone: input.phone?.trim() || null,
        ...(emailFields
          ? { email: emailFields.email, emails: emailFields.emails }
          : {}),
        checkInTime: input.checkInTime,
        checkOutTime: input.checkOutTime,
      },
    });
    return jsonOk(hotel);
  } catch (error) {
    return handleApiError(error);
  }
}
