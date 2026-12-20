import { requirePermission, requireAnyPermission } from "@/lib/auth";
import { listHotelProfiles } from "@/lib/services/hotel.service";
import { hotelProfileSchema, normalizeHotelEmails } from "@/lib/validators/hotel";
import { handleApiError, jsonOk, jsonError } from "@/lib/api-utils";
import { upsertHotelProfile } from "@/lib/services/hotel.service";

export async function GET(request: Request) {
  try {
    await requireAnyPermission([{"module":"hotels","action":"view"},{"module":"bookings","action":"create"}]);

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") || undefined;
    const hotels = await listHotelProfiles(search);
    return jsonOk(hotels);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("hotels", "create");

    const body = await request.json();
    const parsed = hotelProfileSchema.parse(body);
    const { email, emails } = normalizeHotelEmails({
      emails: parsed.emails,
      email: parsed.email,
    });
    const hotel = await upsertHotelProfile({
      name: parsed.name,
      address: parsed.address,
      city: parsed.city,
      country: parsed.country,
      phone: parsed.phone,
      email: email ?? undefined,
      emails,
      checkInTime: parsed.checkInTime,
      checkOutTime: parsed.checkOutTime,
    });
    return jsonOk(hotel, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
